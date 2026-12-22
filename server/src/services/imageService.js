import sharp from 'sharp';
import { Image, PublishedStory, Setting, Story } from '../models/index.js';
import { currentStore, rootFolder, storeOf } from './imageStore.js';
import { ApiError } from '../utils/errors.js';
import { inOrder } from '../utils/inOrder.js';
import { newId, now, plain } from '../utils/serialize.js';
import { collectImageIds, relinkImages } from '../../../shared/rules/defaults.js';

const FULL_MAX = 3840; // the default file (imageUrl): sharp on most screens up to ~2× zoom
const THUMB_MAX = 640;
/**
 * Extra sizes (long side, px). Smaller ones save phones and un-zoomed scenes most of the
 * download; 5120 (only made from larger uploads) keeps 3× zooms sharp on big / retina screens.
 */
export const VARIANT_SIZES = [960, 1920, 5120];
const VARIANT_QUALITY = { 960: 80, 1920: 82, 5120: 84 };
const MAX_INPUT_PIXELS = 120_000_000; // ~ 13400 × 9000; above that decoding needs too much memory
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const ORIGINAL_TYPES = { jpeg: ['jpg', 'image/jpeg'], png: ['png', 'image/png'], webp: ['webp', 'image/webp'] };
/** Originals live outside the public image folders: <root>-originals/… */
const originalsFolder = (folder) => folder.replace(/^([^/]+)/, '$1-originals');

/** Which extra sizes are worth making for an image whose long side is `longSide` px. */
export function variantSizesFor(longSide) {
  return VARIANT_SIZES.filter((s) => (s < FULL_MAX ? longSide > s * 1.1 : longSide > FULL_MAX * 1.1));
}
export const SETTINGS_OWNER = 'settings';
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** "The Lighthouse at Dawn!" → "the-lighthouse-at-dawn" */
export function slugify(text, max = 50) {
  return String(text || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, max).replace(/-+$/, '');
}

/** A story's folder name: its title plus a short piece of its id (two stories may share a title). */
export const storyFolderName = (story) => `${slugify(story.title) || 'story'}-${String(story._id || story.id).slice(0, 6).toLowerCase()}`;

function folderPath(owner, story) {
  if (owner === SETTINGS_OWNER) return `${rootFolder()}/settings/footer-logo`;
  if (story) return `${rootFolder()}/stories/${story.folder || storyFolderName(story)}`;
  return `${rootFolder()}/pending-uploads`; // filed into a story folder when the story is saved
}

function fileKeys(folder, imageId, originalName) {
  const base = slugify(String(originalName || '').replace(/\.[^.]+$/, ''), 40) || 'image';
  return {
    full: `${folder}/${base}-${imageId}-full.webp`,
    thumb: `${folder}/${base}-${imageId}-thumb.webp`,
    variant: (w) => `${folder}/${base}-${imageId}-w${w}.webp`,
    original: (ext) => `${originalsFolder(folder)}/${base}-${imageId}-original.${ext}`,
  };
}

/** Every file of an image record: [role, path, contentType]. */
function filesOf(image) {
  const out = [['full', image.fullPath, 'image/webp'], ['thumb', image.thumbPath, 'image/webp']];
  (image.variants || []).forEach((v) => v.path && out.push([`w${v.box}`, v.path, 'image/webp']));
  if (image.originalPath) out.push(['original', image.originalPath, image.originalType || 'application/octet-stream']);
  return out;
}

function keyFor(keys, role, path) {
  if (role === 'full') return keys.full;
  if (role === 'thumb') return keys.thumb;
  if (role === 'original') return keys.original(String(path).split('.').pop() || 'bin');
  return keys.variant(role.slice(1));
}

/** The story's folder name, saved on first use (kept when the story is renamed later). */
export async function ensureStoryFolder(story) {
  if (story.folder) return story.folder;
  const folder = storyFolderName(story);
  await Story.updateOne({ _id: story._id, folder: null }, { $set: { folder } });
  const fresh = await Story.findById(story._id, 'folder').lean();
  story.folder = fresh?.folder || folder;
  return story.folder;
}

/**
 * Validates an uploaded image by decoding it, normalises orientation, resizes,
 * re-encodes to WebP and stores full + thumbnail: in the story's folder when `storyId`
 * is given, in settings/ for the footer logo, otherwise in pending-uploads/.
 */
export async function processAndStoreImage(file, adminId, { storyId = null, scope = null } = {}) {
  let meta;
  try {
    meta = await sharp(file.buffer).metadata();
  } catch {
    throw ApiError.badRequest(`${file.originalname}: file is not a valid image.`);
  }
  if (!ALLOWED_FORMATS.has(meta.format)) {
    throw ApiError.badRequest(`${file.originalname}: only JPG, PNG and WebP images are allowed.`);
  }
  if ((meta.width || 0) * (meta.height || 0) > MAX_INPUT_PIXELS) {
    throw ApiError.badRequest(`${file.originalname}: ${meta.width} × ${meta.height} px is too large. Use an image under 120 megapixels (e.g. 12000 × 9000).`);
  }

  let owner = scope === 'footer' ? SETTINGS_OWNER : null;
  let story = null;
  if (!owner && storyId) {
    story = await Story.findById(String(storyId), 'title folder').lean();
    if (story) {
      await ensureStoryFolder(story);
      owner = story._id;
    }
  }

  const pipeline = sharp(file.buffer, { failOn: 'error', limitInputPixels: MAX_INPUT_PIXELS }).rotate();
  const encode = (box, quality, effort = 4) =>
    pipeline.clone().resize(box, box, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality, effort }).toBuffer({ resolveWithObject: true });
  const [full, thumb] = await Promise.all([encode(FULL_MAX, 84), encode(THUMB_MAX, 72)]);
  // The footer logo only needs the one size.
  const boxes = owner === SETTINGS_OWNER ? [] : variantSizesFor(Math.max(meta.width || 0, meta.height || 0));
  const extra = [];
  for (const box of boxes) extra.push({ box, out: await encode(box, VARIANT_QUALITY[box]) }); // one at a time: bounded memory

  const id = newId();
  const store = currentStore();
  const keys = fileKeys(folderPath(owner, story), id, file.originalname);
  const [ext, originalType] = ORIGINAL_TYPES[meta.format];
  const originalPath = keys.original(ext);
  const [url, thumbUrl, variants] = await Promise.all([
    store.put(keys.full, full.data, 'image/webp'),
    store.put(keys.thumb, thumb.data, 'image/webp'),
    Promise.all(extra.map(async ({ box, out }) => ({
      box, w: out.info.width, h: out.info.height, path: keys.variant(box), size: out.info.size,
      url: await store.put(keys.variant(box), out.data, 'image/webp'),
    }))),
    store.put(originalPath, file.buffer, originalType),
  ]);

  const doc = await Image.create({
    _id: id,
    url,
    thumbUrl,
    fullPath: keys.full,
    thumbPath: keys.thumb,
    width: full.info.width,
    height: full.info.height,
    size: full.info.size,
    originalName: file.originalname.slice(0, 200),
    originalSize: file.size,
    mimeType: 'image/webp',
    ...(variants.length ? { variants } : {}),
    originalPath,
    originalType,
    storage: store.name,
    owner,
    uploadedBy: adminId,
    createdAt: now(),
  });
  return plain(doc.toObject());
}

/**
 * The sizes each image comes in, for the player to pick from:
 * { [imageId]: [{ w, h, url }, …] } smallest first (the full file included). Images that
 * only have the full file are left out; the player then just uses imageUrl.
 */
export async function imageSizesFor(imageIds = []) {
  const ids = [...new Set(imageIds.filter(Boolean))];
  if (!ids.length) return {};
  const images = await Image.find({ _id: { $in: ids }, 'variants.0': { $exists: true } }, 'url width height variants').lean();
  return Object.fromEntries(images.map((img) => [
    img._id,
    [{ w: img.width, h: img.height, url: img.url }, ...img.variants.map(({ w, h, url }) => ({ w, h, url }))]
      .filter((s) => s.url && s.w > 0)
      .sort((a, b) => a.w - b.w),
  ]));
}

/** True if any story (working copy or published snapshot) or the footer logo still uses the image. */
export async function isImageReferenced(imageId, { exceptStory = null } = {}) {
  const notThis = exceptStory ? { _id: { $ne: exceptStory } } : {};
  const [a, b, footer] = await Promise.all([
    Story.exists({ ...notThis, imageIds: imageId }),
    PublishedStory.exists({ ...notThis, imageIds: imageId }),
    Setting.exists({ _id: 'footer', 'value.logo.imageId': imageId }),
  ]);
  return Boolean(a || b || footer);
}

async function removeFiles(image) {
  const store = storeOf(image);
  await Promise.all(filesOf(image).map(([, p]) => store.remove(p).catch(() => {})));
}

async function removeImage(imageId) {
  const image = await Image.findById(imageId).lean();
  if (!image) return false;
  await removeFiles(image);
  await Image.deleteOne({ _id: imageId });
  return true;
}

/** DELETE /api/uploads/:id — refuses if a story still uses the image. */
export async function deleteImage(imageId) {
  if (!(await Image.exists({ _id: imageId }))) throw ApiError.notFound('Image not found.');
  if (await isImageReferenced(imageId)) {
    throw ApiError.conflict('This image is still used by a story. Remove it from the story and save first.');
  }
  await removeImage(imageId);
}

/** Deletes images that no story references any more (after saves / deletes). */
export async function cleanupImages(imageIds = []) {
  const unique = [...new Set(imageIds.filter(Boolean))];
  await Promise.all(
    unique.map(async (imageId) => {
      try {
        if (!(await isImageReferenced(imageId))) await removeImage(imageId);
      } catch (err) {
        console.warn(`[images] cleanup failed for ${imageId}:`, err.message);
      }
    }),
  );
}

/**
 * Copies all of an image's files to `keys` in the current store (works across GridFS → S3)
 * and returns the record fields that point at the copies. Full and thumb must exist; a
 * missing extra size or original is just left out.
 */
async function copyFiles(image, keys) {
  const from = storeOf(image);
  const to = currentStore();
  const copyOne = async ([role, src, type]) => {
    const dest = keyFor(keys, role, src);
    try {
      if (from.name === to.name) return [role, dest, await from.copy(src, dest)];
      const file = await from.read(src);
      if (!file) throw new Error(`file missing: ${src}`);
      return [role, dest, await to.put(dest, file.data, file.contentType || type)];
    } catch (err) {
      if (role === 'full' || role === 'thumb') throw /missing|not found/i.test(err.message) ? new Error(`file missing: ${src}`) : err;
      return null;
    }
  };
  const done = new Map((await Promise.all(filesOf(image).map(copyOne))).filter(Boolean).map(([role, path, url]) => [role, { path, url }]));
  const variants = (image.variants || [])
    .filter((v) => done.has(`w${v.box}`))
    .map((v) => ({ ...v, ...done.get(`w${v.box}`) }));
  return {
    url: done.get('full').url,
    thumbUrl: done.get('thumb').url,
    fullPath: keys.full,
    thumbPath: keys.thumb,
    ...(image.variants ? { variants } : {}),
    ...(image.originalPath ? { originalPath: done.get('original')?.path || null } : {}),
  };
}

/** Filter for a write that may only land while the story still has the content it was read with. */
export const atVersion = (story) => ({ _id: story._id, contentVersion: story.contentVersion || { $in: [0, null] } });

/**
 * Files the images a story uses into the story's own folder:
 *  - an image not filed yet (new upload, or an old one from before S3) and used by no
 *    other story is MOVED there (same image id);
 *  - an image that belongs to another story (e.g. after Duplicate) is COPIED, so each
 *    story keeps its own files; the copy gets a new id.
 * Both the working copy and the published snapshot are updated. Copying files can take
 * seconds: if the story is saved again meanwhile, the links are put into the newer content.
 * Returns { changes: { oldId: { imageId, url, thumbUrl } }, missing: [ids] }.
 */
export function fileStoryImages(storyId, options) {
  return inOrder(String(storyId), () => fileImagesNow(String(storyId), options));
}

async function fileImagesNow(storyId, { dryRun = false, log = null, keepOld = false } = {}) {
  const target = currentStore();
  const changes = {}; // moved or copied by this run
  const canonical = {}; // already filed: just make sure the links point at the right files
  const moved = [];
  let missing;
  let story;
  let done = false;
  let rounds = 0;

  while (!done) {
    rounds += 1;
    missing = [];
    story = await Story.findById(storyId).lean();
    if (!story) break;
    const pub = await PublishedStory.findById(story._id).lean();
    const ids = [...new Set([...(story.imageIds || []), ...(pub?.imageIds || [])])].filter((id) => !changes[id]);
    const folder = !ids.length || dryRun ? story.folder || storyFolderName(story) : await ensureStoryFolder(story);

    const byId = new Map((await Image.find({ _id: { $in: ids } }).lean()).map((i) => [i._id, i]));
    for (const id of ids) {
      const image = byId.get(id);
      if (!image) {
        missing.push(id);
        continue;
      }
      if (image.owner === story._id && (image.storage || 'gridfs') === target.name) {
        canonical[id] = { imageId: id, url: image.url, thumbUrl: image.thumbUrl };
        continue;
      }

      const shared = image.owner ? image.owner !== story._id : await isImageReferenced(id, { exceptStory: story._id });
      const newId_ = shared ? newId() : id;
      const keys = fileKeys(`${rootFolder()}/stories/${folder}`, newId_, image.originalName);
      log?.(`${shared ? 'copy' : 'move'} ${id} → ${keys.full}`);
      if (dryRun) {
        changes[id] = { imageId: newId_, url: '(dry run)', thumbUrl: '(dry run)' };
        continue;
      }
      try {
        const files = await copyFiles(image, keys);
        const { url, thumbUrl } = files;
        if (shared) {
          const { _id, ...rest } = image;
          await Image.create({ ...rest, ...files, _id: newId_, storage: target.name, owner: story._id, createdAt: now() });
        } else {
          await Image.updateOne({ _id: id }, { $set: { ...files, storage: target.name, owner: story._id } });
          moved.push(image);
        }
        changes[id] = { imageId: newId_, url, thumbUrl };
      } catch (err) {
        if (!/file missing/.test(err.message)) throw err;
        missing.push(id);
        log?.(`  ! ${err.message} — skipped`);
      }
    }
    done = dryRun || await writeLinks(story, pub, { ...canonical, ...changes });
  }

  if (!dryRun) {
    // Moved images: the old files are no longer used anywhere.
    if (!keepOld) await Promise.all(moved.map((img) => removeFiles(img)));
    // The newer content may not use an image that was filed for the older one.
    if (rounds > 1) await cleanupImages(Object.values(changes).map((c) => c.imageId));
  }
  if (!story) return { changes: {}, missing: [] };
  return { changes: dryRun ? changes : { ...canonical, ...changes }, missing };
}

/**
 * Points the working copy and the snapshot at the filed images, where they do not already.
 * False, with nothing written, when the story was saved again since `story` was read.
 */
async function writeLinks(story, pub, links) {
  const pick = (d) => JSON.stringify([d.coverImage, d.thumbnail, d.intro, d.scenes]);
  const fix = (doc) => {
    const next = relinkImages(doc, links);
    if (pick(next) === pick(doc)) return null;
    return { coverImage: next.coverImage ?? null, thumbnail: next.thumbnail ?? null, intro: next.intro ?? null, scenes: next.scenes || [], imageIds: collectImageIds(next) };
  };
  const storyFix = fix(story);
  if (storyFix) {
    if (!story.thumbnail) delete storyFix.thumbnail;
    const written = await Story.updateOne(atVersion(story), { $set: storyFix });
    if (!written.matchedCount) return false;
  }
  const pubFix = pub && fix(pub);
  if (pubFix) {
    delete pubFix.thumbnail; // a snapshot has none
    await PublishedStory.updateOne({ _id: pub._id }, { $set: pubFix });
  }
  return true;
}

/** The footer logo goes in settings/footer-logo (moved there if it was uploaded elsewhere). */
export async function fileFooterLogo(logo, { dryRun = false, log = null, keepOld = false } = {}) {
  if (!logo?.imageId) return logo;
  const image = await Image.findById(logo.imageId).lean();
  if (!image) return logo;
  const target = currentStore();
  if (image.owner === SETTINGS_OWNER && (image.storage || 'gridfs') === target.name) return { ...logo, url: image.url };
  const keys = fileKeys(folderPath(SETTINGS_OWNER), image._id, image.originalName);
  log?.(`move footer logo ${image._id} → ${keys.full}`);
  if (dryRun) return logo;
  const files = await copyFiles(image, keys);
  await Image.updateOne({ _id: image._id }, { $set: { ...files, storage: target.name, owner: SETTINGS_OWNER } });
  if (!keepOld) await removeFiles(image);
  return { ...logo, url: files.url };
}

/**
 * Adds the smaller sizes (960 / 1920) to an image uploaded before sizes existed, made from
 * its full file (the original was not kept then, so no 5120). Returns the sizes added.
 */
export async function addMissingVariants(image, { dryRun = false } = {}) {
  if (image.owner === SETTINGS_OWNER || image.variants?.length) return [];
  const boxes = variantSizesFor(Math.max(image.width || 0, image.height || 0)).filter((b) => b < FULL_MAX);
  if (!boxes.length || dryRun) return dryRun ? boxes : [];
  const store = storeOf(image);
  const file = await store.read(image.fullPath);
  if (!file) throw new Error(`file missing: ${image.fullPath}`);
  const stem = image.fullPath.replace(/-full\.webp$/, '');
  const variants = [];
  for (const box of boxes) {
    const out = await sharp(file.data).resize(box, box, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: VARIANT_QUALITY[box], effort: 4 }).toBuffer({ resolveWithObject: true });
    const path = `${stem}-w${box}.webp`;
    variants.push({ box, w: out.info.width, h: out.info.height, path, size: out.info.size, url: await store.put(path, out.data, 'image/webp') });
  }
  await Image.updateOne({ _id: image._id }, { $set: { variants } });
  return boxes;
}

/** Uploads never saved into a story (e.g. the editor was closed) are removed after a day. */
export async function cleanupPendingUploads() {
  const old = await Image.find({ owner: null, createdAt: { $lt: new Date(Date.now() - PENDING_MAX_AGE_MS) }, fullPath: /\/pending-uploads\// }, '_id').lean();
  await cleanupImages(old.map((i) => i._id));
  return old.length;
}

export async function countImages() {
  return Image.countDocuments();
}

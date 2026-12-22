import { PublishedStory, Story } from '../models/index.js';
import { ApiError } from '../utils/errors.js';
import { inOrder } from '../utils/inOrder.js';
import { newId, now, plain } from '../utils/serialize.js';
import { collectImageIds, createIntro, relinkImages } from '../../../shared/rules/defaults.js';
import { validateForPublish } from '../../../shared/rules/validate.js';
import { DEFAULT_ABOUT_AUTHOR, DEFAULT_BIBLIOGRAPHY } from '../../../shared/rules/constants.js';
import { findAdminById } from './adminService.js';
import { atVersion, cleanupImages, fileStoryImages, imageSizesFor, storyFolderName } from './imageService.js';

const SUMMARY_FIELDS = [
  'title', 'description', 'category', 'coverImage', 'thumbnail', 'status', 'sceneCount',
  'imageCount', 'isPublished', 'publishedAt', 'hasUnpublishedChanges', 'createdAt', 'updatedAt',
].join(' ');

/** Fields derived from content, recomputed on every write. */
function derived(story) {
  const scenes = [...(story.scenes || [])]
    .sort((a, b) => a.order - b.order)
    .map((s, i) => ({ ...s, order: i }));
  const first = scenes[0];
  const thumbnail = story.coverImage
    || (first ? { imageId: first.imageId, url: first.imageUrl, thumbUrl: first.thumbUrl, width: first.imageWidth, height: first.imageHeight } : null);
  const imageIds = collectImageIds({ ...story, scenes });
  return {
    scenes,
    thumbnail,
    imageIds,
    imageCount: imageIds.length,
    sceneCount: scenes.length,
    titleLower: String(story.title || '').toLowerCase(),
  };
}

async function findStory(id) {
  const story = await Story.findById(String(id)).lean();
  if (!story) throw ApiError.notFound('Story not found.');
  return { ...story, contentVersion: story.contentVersion || 0 }; // stories from before CR5 have none
}

const withSizes = async (story) => plain({ ...story, imageSizes: await imageSizesFor(story.imageIds) });

export async function getStory(id) {
  return withSizes(await findStory(id));
}

/** The 409 for a page whose story has been saved again since: who saved it, and when. */
async function storyChanged(story, admin, notDone) {
  // Stories last saved before CR5 only have updatedAt / updatedBy.
  const savedBy = story.contentUpdatedBy || story.updatedBy;
  const savedByYou = savedBy === admin.id;
  const savedByName = (await findAdminById(savedBy))?.name || null; // null: the account is gone
  const who = savedByYou
    ? 'You saved a newer version of this story in another tab or device.'
    : `${savedByName || 'Someone'} saved a newer version of this story.`;
  return ApiError.conflict(`${who} ${notDone}`, undefined, {
    code: 'story_changed',
    data: plain({
      contentVersion: story.contentVersion,
      savedAt: story.contentUpdatedAt || story.updatedAt,
      savedByName,
      savedByYou,
    }),
  });
}

export async function listStories({ page, limit, search, status, sort }) {
  const all = (await Story.find({}, SUMMARY_FIELDS).lean()).map(plain);

  const counts = { all: all.length, active: 0, inactive: 0, draft: 0 };
  all.forEach((s) => { counts[s.status] = (counts[s.status] || 0) + 1; });

  const q = search.toLowerCase();
  let items = all.filter((s) => (status === 'all' || s.status === status)
    && (!q || s.title?.toLowerCase().includes(q) || s.description?.toLowerCase().includes(q) || s.category?.toLowerCase().includes(q)));

  const by = {
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
    updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    title: (a, b) => a.title.localeCompare(b.title),
  }[sort];
  items.sort(by);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  items = items.slice((page - 1) * limit, page * limit);
  return { items, pagination: { page, limit, total, totalPages }, counts };
}

export async function createStory(input, admin) {
  if (input.status === 'active') {
    throw ApiError.conflict('A new story must be published before it can be active. Save it as a draft first.');
  }
  const ts = now();
  const base = {
    title: input.title,
    description: input.description || '',
    // Defaults to the name of the admin creating the story; editable in the editor.
    author: input.author ?? admin?.name ?? '',
    aboutAuthor: input.aboutAuthor ?? DEFAULT_ABOUT_AUTHOR,
    bibliography: input.bibliography ?? DEFAULT_BIBLIOGRAPHY,
    category: input.category || '',
    coverImage: input.coverImage || null,
    status: input.status || 'draft',
    intro: input.intro || createIntro(),
    scenes: input.scenes || [],
  };
  const id = newId();
  const doc = await Story.create({
    _id: id,
    folder: storyFolderName({ _id: id, title: base.title }),
    ...base,
    ...derived(base),
    isPublished: false,
    publishedAt: null,
    hasUnpublishedChanges: false,
    createdAt: ts,
    updatedAt: ts,
    createdBy: admin.id,
    updatedBy: admin.id,
    contentVersion: 0,
    contentUpdatedAt: ts,
    contentUpdatedBy: admin.id,
  });
  return savedAnswer(doc.toObject(), await fileImages(id));
}

/**
 * Moves / copies the story's images into its own folder. Returns the new links,
 * { oldId: { imageId, url, thumbUrl } }, so the editor can update its own.
 */
async function fileImages(id) {
  try {
    return (await fileStoryImages(id)).changes;
  } catch (err) {
    // The story is saved either way; filing is retried on the next save.
    console.warn(`[images] could not file images for story ${id}:`, err.message);
    return {};
  }
}

/**
 * The answer to a save. Someone may have saved again while the images were being filed; the
 * answer then still holds this save's content and number. With the newer number the page
 * would overwrite a version it has never seen.
 */
async function savedAnswer(saved, imageChanges) {
  let story = await findStory(saved._id);
  if (story.contentVersion !== saved.contentVersion) {
    const { folder, status, isPublished, publishedAt, publishedVersion, hasUnpublishedChanges } = story;
    const own = relinkImages(saved, imageChanges);
    story = { ...own, imageIds: collectImageIds(own), folder, status, isPublished, publishedAt, publishedVersion, hasUnpublishedChanges };
  }
  return { ...(await withSizes(story)), imageChanges };
}

/**
 * Saves content. `contentVersion` is the version the page started from: if the story has moved
 * on, nothing is saved (409). Without it the save goes on top of whatever is there.
 */
export async function updateStory(id, { contentVersion, ...patch }, admin) {
  let before = null;
  let saved;
  while (!before) {
    const current = await findStory(id);
    if (contentVersion !== undefined && contentVersion !== current.contentVersion) {
      throw await storyChanged(current, admin, 'Your changes were not saved.');
    }
    if (!Object.keys(patch).length) return { ...(await withSizes(current)), imageChanges: {} };

    const ts = now();
    const update = {
      ...patch,
      ...derived({ ...current, ...patch }),
      contentVersion: current.contentVersion + 1,
      hasUnpublishedChanges: Boolean(current.isPublished),
      contentUpdatedAt: ts,
      contentUpdatedBy: admin.id,
      updatedAt: ts,
      updatedBy: admin.id,
    };
    // Written only if the story is still as read above. Otherwise look again: another save
    // refuses this one, a publish or status change only changes the flag.
    before = await Story.findOneAndUpdate(
      { ...atVersion(current), isPublished: current.isPublished ? true : { $ne: true } },
      { $set: update },
      { lean: true },
    );
    saved = { ...before, ...update };
  }

  const imageChanges = await fileImages(id);
  const removed = (before.imageIds || []).filter((x) => !saved.imageIds.includes(x));
  if (removed.length) inOrder(saved._id, () => cleanupImages(removed)); // in the background
  return savedAnswer(saved, imageChanges);
}

function assertStatusAllowed(status, current) {
  if (status === 'active' && !current.isPublished) {
    throw ApiError.conflict('Publish the story first — only published stories can be active.');
  }
}

/** Changes only the status and publish fields, so it cannot undo a content save. */
export async function setStatus(id, status, admin) {
  await inOrder(id, async () => {
    const current = await findStory(id);
    if (status !== current.status) assertStatusAllowed(status, current);
    const update = { status, updatedAt: now(), updatedBy: admin.id };
    if (status === 'draft') {
      // Moving back to draft unpublishes the story.
      Object.assign(update, { isPublished: false, publishedAt: null, hasUnpublishedChanges: false });
    }
    await Story.updateOne({ _id: current._id }, { $set: update });
    if (status === 'draft') await PublishedStory.deleteOne({ _id: current._id });
    else await PublishedStory.updateOne({ _id: current._id }, { $set: { status } });
  });
  return { ...(await getStory(id)), imageChanges: {} };
}

/**
 * Copies the story to the snapshot readers see. `contentVersion` is the version the page shows:
 * if the story has moved on, nothing is published (409).
 */
export async function publishStory(id, { contentVersion }, admin) {
  await inOrder(id, async () => {
    let published = false;
    while (!published) published = await tryPublish(id, contentVersion, admin);
  });
  return getStory(id);
}

/** False when a save landed between reading the story and marking it published. */
async function tryPublish(id, contentVersion, admin) {
  const story = await findStory(id);
  if (contentVersion !== undefined && contentVersion !== story.contentVersion) {
    throw await storyChanged(story, admin, 'It was not published.');
  }
  const errors = validateForPublish(story);
  if (errors.length) {
    throw ApiError.unprocessable('This story is not ready to publish.', errors);
  }
  const ts = now();
  const d = derived(story);
  const snapshot = {
    _id: story._id,
    storyId: story._id,
    title: story.title,
    description: story.description || '',
    author: story.author || '',
    aboutAuthor: story.aboutAuthor || '',
    bibliography: story.bibliography || '',
    category: story.category || '',
    coverImage: d.thumbnail,
    intro: story.intro || createIntro(),
    scenes: d.scenes,
    imageIds: d.imageIds,
    sceneCount: d.sceneCount,
    titleLower: d.titleLower,
    status: 'active',
    publishedAt: ts,
    updatedAt: ts,
    version: (story.publishedVersion || 0) + 1,
  };
  // The story first, checked: a refused publish must not touch the live copy. The flag stays
  // on until the live copy is written, and stays on for good if a save lands in between.
  const marked = await Story.updateOne(atVersion(story), {
    $set: {
      status: 'active',
      isPublished: true,
      publishedAt: ts,
      publishedVersion: snapshot.version,
      hasUnpublishedChanges: true,
      updatedAt: ts,
      updatedBy: admin.id,
    },
  });
  if (!marked.matchedCount) return false;
  await PublishedStory.replaceOne({ _id: story._id }, snapshot, { upsert: true });
  await Story.updateOne(atVersion(story), { $set: { hasUnpublishedChanges: false } });
  return true;
}

export async function deleteStory(id) {
  await inOrder(id, async () => {
    const story = await findStory(id);
    const pub = await PublishedStory.findById(story._id, 'imageIds').lean();
    const ids = [...(story.imageIds || []), ...(pub?.imageIds || [])];
    await Promise.all([Story.deleteOne({ _id: story._id }), PublishedStory.deleteOne({ _id: story._id })]);
    await cleanupImages(ids);
  });
}

export async function duplicateStory(id, admin) {
  const source = await findStory(id);
  return createStory({
    title: `${source.title} (Copy)`.slice(0, 160),
    description: source.description,
    author: source.author || '',
    aboutAuthor: source.aboutAuthor || '',
    bibliography: source.bibliography || '',
    category: source.category,
    coverImage: source.coverImage,
    status: 'draft',
    intro: source.intro,
    scenes: source.scenes,
  }, admin);
}

export async function dashboardStats() {
  const [total, active, inactive, draft, live, recent] = await Promise.all([
    Story.countDocuments(),
    Story.countDocuments({ status: 'active' }),
    Story.countDocuments({ status: 'inactive' }),
    Story.countDocuments({ status: 'draft' }),
    PublishedStory.countDocuments({ status: 'active' }),
    Story.find({}, SUMMARY_FIELDS).sort({ updatedAt: -1 }).limit(6).lean(),
  ]);
  return {
    totals: { total, active, inactive, draft, live },
    recentStories: recent.map(plain),
  };
}

// ---- client website (public, read-only) ------------------------------------------
export async function listPublishedStories({ search, category }) {
  const all = (await PublishedStory.find({ status: 'active' }, 'title description category coverImage sceneCount publishedAt').lean()).map(plain);
  const categories = [...new Set(all.map((s) => s.category).filter(Boolean))].sort();
  const q = search.toLowerCase();
  const items = all
    .filter((s) => (!category || s.category === category)
      && (!q || s.title.toLowerCase().includes(q) || s.description?.toLowerCase().includes(q)))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { items, categories };
}

export async function getPublishedStory(id) {
  const doc = await PublishedStory.findById(String(id)).lean();
  if (!doc || doc.status !== 'active') throw ApiError.notFound('Story not found or not published.');
  const { imageIds, titleLower, ...rest } = doc;
  return plain({ ...rest, imageSizes: await imageSizesFor(imageIds) });
}

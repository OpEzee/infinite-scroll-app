const CHECK_TIME = 20000; // ms; a picture that takes longer counts as missing

/** Every picture a story uses: [{ imageId, url, uses: ['cover image', 'scene 1'] }]. */
function picturesOf({ coverImage, intro, scenes = [] }) {
  const found = new Map();
  const add = (imageId, url, use) => {
    if (!imageId) return;
    if (!found.has(imageId)) found.set(imageId, { imageId, url, uses: [] });
    found.get(imageId).uses.push(use);
  };
  add(coverImage?.imageId, coverImage?.thumbUrl || coverImage?.url, 'cover image');
  scenes.forEach((s, i) => add(s.imageId, s.thumbUrl || s.imageUrl, s.title ? `scene ${i + 1} (${s.title})` : `scene ${i + 1}`));
  add(intro?.imageId, intro?.thumbUrl || intro?.imageUrl, 'introduction background');
  return [...found.values()];
}

/** Asks the server for the file: the browser may still have a deleted picture in its cache. */
function loads(url) {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(false), CHECK_TIME);
    const end = (ok) => { clearTimeout(timer); resolve(ok); };
    img.onload = () => end(true);
    img.onerror = () => end(false);
    img.src = `${url}${url.includes('?') ? '&' : '?'}check=${Date.now()}`;
  });
}

/**
 * The pictures a story just created from `content` does not have, by where it uses them, e.g.
 * ['cover image, scene 1', 'scene 4']. A picture that someone else removed from the original is
 * deleted on the server, and creating the copy does not fail over it.
 *
 * `imageChanges` (from the create answer) lists the pictures the server filed for the new story:
 * those are safe. One that is not there may be gone, or the server could not file it but its
 * file still works (e.g. an S3 picture on a server without S3), so its file is tried.
 */
export async function missingPictures(content, imageChanges = {}, canLoad = loads) {
  const pictures = picturesOf(content);
  const kept = await Promise.all(pictures.map((p) => Boolean(imageChanges[p.imageId]) || (Boolean(p.url) && canLoad(p.url))));
  return pictures.filter((_, i) => !kept[i]).map((p) => p.uses.join(', '));
}

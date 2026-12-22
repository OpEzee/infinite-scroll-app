import { pickImageUrl } from '@engine/imageSizes.js';

/**
 * Loads the builder's full pictures and remembers which ones are ready, so a picture that was
 * shown once appears directly the next time. Used through `usePicture`.
 */
const KEEP = 40; // pictures remembered; the oldest go first
const DECODE_WAIT = 400; // ms; a hidden browser tab may never report the end of decoding
const files = new Map(); // url → { img, ready, users, done }
const renamed = new Map(); // image id given by a save → the id it had before

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** True when the file is downloaded and can be shown at once. */
export const isPictureReady = (url) => Boolean(url && files.get(url)?.ready);

/**
 * The file to show for a picture drawn `width` device px wide: the smallest that is still sharp
 * (`sizes` from story.imageSizes; the full file when none are listed), or a larger one that is
 * already here.
 */
export function pictureFile(sizes, fullUrl, width) {
  const url = pickImageUrl(sizes, fullUrl, width);
  if (isPictureReady(url)) return url;
  const w = sizes?.find((s) => s.url === url)?.w;
  return (w && sizes.find((s) => s.w > w && isPictureReady(s.url))?.url) || url;
}

function start(url) {
  const img = new window.Image();
  const file = { img, ready: false, users: 0, done: null };
  file.done = new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; })
    // Decoded before it is shown, so the picture appears whole.
    .then(() => Promise.race([img.decode().catch(() => {}), wait(DECODE_WAIT)]))
    .then(() => { file.ready = true; }, () => {
      if (files.get(url) === file) files.delete(url); // the next try starts afresh
      throw new Error('The picture could not be loaded.');
    });
  file.done.catch(() => {});
  files.set(url, file);
  img.src = url;
  for (const [key, f] of files) {
    if (files.size <= KEEP) break;
    if (f.ready && !f.users) files.delete(key);
  }
  return file;
}

/**
 * Asks for a file. `done` settles when it is ready (or failed). Call `release` when it is no
 * longer needed: a download nobody else waits for stops, leaving the line free for the next.
 */
export function requestPicture(url) {
  const file = files.get(url) || start(url);
  file.users += 1;
  let held = true;
  return {
    done: file.done,
    release: () => {
      if (!held) return;
      held = false;
      file.users -= 1;
      // A moment later, so a file that is asked for again right away keeps downloading.
      setTimeout(() => {
        if (file.users || file.ready || files.get(url) !== file) return;
        files.delete(url);
        file.img.src = '';
      }, 0);
    },
  };
}

/** A save can give pictures new ids (`imageChanges`); they are still the same pictures. */
export function followPictures(changes) {
  Object.entries(changes || {}).forEach(([from, to]) => {
    if (to?.imageId && to.imageId !== from) renamed.set(to.imageId, pictureKey(from));
  });
}

/** Stays the same for a picture, whatever id a save gives it. */
export const pictureKey = (imageId) => renamed.get(imageId) || imageId || null;

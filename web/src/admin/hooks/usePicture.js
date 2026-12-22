import { useCallback, useEffect, useState } from 'react';
import { isPictureReady, pictureKey, requestPicture } from '../lib/pictures.js';

const SHOW_WAIT_AFTER = 150; // ms; a faster load shows no blur, ring or line
const SHARPEN_TIME = 300; // ms; the same as .sp-pic-sharpen in player.css

const NOTHING = { src: null, waiting: false, sharpening: false, failed: false };

/**
 * The picture on a builder canvas: its preview at once, the full file when it is ready.
 * `image` is { imageId, url, thumbUrl }; `url` is null until it is known which file fits the
 * canvas (`pictureFile`). Returns what every part of the editor follows:
 * - `src`: the full file to show, or null while only the `preview` can be shown.
 * - `waiting`: blur the preview, show the ring and the line.
 * - `sharpening`: `src` is fading in over the preview.
 * - `failed`: it could not be loaded; `retry()` tries again.
 * - `settled`: nothing is loading, so other pictures may.
 * Only the picture asked for last is ever returned. A new file for the same picture (a larger
 * one for a deeper zoom, or a save moved it) replaces the old one without any of this.
 */
export function usePicture(image) {
  const url = image?.url || null;
  const key = pictureKey(image?.imageId) || url;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ key: null, ...NOTHING });
  const mine = state.key === key ? state : NOTHING;

  useEffect(() => {
    // Changes this picture's state; the first change drops the one before it.
    const set = (patch) => setState((s) => ({ ...(s.key === key ? s : { key, ...NOTHING }), ...patch }));
    if (!url) return undefined;
    if (isPictureReady(url)) {
      set({ src: url, waiting: false, failed: false });
      return undefined;
    }
    let live = true;
    const file = requestPicture(url);
    set({ failed: false });
    const slow = setTimeout(() => set({ waiting: true }), SHOW_WAIT_AFTER);
    file.done.then(
      () => { if (live) setState((s) => ({ key, ...NOTHING, src: url, sharpening: s.key === key && s.waiting && !s.src })); },
      () => { if (live) set({ waiting: false, failed: true }); },
    ).finally(() => clearTimeout(slow));
    return () => {
      live = false;
      clearTimeout(slow);
      file.release();
    };
  }, [key, url, attempt]);

  useEffect(() => {
    if (!mine.sharpening) return undefined;
    const t = setTimeout(() => setState((s) => (s.key === key ? { ...s, sharpening: false } : s)), SHARPEN_TIME);
    return () => clearTimeout(t);
  }, [key, mine.sharpening]);

  const src = isPictureReady(url) ? url : mine.src;
  return {
    key,
    preview: image?.thumbUrl && image.thumbUrl !== url ? image.thumbUrl : null,
    src,
    waiting: mine.waiting && !src,
    sharpening: mine.sharpening,
    failed: mine.failed && !src,
    settled: Boolean(src) && src === url,
    retry: useCallback(() => setAttempt((n) => n + 1), []),
  };
}

/**
 * Loads other pictures ahead of their first click, one at a time and in this order, while
 * `on` is true. Stops when it turns false or the page is left.
 */
export function useNextPictures(urls, on) {
  const list = urls.filter(Boolean).join('\n');
  useEffect(() => {
    if (!on || !list) return undefined;
    let file = null;
    let live = true;
    const run = async () => {
      for (const url of list.split('\n')) {
        if (!isPictureReady(url)) {
          file = requestPicture(url);
          await file.done.catch(() => {}); // a click on it tries again
          if (!live) return;
          file.release();
        }
      }
    };
    run();
    return () => {
      live = false;
      file?.release();
    };
  }, [list, on]);
}

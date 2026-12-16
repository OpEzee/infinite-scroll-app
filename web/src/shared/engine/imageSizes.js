/**
 * Picking the right image file for the screen. The server sends `story.imageSizes`:
 * { [imageId]: [{ w, h, url }, …] } smallest first (e.g. 960, 1920, 3840 and, for large
 * uploads, 5120 px wide). Images without extra sizes are not listed: their imageUrl is used.
 *
 * The rule: take the smallest file that is at least as wide as the picture will be drawn on
 * this screen (in device pixels) at the scene's deepest zoom. Phones and un-zoomed scenes
 * get small files; 3× zooms on large / retina screens get the biggest one.
 */
import { ZOOM_MAX, ZOOM_MIN } from '../../../../shared/rules/constants.js';
import { introCropView, isDefaultIntroCrop } from '../../../../shared/rules/defaults.js';

const MAX_DPR = 2; // beyond 2× the eye can't tell, and 3× phones would load 2.25× the pixels
const PHONE_WIDTH = 768; // below this, never more than the standard 3840 file (memory)
const STANDARD_MAX = 3840;
const TOLERANCE = 0.9; // a file 10% short of the target still looks sharp

export function screenInfo() {
  if (typeof window === 'undefined') return { W: 1920, H: 1080, dpr: 1 };
  return { W: window.innerWidth || 1920, H: window.innerHeight || 1080, dpr: Math.min(window.devicePixelRatio || 1, MAX_DPR) };
}

/** Smallest listed file at least `neededWidth` px wide (else the largest); `fallbackUrl` when none listed. */
export function pickImageUrl(sizes, fallbackUrl, neededWidth, { W } = screenInfo()) {
  if (!Array.isArray(sizes) || !sizes.length || !(neededWidth > 0)) return fallbackUrl;
  let list = sizes.filter((s) => s?.url && s.w > 0).sort((a, b) => a.w - b.w);
  if (W < PHONE_WIDTH) {
    const capped = list.filter((s) => s.w <= STANDARD_MAX);
    if (capped.length) list = capped;
  }
  if (!list.length) return fallbackUrl;
  return (list.find((s) => s.w >= neededWidth * TOLERANCE) || list[list.length - 1]).url;
}

/** The deepest zoom a scene reaches (its steps' zoomLevel, 1–3). */
export function sceneMaxZoom(scene) {
  const zooms = (scene?.animationSteps || []).map((s) => Number(s?.zoomLevel) || 1);
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, ...zooms));
}

/** How wide (device px) a scene's picture is drawn at its deepest zoom on this screen. */
export function sceneNeededWidth(scene, { W, H, dpr } = screenInfo()) {
  const iw = scene?.imageWidth;
  const ih = scene?.imageHeight;
  if (!iw || !ih) return 0;
  const base = scene.fit === 'contain' ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih);
  return iw * base * sceneMaxZoom(scene) * dpr;
}

/** The file to load for a scene's full image. */
export function sceneImageUrl(story, scene, screen = screenInfo()) {
  return pickImageUrl(story?.imageSizes?.[scene?.imageId], scene?.imageUrl, sceneNeededWidth(scene, screen), screen);
}

/** The intro (cover) picture: its id, url and size, as the player shows it. */
export function introPicture(story) {
  const intro = story?.intro;
  if (intro?.imageUrl) return { id: intro.imageId, url: intro.imageUrl, w: intro.imageWidth, h: intro.imageHeight };
  const c = story?.coverImage;
  if (c?.url) return { id: c.imageId, url: c.url, w: c.width, h: c.height };
  const s = [...(story?.scenes || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0];
  return s?.imageUrl ? { id: s.imageId, url: s.imageUrl, w: s.imageWidth, h: s.imageHeight } : null;
}

/** The file to load for the intro (cover) picture: sized to the screen and its crop. */
export function introImageUrl(story, screen = screenInfo()) {
  const pic = introPicture(story);
  if (!pic) return null;
  const { W, H, dpr } = screen;
  let needed = W * dpr;
  if (pic.w && pic.h) {
    const crop = story?.intro?.crop;
    const drawnWidth = isDefaultIntroCrop(crop) ? pic.w * Math.max(W / pic.w, H / pic.h) : introCropView(crop, pic.w, pic.h, W, H).image.width;
    needed = drawnWidth * dpr * 1.05; // the cover grows ~4% as it leaves
  }
  return pickImageUrl(story?.imageSizes?.[pic.id], pic.url, needed, screen);
}

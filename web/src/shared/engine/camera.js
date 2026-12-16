import { OPENING_HOLD, ZOOM_MAX, ZOOM_MIN } from '../../../../shared/rules/constants.js';
import { clamp, clamp01, getEase, lerp } from './easing.js';

// `contain` (0–1) blends the base scale from "fill the screen" (0) to "show the whole image" (1).
const DEFAULT_CAMERA = Object.freeze({ zoom: 1, contain: 0, fx: 0.5, fy: 0.5, tx: 0.5, ty: 0.5, blur: 0 });

/**
 * Share of every camera move that follows the scroll linearly. In-out easings start (and
 * end) with zero speed, so on their own the first few wheel notches of a move change
 * nothing on screen. Blending in a linear part keeps the chosen easing's shape but makes
 * every scroll, however small, move the camera by a matching amount.
 */
export const MOVE_RESPONSE = 0.35;
const responsive = (ease) => (t) => MOVE_RESPONSE * t + (1 - MOVE_RESPONSE) * ease(t);

/** Whether a scene opens on its whole image before zooming into its first step. */
export function hasOpening(scene) {
  return !!scene && scene.openWithFullImage !== false && (scene.animationSteps || []).length > 0;
}

export function sortSteps(steps = []) {
  return [...steps].sort((a, b) => a.progress - b.progress);
}

/**
 * `frame` (optional) = { iw, ih, W, H, fit }: the image and screen size. With it, a step's
 * focal point is first moved to where the picture can actually reach: a point near the image
 * edge can't be brought to its screen position (the image would leave the screen), so it is
 * shown held against the edge. Travelling between reachable points means every bit of scroll
 * moves the picture, instead of the camera first crossing an invisible stretch.
 */
function reachable(cam, frame) {
  if (!frame?.iw || !frame?.ih || !frame?.W || !frame?.H) return cam;
  const { iw, ih, W, H } = frame;
  const base = frame.fit === 'contain' ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih);
  const scale = base * cam.zoom;
  const fit = (f, t, img, view) => {
    const size = img * scale;
    if (size <= view + 0.5) return f; // centred anyway
    return clamp(f, (t * view) / size, (t * view - view + size) / size);
  };
  return { ...cam, fx: fit(cam.fx, cam.tx, iw, W), fy: fit(cam.fy, cam.ty, ih, H) };
}

function stepCamera(step, frame = null) {
  const fp = step.focalPoint || {};
  return reachable({
    zoom: clamp(Number(step.zoomLevel) || 1, ZOOM_MIN, ZOOM_MAX),
    fx: clamp01(fp.x ?? 0.5),
    fy: clamp01(fp.y ?? 0.5),
    tx: clamp01(fp.targetPositionX ?? 0.5),
    ty: clamp01(fp.targetPositionY ?? 0.5),
    contain: 0,
    blur: 0,
  }, frame);
}

/**
 * Opening shot, t = 0–1: rest on the whole image, then zoom straight into step 1's
 * focal point (it keeps its screen position while the image grows around it).
 */
function openingCamera(first, t, frame) {
  const end = stepCamera(first, frame);
  const m = clamp01((t - OPENING_HOLD) / (1 - OPENING_HOLD));
  const e = responsive(getEase(first.transitionSettings?.easing || 'power2.inOut'))(m);
  return {
    ...end,
    zoom: Math.exp(lerp(0, Math.log(end.zoom), e)),
    contain: 1 - e,
    blur: clamp(Number(first.transitionSettings?.blur) || 0, 0, 30) * Math.sin(Math.PI * m),
  };
}

const sameCamera = (a, b, frame) => {
  const ca = stepCamera(a, frame);
  const cb = stepCamera(b, frame);
  return ['zoom', 'fx', 'fy', 'tx', 'ty'].every((k) => Math.abs(ca[k] - cb[k]) < 1e-4);
};
const hasText = (step) => (step.textElements || []).length > 0;

const keyframeCache = new WeakMap();
/**
 * The steps the camera actually travels between. Consecutive steps with the same camera
 * (same place and zoom, e.g. a step added and never changed) and no text would make the
 * camera stand still for that whole stretch of scrolling: many wheel notches with nothing
 * moving. Such a run is merged into one stop, so the camera keeps moving towards the next
 * different place. Runs that carry text keep their pause (time to read). Leading / trailing
 * runs stop at the scene's start / end; a run in the middle stops at its midpoint.
 */
export function cameraKeyframes(sorted, frame = null) {
  const key = frame ? `${frame.iw}|${frame.ih}|${frame.W}|${frame.H}|${frame.fit}` : '';
  let byFrame = keyframeCache.get(sorted);
  if (!byFrame) keyframeCache.set(sorted, (byFrame = new Map()));
  if (byFrame.has(key)) return byFrame.get(key);
  const out = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sameCamera(sorted[i], sorted[j + 1], frame)) j += 1;
    const run = sorted.slice(i, j + 1);
    if (run.length === 1 || run.some(hasText)) out.push(...run);
    else {
      const progress = i === 0 ? run[0].progress : j === sorted.length - 1 ? run[run.length - 1].progress : (run[0].progress + run[run.length - 1].progress) / 2;
      // Keep the step that leads on (its easing / blur describe the move into this place).
      out.push({ ...run[0], progress });
    }
    i = j + 1;
  }
  if (byFrame.size > 8) byFrame.clear(); // e.g. many window resizes
  byFrame.set(key, out);
  return out;
}

/**
 * Camera parameters (zoom + focal point + where it lands on screen) for a scene at
 * scroll progress p (0–1). Interpolates between the two surrounding steps; zoom is
 * interpolated in log space so the zoom speed feels constant. `blur` (px on a 1920 screen)
 * rises and falls during a move when the destination step asks for motion blur.
 * Pass `presorted = true` when steps are already sorted by progress (hot path), and `frame`
 * ({ iw, ih, W, H, fit }) when the image and screen sizes are known (see reachable()).
 */
export function cameraAt(steps, p, presorted = false, frame = null) {
  const sorted = cameraKeyframes(presorted ? steps || [] : sortSteps(steps), frame);
  if (!sorted.length) return { ...DEFAULT_CAMERA };
  // Negative progress is the scene's opening (-1 = whole image … 0 = step 1).
  if (p < 0) return openingCamera(sorted[0], clamp01(p + 1), frame);
  if (p <= sorted[0].progress) return stepCamera(sorted[0], frame);
  const last = sorted[sorted.length - 1];
  if (p >= last.progress) return stepCamera(last, frame);

  let k = 0;
  while (k < sorted.length - 2 && p >= sorted[k + 1].progress) k += 1;
  const a = sorted[k];
  const b = sorted[k + 1];
  const gap = b.progress - a.progress;
  if (gap <= 0) return stepCamera(b);

  const share = clamp(Number(b.transitionSettings?.duration ?? 1), 0.05, 1);
  const moveLen = gap * share;
  const moveStart = b.progress - moveLen;
  const t = p <= moveStart ? 0 : clamp01((p - moveStart) / moveLen);
  const e = responsive(getEase(b.transitionSettings?.easing || 'power2.inOut'))(t);

  const ca = stepCamera(a, frame);
  const cb = stepCamera(b, frame);
  return {
    zoom: Math.exp(lerp(Math.log(ca.zoom), Math.log(cb.zoom), e)),
    fx: lerp(ca.fx, cb.fx, e),
    fy: lerp(ca.fy, cb.fy, e),
    tx: lerp(ca.tx, cb.tx, e),
    ty: lerp(ca.ty, cb.ty, e),
    // Peaks mid-move, zero when the camera rests — like a lens refocusing on the next detail.
    blur: clamp(Number(b.transitionSettings?.blur) || 0, 0, 30) * Math.sin(Math.PI * t),
  };
}

function axis(target, focal, imageSize, viewSize) {
  // Image smaller than the viewport on this axis: center it.
  if (imageSize <= viewSize) return (viewSize - imageSize) / 2;
  // Put the focal point on its target, then keep the image covering the viewport.
  const pos = target * viewSize - focal * imageSize;
  return clamp(pos, viewSize - imageSize, 0);
}

/**
 * Converts camera parameters into a CSS transform for an element of the image's
 * natural size with transform-origin 0 0:  translate3d(x, y, 0) scale(scale).
 */
export function cameraTransform(camera, imageW, imageH, viewW, viewH, fit = 'cover') {
  if (!imageW || !imageH || !viewW || !viewH) return { x: 0, y: 0, scale: 1 };
  const containBase = Math.min(viewW / imageW, viewH / imageH);
  const coverBase = fit === 'contain' ? containBase : Math.max(viewW / imageW, viewH / imageH);
  const c = clamp01(camera.contain || 0);
  const base = c ? Math.exp(lerp(Math.log(coverBase), Math.log(containBase), c)) : coverBase;
  const scale = base * camera.zoom;
  const w = imageW * scale;
  const h = imageH * scale;
  return {
    x: axis(camera.tx, camera.fx, w, viewW),
    y: axis(camera.ty, camera.fy, h, viewH),
    scale,
  };
}

/** The part of the image (normalized 0–1 rect) that is visible for a transform. */
export function visibleRegion(transform, imageW, imageH, viewW, viewH) {
  const { x, y, scale } = transform;
  const left = clamp01(-x / scale / imageW);
  const top = clamp01(-y / scale / imageH);
  const right = clamp01((viewW - x) / scale / imageW);
  const bottom = clamp01((viewH - y) / scale / imageH);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Where (normalized viewport coords) an image point ends up after the transform. */
export function projectPoint(transform, imageW, imageH, viewW, viewH, px, py) {
  return {
    x: (transform.x + px * imageW * transform.scale) / viewW,
    y: (transform.y + py * imageH * transform.scale) / viewH,
  };
}

export function transformToCss({ x, y, scale }) {
  return `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(5)})`;
}

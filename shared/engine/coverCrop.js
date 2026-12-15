/*
 * Thumbnail crop: the part of the cover image shown on story cards.
 *   coverImage.crop = { x, y, w, h }   fractions of the image (x/y = top-left corner, w/h = size)
 * The public story card is always 4:3, so the box the editor sets is locked to that shape: it
 * can be moved and resized, never reshaped. No crop = the centre of the image, as large as the
 * card shape allows (what the cards showed before the crop existed).
 * Cards of another shape (the small dashboard thumbnails) take a box of their own shape centred
 * on the saved box, so they still show the same part of the picture.
 */

export const COVER_CARD_ASPECT = 4 / 3;
export const COVER_CROP_MIN = 0.05; // smallest box: 5% of the image's shorter side
const FULL_THUMB_BELOW = 0.8; // box narrower than 80% of the image → use the full file

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

/**
 * Box of the card's shape (width / height in pixels = aspect), in fractions of the image.
 * Centred on the saved crop and as tall as it; shrunk to fit inside the image when needed.
 * Without a crop: the largest centred box of that shape.
 */
export function coverCropBox(crop, iw, ih, aspect = COVER_CARD_ASPECT) {
  if (!(iw > 0 && ih > 0 && aspect > 0)) return { x: 0, y: 0, w: 1, h: 1 };
  const cx = crop ? clamp(num(crop.x, 0) + num(crop.w, 1) / 2, 0, 1) : 0.5;
  const cy = crop ? clamp(num(crop.y, 0) + num(crop.h, 1) / 2, 0, 1) : 0.5;
  let hPx = crop ? clamp(num(crop.h, 1), 0, 1) * ih : ih;
  hPx = Math.max(hPx, COVER_CROP_MIN * Math.min(iw, ih));
  let wPx = hPx * aspect;
  if (wPx > iw) { wPx = iw; hPx = wPx / aspect; }
  if (hPx > ih) { hPx = ih; wPx = hPx * aspect; }
  const w = wPx / iw;
  const h = hPx / ih;
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
}

/** Moves the box by (dx, dy) fractions of the image; it stays inside the image. */
export function moveCoverCrop(box, dx, dy) {
  return { ...box, x: clamp(box.x + dx, 0, 1 - box.w), y: clamp(box.y + dy, 0, 1 - box.h) };
}

/**
 * Resizes the box from a corner ('ne', 'nw', 'se', 'sw') dragged by (dx, dy) fractions of the
 * image. The opposite corner stays put and the shape stays `aspect`; whichever drag direction
 * asks for the bigger box wins.
 */
export function resizeCoverCrop(box, corner, dx, dy, iw, ih, aspect = COVER_CARD_ASPECT) {
  const east = corner.includes('e');
  const south = corner.includes('s');
  const anchorX = (east ? box.x : box.x + box.w) * iw; // fixed corner, in image pixels
  const anchorY = (south ? box.y : box.y + box.h) * ih;
  const wantW = (box.w + (east ? dx : -dx)) * iw;
  const wantH = (box.h + (south ? dy : -dy)) * ih;
  const roomW = east ? iw - anchorX : anchorX;
  const roomH = south ? ih - anchorY : anchorY;
  const minW = COVER_CROP_MIN * Math.min(iw, ih) * Math.max(1, aspect);
  const wPx = clamp(Math.max(wantW, wantH * aspect), Math.min(minW, roomW, roomH * aspect), Math.min(roomW, roomH * aspect));
  const hPx = wPx / aspect;
  const x = east ? anchorX : anchorX - wPx;
  const y = south ? anchorY : anchorY - hPx;
  return { x: x / iw, y: y / ih, w: wPx / iw, h: hPx / ih };
}

/** Scales the box around its middle (factor > 1 = closer); it keeps its shape. */
export function zoomCoverCrop(box, factor, iw, ih, aspect = COVER_CARD_ASPECT) {
  if (!(factor > 0)) return box;
  const h = box.h / factor;
  // coverCropBox keeps the centre (x + w/2, y + h/2) and the height, so w = 0 at the centre.
  return coverCropBox({ x: box.x + box.w / 2, y: box.y + box.h / 2 - h / 2, w: 0, h }, iw, ih, aspect);
}

/**
 * Position of the whole image inside a card of shape `aspect` so that exactly the crop box
 * fills the card: percentages for an absolutely placed <img> (the card hides the overflow).
 * Null when the image size is unknown (then the card falls back to a centred cover).
 */
export function coverCropStyle(crop, iw, ih, aspect = COVER_CARD_ASPECT) {
  if (!(iw > 0 && ih > 0)) return null;
  const b = coverCropBox(crop, iw, ih, aspect);
  const pct = (v) => `${(v * 100).toFixed(4)}%`;
  return { width: pct(1 / b.w), height: pct(1 / b.h), left: pct(-b.x / b.w), top: pct(-b.y / b.h) };
}

/**
 * File for a card: the 640 px thumbnail, or the full image when the box is small enough that
 * the thumbnail would look soft once enlarged.
 */
export function coverImageSrc(image) {
  if (!image) return null;
  const small = image.crop && num(image.crop.w, 1) < FULL_THUMB_BELOW;
  return (small ? image.url : image.thumbUrl) || image.url || image.thumbUrl || null;
}

/** A crop ready to save: snapped to the card shape, rounded to 5 decimals. */
export function normaliseCoverCrop(crop, iw, ih) {
  if (!crop) return null;
  const b = coverCropBox(crop, iw, ih);
  const r = (v) => Math.round(v * 1e5) / 1e5;
  return { x: r(b.x), y: r(b.y), w: r(b.w), h: r(b.h) };
}

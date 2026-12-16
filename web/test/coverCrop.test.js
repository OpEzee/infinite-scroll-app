import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COVER_CARD_ASPECT,
  coverCropBox,
  coverCropStyle,
  coverImageSrc,
  moveCoverCrop,
  normaliseCoverCrop,
  resizeCoverCrop,
  zoomCoverCrop,
} from '../src/shared/engine/index.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const TALL = { w: 1308, h: 2000 }; // the demo weaver painting
const WIDE = { w: 3840, h: 2160 };
const shape = (b, img) => (b.w * img.w) / (b.h * img.h);
const inside = (b) => assert.ok(b.x >= -1e-9 && b.y >= -1e-9 && b.x + b.w <= 1 + 1e-9 && b.y + b.h <= 1 + 1e-9, JSON.stringify(b));

test('thumbnail crop: no crop = the centred 4:3 box a plain cover crop shows', () => {
  const t = coverCropBox(null, TALL.w, TALL.h);
  near(t.w, 1);
  near(shape(t, TALL), COVER_CARD_ASPECT);
  near(t.y + t.h / 2, 0.5);
  const w = coverCropBox(null, WIDE.w, WIDE.h);
  near(w.h, 1);
  near(shape(w, WIDE), COVER_CARD_ASPECT);
  near(w.x + w.w / 2, 0.5);
  // Unknown size: the whole image.
  assert.deepEqual(coverCropBox(null, 0, 0), { x: 0, y: 0, w: 1, h: 1 });
});

test('thumbnail crop: a saved box keeps its place, is snapped to 4:3 and stays inside', () => {
  const b = coverCropBox({ x: 0, y: 0.5, w: 1, h: 0.4 }, TALL.w, TALL.h);
  near(shape(b, TALL), COVER_CARD_ASPECT);
  near(b.y + b.h / 2, 0.7); // same middle as saved
  inside(b);
  // A box pushed past the bottom edge is pulled back in.
  const low = coverCropBox({ x: 0, y: 0.9, w: 1, h: 0.5 }, TALL.w, TALL.h);
  inside(low);
  near(low.y + low.h, 1);
});

test('thumbnail crop: move, resize from a corner and zoom keep the 4:3 shape', () => {
  const start = coverCropBox(null, TALL.w, TALL.h);
  const moved = moveCoverCrop(start, 0.3, 0.3);
  near(moved.x, 0); // full width: cannot move sideways
  near(moved.y + moved.h, 1); // stopped at the bottom
  const smaller = resizeCoverCrop(moved, 'nw', 0.2, 0.2, TALL.w, TALL.h);
  near(shape(smaller, TALL), COVER_CARD_ASPECT);
  near(smaller.x + smaller.w, 1); // the opposite (south-east) corner stays put
  near(smaller.y + smaller.h, 1);
  assert.ok(smaller.w < moved.w);
  inside(smaller);
  // Growing past the image is capped by the room left from the fixed corner.
  const big = resizeCoverCrop(smaller, 'nw', -2, -2, TALL.w, TALL.h);
  inside(big);
  near(shape(big, TALL), COVER_CARD_ASPECT);
  const zoomed = zoomCoverCrop(start, 2, TALL.w, TALL.h);
  near(zoomed.w, start.w / 2);
  near(shape(zoomed, TALL), COVER_CARD_ASPECT);
  near(zoomed.x + zoomed.w / 2, start.x + start.w / 2);
  inside(zoomCoverCrop(start, 0.1, TALL.w, TALL.h));
});

test('thumbnail crop: card style shows exactly the box; other card shapes centre on it', () => {
  const crop = { x: 0.25, y: 0.5, w: 0.5, h: 0.2 };
  const b = coverCropBox(crop, WIDE.w, WIDE.h);
  const s = coverCropStyle(crop, WIDE.w, WIDE.h);
  near(parseFloat(s.width), 100 / b.w, 1e-3);
  near(parseFloat(s.left), (-100 * b.x) / b.w, 1e-3);
  near(parseFloat(s.top), (-100 * b.y) / b.h, 1e-3);
  assert.equal(coverCropStyle(crop, 0, 0), null);
  const dash = coverCropBox(crop, WIDE.w, WIDE.h, 5 / 3);
  near(shape(dash, WIDE), 5 / 3);
  near(dash.x + dash.w / 2, b.x + b.w / 2);
  near(dash.y + dash.h / 2, b.y + b.h / 2);
});

test('thumbnail crop: small boxes load the full image; saving snaps and rounds', () => {
  const img = { url: 'full.webp', thumbUrl: 'thumb.webp' };
  assert.equal(coverImageSrc(img), 'thumb.webp');
  assert.equal(coverImageSrc({ ...img, crop: { x: 0, y: 0, w: 0.9, h: 0.5 } }), 'thumb.webp');
  assert.equal(coverImageSrc({ ...img, crop: { x: 0, y: 0, w: 0.4, h: 0.2 } }), 'full.webp');
  assert.equal(coverImageSrc(null), null);
  assert.equal(normaliseCoverCrop(null, 10, 10), null);
  const n = normaliseCoverCrop({ x: 0.123456789, y: 0.2, w: 0.5, h: 0.5 }, TALL.w, TALL.h);
  near(shape(n, TALL), COVER_CARD_ASPECT, 1e-3);
  assert.ok(String(n.x).length <= 7);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLayout,
  cameraAt,
  cameraTransform,
  projectPoint,
  textStateAt,
  textWindows,
  visibleRegion,
} from '../src/shared/engine/index.js';
import { createScene, createStep, createTextElement } from '../../shared/rules/index.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const IMG = { w: 3840, h: 2560 };

test('focal point lands exactly on its target when not near an edge', () => {
  const cam = { zoom: 2, fx: 0.62, fy: 0.41, tx: 0.5, ty: 0.5 };
  for (const [W, H] of [[1920, 1080], [1280, 800], [2560, 1080], [800, 600]]) {
    const tr = cameraTransform(cam, IMG.w, IMG.h, W, H);
    const p = projectPoint(tr, IMG.w, IMG.h, W, H, cam.fx, cam.fy);
    near(p.x, 0.5);
    near(p.y, 0.5);
  }
});

test('custom target position is honoured', () => {
  const cam = { zoom: 3, fx: 0.5, fy: 0.5, tx: 0.3, ty: 0.7 };
  const tr = cameraTransform(cam, IMG.w, IMG.h, 1920, 1080);
  const p = projectPoint(tr, IMG.w, IMG.h, 1920, 1080, 0.5, 0.5);
  near(p.x, 0.3);
  near(p.y, 0.7);
});

test('clamping never exposes empty edges (cover)', () => {
  const cam = { zoom: 1.5, fx: 0.98, fy: 0.02, tx: 0.5, ty: 0.5 };
  const W = 1920; const H = 1080;
  const tr = cameraTransform(cam, IMG.w, IMG.h, W, H);
  assert.ok(tr.x <= 0 && tr.x + IMG.w * tr.scale >= W - 1e-6);
  assert.ok(tr.y <= 0 && tr.y + IMG.h * tr.scale >= H - 1e-6);
  const r = visibleRegion(tr, IMG.w, IMG.h, W, H);
  near(r.x + r.width, 1); // pushed against the right edge
  near(r.y, 0); // and the top edge
});

test('zoom 1 cover fills the viewport on the tight axis', () => {
  const tr = cameraTransform({ zoom: 1, fx: 0.5, fy: 0.5, tx: 0.5, ty: 0.5 }, 1000, 1000, 1920, 1080);
  near(tr.scale, 1.92);
  near(tr.x, 0);
});

test('contain fit centers an image smaller than the viewport', () => {
  const tr = cameraTransform({ zoom: 1, fx: 0.9, fy: 0.9, tx: 0.5, ty: 0.5 }, 1000, 1000, 1920, 1080, 'contain');
  near(tr.scale, 1.08);
  near(tr.x, (1920 - 1080) / 2);
  near(tr.y, 0);
});

test('cameraAt holds before first and after last step, interpolates in log space between', () => {
  const steps = [
    createStep({ progress: 0.2, zoomLevel: 1, transitionSettings: { easing: 'none', duration: 1 } }),
    createStep({ progress: 0.6, zoomLevel: 3, focalPoint: { x: 0.8, y: 0.2, targetPositionX: 0.5, targetPositionY: 0.5 }, transitionSettings: { easing: 'none', duration: 1 } }),
  ];
  near(cameraAt(steps, 0).zoom, 1);
  near(cameraAt(steps, 1).zoom, 3);
  near(cameraAt(steps, 1).fx, 0.8);
  near(cameraAt(steps, 0.4).zoom, Math.sqrt(3)); // geometric midpoint
  near(cameraAt(steps, 0.4).fx, 0.65);
});

test('step transition duration shortens the camera move and holds first', () => {
  const steps = [
    createStep({ progress: 0, zoomLevel: 1 }),
    createStep({ progress: 1, zoomLevel: 2, transitionSettings: { easing: 'none', duration: 0.5 } }),
  ];
  near(cameraAt(steps, 0.4).zoom, 1);
  near(cameraAt(steps, 0.75).zoom, Math.SQRT2);
});

test('text reveals bottom-to-top, holds, then exits before the next step', () => {
  const t = createTextElement({ animationDuration: 0.1, easing: 'none' });
  const steps = [createStep({ progress: 0.25, textElements: [t] }), createStep({ progress: 0.5 })];
  const [win] = textWindows(steps);
  assert.equal(textStateAt(t, win, 0.2).opacity, 0);
  const mid = textStateAt(t, win, 0.3);
  near(mid.opacity, 0.5);
  assert.ok(mid.y > 0, 'starts below and moves up');
  near(textStateAt(t, win, 0.4).opacity, 1);
  assert.equal(textStateAt(t, win, 0.5).opacity, 0);
});

test('text on a 100% step is still fully revealed by the end of the scene', () => {
  const t = createTextElement({ animationDuration: 0.1 });
  const steps = [createStep({ progress: 0 }), createStep({ progress: 1, textElements: [t] })];
  const win = textWindows(steps)[1];
  near(textStateAt(t, win, 1).opacity, 1);
});

test('layout totals and scene ordering', () => {
  const img = { id: 'a', url: 'u', width: 10, height: 10 };
  const layout = buildLayout([createScene(img), createScene(img)]);
  const kinds = layout.segments.map((s) => s.type);
  assert.deepEqual(kinds, ['intro', 'scene', 'transition', 'scene', 'end']);
  near(layout.total, 0.8 + (2 + 5) + 1 + (2 + 5) + 0.8); // new scenes: 5 vh of steps + a 2 vh opening (1.2 × 5/3); slide-over transition, 1 screen
});

test('motion blur peaks mid-move and is zero at rest', () => {
  const steps = [
    createStep({ progress: 0 }),
    createStep({ progress: 1, focalPoint: { x: 0.9, y: 0.1, targetPositionX: 0.5, targetPositionY: 0.5 }, transitionSettings: { easing: 'none', duration: 1, blur: 12 } }),
  ];
  near(cameraAt(steps, 0).blur, 0);
  near(cameraAt(steps, 0.5).blur, 12);
  near(cameraAt(steps, 1).blur, 0);
  near(cameraAt([createStep({ progress: 0 }), createStep({ progress: 1 })], 0.5).blur, 0);
});

test('slide-over intro takes exactly one screen of scroll', () => {
  const img = { id: 'a', url: 'u', width: 10, height: 10 };
  const layout = buildLayout([createScene(img)], 'slideOver');
  assert.equal(layout.segments[0].kind, 'slideOver');
  near(layout.segments[0].length, 1);
  near(layout.total, 1 + 2 + 5 + 0.8);
});

test('scene opening: whole image first, then zooms into step 1', () => {
  const W = 1920, H = 1080, iw = 2000, ih = 3000; // portrait image on a landscape screen
  const first = createStep({ progress: 0, zoomLevel: 2, focalPoint: { x: 0.6, y: 0.12, targetPositionX: 0.5, targetPositionY: 0.5 } });
  const steps = [first, createStep({ progress: 1 })];
  // Start of the opening: the whole image is visible.
  const start = cameraTransform(cameraAt(steps, -1), iw, ih, W, H);
  const region = visibleRegion(start, iw, ih, W, H);
  near(region.width, 1); near(region.height, 1);
  // Still resting during the hold.
  // No resting hold: the zoom starts with the very first scroll.
  assert.ok(cameraAt(steps, -0.99).contain < 1, 'moving from the first notch');
  // End of the opening is exactly step 1.
  const end = cameraTransform(cameraAt(steps, -1e-9), iw, ih, W, H);
  const step1 = cameraTransform(cameraAt(steps, 0), iw, ih, W, H);
  near(end.scale, step1.scale, 1e-4); near(end.x, step1.x, 1e-2); near(end.y, step1.y, 1e-2);
  // Scenes can opt out.
  const img = { id: 'a', url: 'u', width: 10, height: 10 };
  const scene = { ...createScene(img), openWithFullImage: false };
  near(buildLayout([scene]).segments[1].opening, 0);
});

test('zoom speed: scroll length sets the pace, the opening scales with it', async () => {
  const { sceneLengths } = await import('../src/shared/engine/layout.js');
  const steps = [{ progress: 0 }, { progress: 1 }];
  assert.deepEqual(sceneLengths({ scrollLength: 3, animationSteps: steps }), { steps: 3, opening: 1.2 }); // older scenes unchanged
  near(sceneLengths({ scrollLength: 5, animationSteps: steps }).opening, 2); // 1.2 × 5/3
  near(sceneLengths({ scrollLength: 12, animationSteps: steps }).opening, 3); // capped at 2.5×
  near(sceneLengths({ animationSteps: steps }).steps, 3); // no value → reference speed
  near(sceneLengths({ scrollLength: 50, animationSteps: steps }).steps, 12); // clamped
  near(sceneLengths({ scrollLength: 8, openWithFullImage: false, animationSteps: steps }).opening, 0);
});

test('image sizes: the smallest file that stays sharp on this screen at the deepest zoom', async () => {
  const { pickImageUrl, sceneNeededWidth, sceneImageUrl, introImageUrl } = await import('../src/shared/engine/imageSizes.js');
  const sizes = [{ w: 960, url: 's' }, { w: 1920, url: 'm' }, { w: 3840, url: 'l' }, { w: 5120, url: 'xl' }];
  const laptop = { W: 1920, H: 1080, dpr: 1 };
  assert.equal(pickImageUrl(null, 'full', 1000, laptop), 'full', 'no sizes listed: the full file');
  assert.equal(pickImageUrl(sizes, 'full', 1800, laptop), 'm', '10% short still counts');
  assert.equal(pickImageUrl(sizes, 'full', 9000, laptop), 'xl', 'nothing big enough: the largest');
  assert.equal(pickImageUrl(sizes, 'full', 9000, { W: 390, H: 844, dpr: 2 }), 'l', 'phones never get 5120');

  const scene = { imageId: 'a', imageUrl: 'full', imageWidth: 3840, imageHeight: 2160, animationSteps: [{ zoomLevel: 1 }] };
  assert.equal(sceneNeededWidth(scene, laptop), 1920, 'drawn at screen width');
  const story = { imageSizes: { a: sizes } };
  assert.equal(sceneImageUrl(story, scene, laptop), 'm', 'un-zoomed scene on a laptop: 1920');
  assert.equal(sceneImageUrl(story, { ...scene, animationSteps: [{ zoomLevel: 3 }] }, laptop), 'xl', '3× zoom: 5760 → 5120');
  assert.equal(sceneImageUrl(story, { ...scene, animationSteps: [{ zoomLevel: 3 }] }, { ...laptop, dpr: 2 }), 'xl');

  const cover = { coverImage: { imageId: 'a', url: 'full', width: 3840, height: 2160 }, scenes: [], imageSizes: { a: sizes } };
  assert.equal(introImageUrl(cover, laptop), 'm', 'cover on a laptop: 1920, not 3840');
  assert.equal(introImageUrl({ ...cover, imageSizes: {} }, laptop), 'full', 'older image: the full file');
  assert.equal(introImageUrl({ ...cover, intro: { crop: { x: 0.25, y: 0.25, w: 0.25, h: 0.25 } } }, laptop), 'xl', 'a small crop is enlarged, so needs the biggest file');
});

test('image sizes: how wide a picture is drawn on an editor stage', async () => {
  const { sceneDrawnWidth, introDrawnWidth } = await import('../src/shared/engine/imageSizes.js');
  const stage = { W: 800, H: 450, dpr: 1 };
  const scene = { imageWidth: 2000, imageHeight: 3000 }; // portrait: covers the stage by its width
  assert.equal(sceneDrawnWidth(scene, 1, stage), 800);
  assert.equal(sceneDrawnWidth(scene, 2.5, stage), 2000, 'grows with the step zoom');
  assert.equal(sceneDrawnWidth(scene, 1, { W: 1600, H: 900, dpr: 1 }), 1600, 'and with the canvas zoom');
  assert.equal(sceneDrawnWidth(scene, 1, { ...stage, dpr: 2 }), 1600, 'and with the screen density');
  assert.equal(sceneDrawnWidth({ ...scene, fit: 'contain' }, 1, stage), 300, 'the whole picture: limited by its height');
  assert.equal(sceneDrawnWidth({}, 1, stage), 0, 'unknown size');

  const pic = { w: 2000, h: 3000 };
  assert.equal(introDrawnWidth(pic, null, stage), 800);
  assert.equal(Math.round(introDrawnWidth(pic, { x: 0, y: 0, w: 0.5, h: 0.1875 }, stage)), 1600, 'half the width fills the stage');
  assert.equal(introDrawnWidth({}, null, { ...stage, dpr: 2 }), 1600, 'unknown size: the stage width');
});

test('every wheel notch moves the camera, in proportion to the admin zoom speed', async () => {
  const { sceneLengths } = await import('../src/shared/engine/layout.js');
  const { SCROLL_LENGTH_MAX } = await import('../../shared/rules/constants.js');
  // The builder's slider: speed % → scroll length (screens).
  const R = Math.log(SCROLL_LENGTH_MAX / 1);
  const lengthFor = (pct) => SCROLL_LENGTH_MAX * Math.exp(-R * (pct / 100));
  const H = 900;
  const notch = 70 / H; // one wheel notch (100 px × 0.7) in screen heights
  const steps = [
    createStep({ progress: 0, zoomLevel: 1 }),
    createStep({ progress: 0.35, zoomLevel: 2.3, transitionSettings: { easing: 'power2.inOut', duration: 1, blur: 0 } }),
    createStep({ progress: 1, zoomLevel: 1.3 }),
  ];
  const zoomAfter = (pct, n) => {
    const { steps: len, opening } = sceneLengths({ scrollLength: lengthFor(pct), animationSteps: steps });
    // Start of the move into the zoom point (step 2), then n notches further.
    return cameraAt(steps, (n * notch) / len).zoom;
  };
  const openAfter = (pct, n) => {
    const { opening } = sceneLengths({ scrollLength: lengthFor(pct), animationSteps: steps });
    return 1 - cameraAt(steps, -1 + (n * notch) / opening).contain;
  };
  for (const pct of [5, 10, 20]) {
    assert.ok(zoomAfter(pct, 1) > 1.002, pct + '%: the first notch already zooms');
    assert.ok(openAfter(pct, 1) > 0.005, pct + '%: the first notch already leaves the whole-image view');
    // Each further notch keeps moving (no dead zone, no stop-start).
    for (let n = 1; n < 8; n++) assert.ok(zoomAfter(pct, n + 1) > zoomAfter(pct, n), pct + '%: notch ' + (n + 1) + ' moves');
  }
  // Faster setting = more zoom per notch.
  assert.ok(zoomAfter(20, 3) > zoomAfter(10, 3) && zoomAfter(10, 3) > zoomAfter(5, 3), 'proportional to the speed');
  // The camera still lands exactly on each step (text timed to steps stays in sync).
  near(cameraAt(steps, 0.35).zoom, 2.3);
});

test('copied zoom points without text do not hold the camera still', () => {
  const at = (progress, x, y, extra = {}) => createStep({ progress, zoomLevel: 1, focalPoint: { x, y, targetPositionX: 0.5, targetPositionY: 0.5 }, ...extra });
  // As in the "test" story: three identical points, then the second place.
  const steps = [at(0, 0.1, 0.25), at(0.25, 0.1, 0.25), at(0.5, 0.1, 0.25), at(1, 0.71, 0.81)];
  const fx = (p) => cameraAt(steps, p).fx;
  assert.ok(fx(0.05) > 0.1 && fx(0.25) > fx(0.05) && fx(0.5) > fx(0.25), 'moving from the start, not after half the scene');
  near(fx(0), 0.1); near(fx(1), 0.71);
  // A copy in the middle: one stop at the midpoint of the run.
  const mid = [at(0, 0.2, 0.5), at(0.4, 0.8, 0.5), at(0.6, 0.8, 0.5), at(1, 0.2, 0.5)];
  near(cameraAt(mid, 0.5).fx, 0.8);
  assert.ok(cameraAt(mid, 0.45).fx < 0.8 && cameraAt(mid, 0.55).fx < 0.8, 'no flat stretch around the stop');
  // A copy that carries text keeps its pause, so the text can be read.
  const withText = [at(0, 0.1, 0.25), at(0.5, 0.1, 0.25, { textElements: [{ id: 't', content: 'Read me' }] }), at(1, 0.71, 0.81)];
  near(cameraAt(withText, 0.3).fx, 0.1);
});

test('points near the image edge: the picture moves from the first scroll, not after an invisible stretch', () => {
  // The "test" story's scene 1: a nearly square image on a landscape screen, zoom 1.
  const frame = { iw: 3840, ih: 3671, W: 1024, H: 768, fit: 'cover' };
  const at = (progress, x, y) => createStep({ progress, zoomLevel: 1, focalPoint: { x, y, targetPositionX: 0.5, targetPositionY: 0.5 } });
  const steps = [at(0, 0.1, 0.25), at(0.25, 0.1, 0.25), at(0.5, 0.1, 0.25), at(1, 0.71, 0.81)];
  const y = (p) => cameraTransform(cameraAt(steps, p, false, frame), frame.iw, frame.ih, frame.W, frame.H).y;
  // Each small bit of scroll moves the picture.
  for (let p = 0.02; p < 0.98; p += 0.04) assert.ok(y(p + 0.04) < y(p) - 0.01, `moves between ${p.toFixed(2)} and ${(p + 0.04).toFixed(2)}`);
  // The start and end look exactly as the admin set them.
  const plain = (s, p) => cameraTransform(cameraAt(s, p), frame.iw, frame.ih, frame.W, frame.H);
  near(y(0), plain(steps, 0).y, 1e-6);
  near(y(1), plain(steps, 1).y, 1e-6);
});

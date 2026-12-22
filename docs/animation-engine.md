# Animation engine and story player

How a story turns into motion: the scroll layout, the camera maths, text timing, image
sizes and the player. Read this before changing anything in `web/src/shared/engine/`
(camera, layout, text, easing, imageSizes) or `web/src/shared/ui/` (StoryPlayer, SceneFrame,
lens), or when a client asks about scroll speed or smoothness.

The engine is plain functions of scroll position, so the same input always draws the same
frame. Scrolling back up plays everything in reverse exactly. The admin preview, the editor
stage and the public site all use this code, so they match.

## Units

| Unit | Used for |
|---|---|
| Screen heights ("vh") | Lengths on the scroll track. One unit = one window height of scrolling. |
| Fractions 0 to 1 | Positions of focal points and text boxes, and a step's `progress` through its scene. |
| Design units | Text sizes, padding, borders, shadows, slide offsets, motion blur. Relative to a 1920 × 1080 stage. `stageUnit(W, H) = min(W / 1920, H / 1080)` px per unit, set as the CSS variable `--u`, so text keeps its layout on wide or short screens. |

## Scroll layout (`web/src/shared/engine/layout.js`)

`buildLayout(scenes, introExit)` lays the story on one track, in screen heights:

```
intro exit → scene 1 [opening + steps] → transition → scene 2 … → end card → (afterword)
```

| Segment | Length |
|---|---|
| Intro exit | 1 for `slideOver` (scene 1 slides up over the intro, one screen per screen), 0.8 for `fade`. |
| Scene opening | Only when the scene opens on its whole image (`openWithFullImage` not `false` and it has steps). `1.2 × clamp(scrollLength / 3, 0.75, 2.5)`, so it slows down with the scene. |
| Scene steps | `scrollLength`, 1 to 12 (missing: 3). New scenes get 5. |
| Transition | `transition.duration`, 0.2 to 2 (missing: 0.8, type `crossfade`). New scenes get `slideOver` with 1. |
| End card | 0.8. |
| Afterword | 1 more screen in the player when the story has an "About the author" or "Bibliography" (or in the admin preview). |

`sceneLengths(scene)` returns `{ steps, opening }`. `sceneIndexAt(layout, pos)` gives the
scene on screen; a transition counts as the next scene from its halfway point.

The builder shows `scrollLength` as **Zoom speed** (`ZoomSpeedControl` in
`web/src/admin/features/builder/StepInspector.jsx`): a log slider from Slow to Fast, presets Fast
2, Normal 3, Slow 5, Very slow 8, and "Use this speed for all scenes".

## Camera (`web/src/shared/engine/camera.js`)

### From a step to a camera

A step gives `zoomLevel` (1 to 3), the image point `focalPoint.{x, y}` and where on screen
it should land, `focalPoint.{targetPositionX, targetPositionY}`.

`cameraTransform(camera, imageW, imageH, viewW, viewH, fit)` turns that into a CSS transform
for an element at the image's natural size with `transform-origin: 0 0`:

```
base  = cover: max(W/w, H/h)    contain: min(W/w, H/h)
scale = base × zoom
x     = clamp(tx·W − fx·w·scale,  W − w·scale, 0)   (centred if the image is narrower than W)
y     = clamp(ty·H − fy·h·scale,  H − h·scale, 0)   (centred if shorter than H)
transform: translate3d(x, y, 0) scale(scale)
```

The image never leaves an empty edge; a focal point that cannot reach its target stays as
close as it can. `camera.contain` (0 to 1) blends the base scale from cover to contain in
log space; the scene opening uses it to start on the whole image.

### Between steps: `cameraAt(steps, p, presorted, frame)`

1. **Reachable points.** With `frame = { iw, ih, W, H, fit }`, each step's focal point is
   first moved to where the picture can actually put it (`reachable()`). Otherwise the camera
   would spend scroll travelling through positions that look the same on screen.
2. **Merged stops.** `cameraKeyframes` joins runs of steps with the same camera and no text
   into one stop (at the scene's start or end for leading or trailing runs, at the midpoint
   otherwise), so the camera does not stand still for many wheel notches. Runs with text
   keep their pause for reading. Results are cached per steps array and screen size.
3. **Interpolation.** For `p` between steps A and B: the move takes the last
   `transitionSettings.duration` share (0.05 to 1) of the gap and holds still before that.
   Easing is `transitionSettings.easing` of B (missing: `power2.inOut`; new steps get
   `sine.inOut`), blended with a linear part: `MOVE_RESPONSE = 0.35`, so every bit of
   scrolling moves the camera even at the start of an in-out ease. Zoom is interpolated in
   log space (constant felt speed); focal and target points linearly.
4. **Motion blur.** `blur = transitionSettings.blur × sin(π·t)` (design-unit px, at most 30):
   zero at rest, peak mid-move. Applied to the image layer only by `applyLens`
   (`web/src/shared/ui/lens.js`), with a scale-up of at most 6% to hide soft edges.
5. **Opening.** Negative `p` (−1 to 0) is the opening: from the whole image (`contain` 1,
   zoom 1) straight into step 1, using step 1's easing and blur. `OPENING_HOLD` is 0, so
   the zoom starts with the first scroll.

Before the first step the camera rests on it; after the last it rests on the last.

`visibleRegion` and `projectPoint` give the visible part of the image and where an image
point lands; the focal-point editor uses them.

### Backdrop

Where the image does not cover the screen (during an opening, and always for `contain`
scenes) a darkened, blurred copy of the thumbnail shows behind it, never plain black
(`backdropOpacity`, `applyBackdrop`; style `.sp-backdrop` in `player.css`).

## Text (`web/src/shared/engine/text.js`)

### Scene text (scroll-driven)

- `textWindows(steps)`: each step's text shows from its `progress` until the next step's
  `progress`. A start is never later than `LATEST_TEXT_START = 0.88`, so text on a step at
  100% still appears fully before the scene ends.
- `textStateAt(text, window, p)`: enters at `start + animationDelay` over
  `animationDuration` (fractions of the scene's scroll; default 0.1) with the text's
  easing. It leaves before the next window, over 0.75 × its duration with `power2.in`,
  unless `persist` is set or it is the last step's text.
- Entry offsets (`enterOffset`): slides move 90 design units vertically or 140
  horizontally; `scaleIn` starts at 0.82. Exits continue the direction, shorter.
- `textWrapperStyle` places the box (`left`, `top`, `width` as % of the stage; width 0 means
  as wide as the text up to the right edge). `textBoxStyle` turns sizes into `calc(var(--u)
  × n)`. The fallback font is Inter.

### Intro text (time-driven)

Intro text plays once when the story opens, like a title sequence: a GSAP tween per box
with `animationDelay` and `animationDuration` in seconds and its own easing. It does not
follow the scroll.

### Rich text

`*words*` is italic (upright inside an italic box) and `[words](url)` is a link
(`shared/rules/richText.js`, `web/src/shared/ui/RichText.jsx`). `safeHref` allows only
`http(s)`, `mailto:` and `tel:`, and adds `https://` to bare addresses like `www.x.org`;
other links are shown as plain words. Links are clickable only in the player
(`liveLinks`), not in the editors.

### Easing (`web/src/shared/engine/easing.js`)

GSAP names implemented as plain functions (the server must not need GSAP): `none`,
`power1` to `power4` in, out and in-out, `sine`, `expo`, `circ.out`, `back.out`. `EASINGS`
is the list the editors show. An unknown name falls back to `power2.out`.

## Image sizes (`web/src/shared/engine/imageSizes.js`)

The server sends `story.imageSizes` (`{ [imageId]: [{ w, h, url }] }`, smallest first).

- **Scene:** needed width = image width × base scale × the scene's deepest step zoom × device
  pixel ratio (capped at 2). The smallest file at least 90% of that is used, else the
  largest. Screens under 768 px wide never get more than the 3840 px file.
- **Intro:** the width the cover is drawn at, with its crop, × DPR × 1.05 (it grows about 4%
  as it leaves).
- **Builder:** `sceneDrawnWidth` and `introDrawnWidth` give the width at a stage size and zoom;
  see [admin-editor.md](admin-editor.md#pictures-while-they-load-cr4).
- An image without sizes uses its `imageUrl`.

## The player (`web/src/shared/ui/StoryPlayer.jsx`)

Props: `story`, `onExit`, `exitLabel`, `shareUrl`, `footer`, `showEmptyAfterword` (admin
preview), and `children` (overlay buttons).

1. **Preload.** Before anything shows: the intro picture, scene 1's thumbnail and its sized
   full image, and the story's fonts (`loadStoryFonts`, at most 4 s). A spinner shows the
   percentage. After 12 s it starts anyway.
2. **Timeline.** One GSAP timeline with one ScrollTrigger on the window: it pins the stage,
   runs for `(layout.total + afterword) × window height`, and uses `scrub: true` (no extra
   delay on top of Lenis). Each scene is a tween of a proxy `{ p }` whose `onUpdate` calls
   `renderScene`, which writes the camera transform, blur, backdrop and each text box's
   opacity and transform directly to the DOM through refs. React does not re-render
   while scrolling.
3. **Transitions** animate the scene wrappers: `slideOver` (next scene slides up 1:1 with
   the scroll), `crossfade`, `fadeBlack` (out then in), `slideUp` (next slides up, the
   current moves up 22%, `power2.inOut`), `zoomThrough` (current grows to 1.25 and fades,
   next grows from 0.92).
4. **Intro exit:** `fade` fades and grows the intro to 1.04; `slideOver` slides scene 1 up
   over it. The "Scroll to begin" hint and the Impart header fade as soon as scrolling
   starts.
5. **Smooth scrolling:** Lenis with `lerp 0.06`, `wheelMultiplier 0.7`,
   `touchMultiplier 1.1`, driven from the GSAP ticker with `lagSmoothing(0)` and calling
   `ScrollTrigger.update` on each scroll.
6. **Lazy images.** Every scene first shows its thumbnail. The sized full image loads for
   scenes from one before to two after the current one, and is dropped for scenes more than
   two before or three after.
7. **End.** A progress bar runs along the bottom. Past 98.5% the end card ("The end",
   title, Replay, the exit button, and a link down to the afterword) becomes usable. The
   afterword (`StoryAfterword`) is a normal page section below the pinned stage.
8. **Resizing** (window, full screen, phone rotation, or a viewport change seen by a hidden
   fixed probe element) re-measures and keeps the reader at the same point in the story.
9. **Clean-up** on unmount: ScrollTriggers, tweens, the ticker, Lenis, observers and the
   `sp-playing` class on `<html>`.

The intro, its header and footer, credits and afterword are described in
[public-site.md](public-site.md).

## SceneFrame (`web/src/shared/ui/SceneFrame.jsx`)

`SceneFrame` draws one scene at a given progress and stage size with the same maths as the
player. `mode="play"` draws the text too; `mode="edit"` takes a `textLayer` from the editor
(draggable boxes). The builder's stage, mini preview and timeline preview use it.
`IntroBackdrop` draws the intro picture with its crop (the box centred and as large as fits,
a blurred copy filling the rest) and overlay; the intro editor and the player share it.

The builder passes both a `picture` (from the admin's `usePicture`), which draws the preview until
the full file is ready (`PictureLayers.jsx`,
[admin-editor.md](admin-editor.md#pictures-while-they-load-cr4)). The player never passes it:
it preloads its pictures itself, and draws them with plain `<img>` elements.

## Tests

`web/test/engine.test.js` (19 tests) covers the camera, scene opening, zoom speed, wheel
response, merged stops, reachable points, layout, text timing, motion blur and image sizes.
`web/test/coverCrop.test.js` (5 tests) covers the thumbnail crop. The rules they rely on
(stage unit, intro crop and backgrounds, credits, rich text, fonts, publish validation, the
Cite button) are tested in `shared/test/rules.test.js` (13 tests). All run with `npm test`
at the root. See [testing.md](testing.md). After changing the maths, also
check a real story in the admin preview: tests do not show whether motion feels smooth.

# CR4. Show at once that a picture is changing

Back to the [plan](plan.md#change-requests).

**Asked:** 2026-12-22, by the owner.
**Status:** `completed`

## Why

In the builder, clicking another background image (Introduction) or another scene (Scenes)
moves the tick or highlight at once, but the old picture stays until the new one has
downloaded. The click looks as if it did nothing.

Measured on 2026-12-22 with the story "testing" (4 pictures, from S3):

| File | Size | Download |
|---|---|---|
| Full picture (what the editor loads) | 1.1 to 2.4 MB | 2.8 to 7.5 s |
| Preview (`thumbUrl`, already shown in the left list) | 31 to 46 KB | about 0.3 s |

Causes, from the code:

- `IntroBackdrop` and `SceneFrame` (`web/src/shared/ui/SceneFrame.jsx`) keep the same `<img>`
  and change its `src`; browsers show the old picture until the new file is ready. In
  `SceneFrame` the old full picture also covers the new preview.
- `useHtmlImage` in `FocalCanvas.jsx` keeps the old full picture in the same way.
- The editor always loads the full file, although `story.imageSizes` lists smaller ones.

It happens only the first time; after that the browser has the picture (cached for a year).

## Design

1. **At once:** the new picture's preview fills the canvas, slightly blurred.
2. **While loading:** a small ring takes the place of the tick on the clicked image (on the
   scene card in Scenes), and a thin moving line runs along the top of the canvas.
3. **When ready:** the picture sharpens in about 0.3 s, the line goes and the tick comes back.
4. **Shorter wait:** the editor loads the smallest file that is still sharp at the canvas size
   and zoom, using the existing `pickImageUrl`. The full file is used when no sizes are listed
   (a picture uploaded in this session).
5. **Later clicks are usually instant:** once the current picture is ready, the story's other
   pictures load in the background, one at a time.

Details:

- A picture that is already loaded appears directly: no blur, ring or line.
- Fast clicking: only the last clicked picture counts; an earlier one that arrives late is
  never shown.
- Text, crop, overlay and focal point can be edited while the picture loads.
- If the full picture cannot be loaded, the preview stays and a short note offers "Try again".
- With reduced motion switched on, the picture changes without the fade.
- **The public site does not change.** The player uses `IntroBackdrop` too, so the new
  behaviour is switched on only by the editor.

## Tasks

| No. | Task | Who | Status | Notes |
|---|---|---|---|---|
| CR4.1 | Introduction step: preview at once, ring in place of the tick, line on top, sharpen when ready, note when loading fails; also in crop mode and the small crop previews | ui | `completed` | Done when a first click on each image shows its preview at once, and fast clicking always ends on the last one. Done: one `usePicture` hook drives the stage, crop mode, the crop previews, the ring, the line and the note. The preview shows in the first frame after a click; blur, ring and line come only after 150 ms, so a fast load does not flash them. Checked on a copy of "testing": first clicks (3 to 6 s from S3), seven clicks 120 ms apart, a second click, crop mode, a cropped cover, a failed picture and Try again, and a save that gave the loading picture a new id (simulated: this server does not copy images on save). |
| CR4.2 | Scenes step: the same in the focal view, the Stage & text view and the small viewer, with the ring on the scene card | ui | `completed` | Done when switching scenes never shows the previous scene's picture. Done: the same `usePicture` drives both views, the small viewer and the ring (over the scene card's picture; there is no tick in this list). In the focal view the page now draws the picture under a transparent Konva canvas, so it uses the same layers as the rest. Checked: both views, five scene clicks 100 ms apart, and setting the focal point by click and drag while the picture was still loading, through an autosave. |
| CR4.3 | Load the file that fits the canvas, and load the other pictures in the background | ui | `completed` | Done when the network list shows the smaller file, the picture stays sharp at every canvas zoom, and the new download time is measured against the table above. Done; figures in [Measured after CR4.3](#measured-after-cr43). At every canvas zoom and at 1x and 3x step zoom the loaded file was at least 1.1 times as wide as the picture was drawn. Fault found and fixed: the builder kept the size links from when the story was opened, which go stale when a save moves the pictures; it now takes the new ones from each save. |
| CR4.4 | Full check on a slowed connection: both steps, a new upload, preview and the public story unchanged; `npm test`, build, docs | ui, manager | `completed` | Checked on a test copy, deleted afterwards. The ui part is done, 2026-12-22: `npm test` (13 + 24 + 12) and both builds pass; with delayed responses, both steps, a new upload, a failed picture and Try again work; the admin Preview and the public stories "The Weaver's Afternoon" and "testing" play from the intro to "The end" with every full picture loaded and none of the editor's layers. Not checked: reduced motion in a browser, and a real save that copies pictures (this server has no S3 bucket set). Manager's review: code read, `npm test` passes, and the Stage & text view tried on "testing" with downloads delayed by 1.5 s (preview at once, ring and line, only the last of two quick clicks shown). |

## Measured after CR4.3

Same four pictures of "testing", 2026-12-22, 1440 × 900 window, from S3, no cache. Times are
from the browser, 2 or 3 downloads each.

| File | Used for | Size | Download |
|---|---|---|---|
| Full (what the editor loaded before) | 200% canvas zoom, 3x step zoom | 1.1 to 2.4 MB | 1.9 to 12.0 s |
| `w1920` (1144 to 1316 px wide) | Introduction and Stage & text at Fit to 150% | 337 to 602 KB | 0.8 to 2.1 s |
| `w960` (572 to 658 px wide) | Focal view | 89 to 135 KB | 0.3 to 2.1 s |

Median download: 5.0 s for the full file, 1.3 s for `w1920`, 0.6 s for `w960`. That wait is
only for the first picture: the others were loaded in the background and showed at once.

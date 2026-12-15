# CR1. Thumbnail crop

Back to the [plan](plan.md#change-requests).

**Asked:** 2026-12-15, by the owner, after checking client feedback point 1
([client-feedback-2026-11-23.md](../client-feedback-2026-11-23.md#1-cover-image-crop)).
**Status:** `completed`

## Why

Point 1 asked to choose the part of the cover image that is shown. The intro screen has a
crop tool, but the story cards (public list, admin list, dashboard) always show the centre of
the image. Point 1 was marked done by mistake; it is only partly done until cards can be cropped.

## Agreed design

- The public card is always 4:3, so the box is locked to 4:3: move it and resize it, never
  reshape it.
- Builder step 1, under the cover image: a **Crop thumbnail** button opens a pop-up. It also
  opens by itself right after a cover is uploaded or picked, starting at the centre (today's
  result).
- The pop-up (changed by CR1.6, the first version was an inline panel with a card preview):
  title "Crop thumbnail", one line "The frame is the same shape as the story card.", the
  whole image with the frame, and Reset, Cancel, Save. Only Save changes the story. The step 1
  cover picture shows the saved result.
- Stored as `coverImage.crop` (`{ x, y, w, h }`, fractions of the image). Choosing another
  cover drops it. No cover: the card uses scene 1's image, centred, with no crop.
- All card views use the crop. The admin story list and the step 1 preview become 4:3, like
  the public card; the small dashboard thumbnails centre on the box.
- When the box is small (zoomed in), cards load the full image instead of the 640 px thumbnail,
  so they stay sharp.

## Tasks

| No. | Task | Status | Notes |
|---|---|---|---|
| CR1.1 | Crop maths in `shared/engine`, with tests | `completed` | `coverCrop.js`; 5 tests in `shared/test/coverCrop.test.js`. |
| CR1.2 | Server accepts and keeps `coverImage.crop` | `completed` | Only the zod schema changed: the cover was already copied whole into `thumbnail` and the published snapshot. API test checks save, 400 on a bad box, admin list and public list. |
| CR1.3 | Crop panel in builder step 1 | `completed` | `ThumbCrop.jsx`. Corner handles first sat half outside the image and a drag there could miss; the box and handles are now drawn unclipped. |
| CR1.4 | Cards show the crop (public list, admin list, dashboard, step 1 preview) | `completed` | Shared `CoverImage.jsx`. The public card's hover zoom moved to a wrapper so it grows from the card's centre. |
| CR1.5 | Tests, browser check, docs | `completed` | `npm test`: 36 engine and 12 API tests pass. Checked in the browser on a duplicate of "The Weaver's Afternoon" (deleted afterwards): panel opens after Pick from images, move, corner resize, Reset, Done, card preview; after publishing, the public card, admin card and dashboard thumbnail showed the chosen part; stories without a crop still show the centre. |
| CR1.6 | Crop in a pop-up instead of an inline panel, with plain wording | `completed` | Owner's review: the inline panel broke in narrow windows and its card preview and help texts were not needed. Uses the shared `Modal`; the crop stage is reused. Checked in the browser: Cancel after a drag leaves the story as it was (on "The Weaver's Afternoon"); on a copy (deleted afterwards) Save stored the moved frame, Reset then Save removed the crop, Pick from images opened the pop-up centred, Esc closes it, and it fits a 390 px wide window. Admin build passes. |

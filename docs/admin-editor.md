# Admin dashboard and story builder

The staff side of the app (`web/src/admin/`): pages, the three-step builder, how editing,
saving and publishing work, and the Settings page. Read this before changing anything in
`web/src/admin/`. Rendering maths is in [animation-engine.md](animation-engine.md); fields in
[data-model.md](data-model.md).

## Stack and shared pieces

- React 19, React Router, Vite 8, Tailwind 4 (theme in `web/src/admin/index.css`), lucide icons,
  immer for story state, dnd-kit for drag-to-reorder, Konva (`react-konva`) for the
  focal-point canvas, GSAP for the intro playback, axios for the API.
- Served at `/admin/` (Vite `base` in `web/vite.admin.config.js` and router `basename`).
  Shared code comes through the `@ui`, `@engine` and `@rules` aliases.
- Fonts in `web/src/admin/fonts.js` are bundled so the editor and the public site draw the same
  text.
- UI kit: `components/ui/` (`Button`, `Fields`, `Misc`, `Modal`). Use these instead of new
  one-off controls.
- Required fields have a red `*` (`Field required` or `RequiredMark`): in step 1 the cover
  image, story title and story images; on the login page email and password; in Settings the
  name, the three password fields and the font name.
- Toasts: `useToast()`. Signed-in account: `useAuth()` (`admin`, `isAdmin`, `login`,
  `logout`, `status`).
- `useFooterSettings()` and `useCustomFonts()` load the footer and the uploaded fonts once
  and share them across the app; Settings updates them after each change.

## Routes (`web/src/admin/App.jsx`)

| Path (under `/admin`) | Page | Notes |
|---|---|---|
| `/login` | `LoginPage` | Email, password, "remember me" (ticked by default). Goes back to the page that asked for login. |
| `/` | `DashboardPage` | Story counts by status, live count, image count, recent stories (small thumbnails centred on the thumbnail crop). |
| `/stories` | `StoriesPage` | Cards (4:3, with the thumbnail crop, like the public site), search, status tabs with counts, sort, 12 per page. Card menu: Edit, Preview, Duplicate, Activate or Deactivate (Activate only once published), Delete (admins only, with confirmation). Filters are kept in the URL. |
| `/settings` | `SettingsPage` | Footer, fonts, profile, password, builder preferences, API address. |
| `/stories/new` | `StoryBuilderPage` | New story, step 1 only until it is saved. |
| `/stories/:id/edit?step=1..3` | `StoryBuilderPage` | The builder. |
| `/stories/:id/preview` | `StoryPreviewPage` | Full-screen `StoryPlayer` of the working copy. "Back" (or Esc) returns to where it was opened from. Always shows the afterword section, even when empty. |

The builder and preview are loaded on demand (they carry Konva, GSAP and Lenis). Layout
pages sit in `AppLayout` (sidebar: Dashboard, Stories, Settings, sign out); every page except
login is wrapped in `ProtectedRoute`.

## Builder page (`features/builder/StoryBuilderPage.jsx`)

Header: back (saves first if needed), title and status, "Live version differs" when
`hasUnpublishedChanges`, the three step buttons, a save indicator, and:

| Button | What it does |
|---|---|
| **Save draft** | Creates the story (first time) or saves it. Needs a title. Published stories keep their live version until Update. |
| **Preview** | Saves, then opens the preview. Needs a title and at least one image. |
| **Publish story** / **Update story** | Admins only, after the story exists (`PublishButton.jsx`). While `validateForPublish` finds problems the button is muted, shows their count in an amber badge where the rocket goes, and does nothing on click; hovering it (or tabbing to it) shows "Fix these before publishing / updating" and the list. The badge pops once when the count changes; at zero the rocket pops back and the button turns purple (plan decision D10). Then a click saves and publishes. If the server still refuses, the toast names the problems. |

Steps 2 and 3 open only once the story has been saved and step 1's required fields (red
stars) are done: a cover image, a title and at least one story image (CR2). Until then
step 1's **Continue** and the step 2 and 3 buttons in the top bar are disabled, and beside
Continue a line names what is missing, e.g. "Still needed: cover image" (the same text is the
step buttons' tooltip). A link to step 2 or 3 of an incomplete story opens step 1. Continue
saves and moves to step 2. Buttons are disabled while uploads run, the cover's included. **Save draft** needs only
a title.

### Editing state (`useStoryEditor.js`)

- The story lives in React state and every change goes through `update(recipe)`: an immer
  recipe that mutates a draft. Do not edit the story any other way.
- A version counter marks it dirty; `contentOf(story)` (title, description, author,
  aboutAuthor, bibliography, category, coverImage, intro, scenes) is what gets saved.
- A save never sends the status (CR5): a page opened while the story was a draft would send
  "draft" back after someone else published it and take the story off the website. After every
  save the page takes the true status from the answer. Only the first save of a new story
  sends the chosen one.
- `changeStatus(status)` sends a status change on its own, at once. Edits that are not saved
  yet stay unsaved and are saved as usual.
- Saves, publishing and status changes go through one queue, so they never overlap.
- **Autosave** after `autosaveDelay` seconds (default 3) of no changes, when the story has
  an id and a title and autosave is on (Settings, per browser).
- After every save the server's `imageChanges` are applied with `relinkImages`, without
  marking the story dirty (see [images-and-storage.md](images-and-storage.md)).
- Leaving the page with unsaved changes shows the browser's warning.

### When someone else saved meanwhile (CR5)

- Every save and publish sends `contentVersion`, the version the page's content is based on
  (`baseVersion` in `useStoryEditor.js`). It is taken only from a load, the first save of a new
  story and the page's own saves. Never take it from a status change, a publish or a refusal:
  it can belong to a version the page has not shown, and the next save would overwrite that
  version ([api.md](api.md#a-story-that-changed-meanwhile)).
- When the server refuses with `story_changed`, nothing was saved or published. Autosave stops,
  saves that wait in the queue are not sent, and the edits stay on the page.
  `StoryChangedDialog.jsx` says who saved the story and when, and closes only through a choice:
  - **Save mine as a copy** (`saveCopy`): a new draft, "<title> (Copy)", with the page's
    version, which then opens in the builder. The other version stays as it is.
  - **Load the latest** (`loadLatest`): drops the unsaved edits and shows the saved version.
- There is no "overwrite anyway". If a choice fails, the dialog says why and stays. Both buttons
  wait for running uploads.
- **Pictures in the copy:** a picture the other person removed is deleted on the server when
  they save, unless the published copy or another story still uses it. The copy cannot get it
  back, and the browser may still show it from its cache. So `missingPictures`
  (`lib/missingPictures.js`) looks for them after the copy is made, and the dialog names each
  one (e.g. "Scene 4") before it opens the copy.

### Pictures while they load (CR4)

Full pictures take seconds on a slow line, so a canvas never waits with the old one.
`usePicture({ imageId, url, thumbUrl })` (`hooks/usePicture.js`) returns one `picture`, and
everything on the page follows it: the canvas, the ring, the line and the failure note.

1. The new picture's preview (`thumbUrl`) shows at once.
2. If the full file takes longer than 150 ms, the preview is blurred a little, a ring takes the
   place of the tick on the clicked image (on the scene card's picture in step 3), and a thin
   line moves along the top of the canvas (`PictureStatus.jsx`). A faster load shows none of
   this.
3. When the full file is downloaded and decoded it sharpens in over 0.3 s (at once with reduced
   motion).
4. If it fails, the preview stays and a note offers **Try again**.

- Only the picture asked for last can appear; the download of one that is no longer wanted is
  stopped. A picture that was loaded before appears directly.
- Editing goes on as usual while a picture loads.
- **File size:** `pictureFile` picks the smallest file in `story.imageSizes` that is sharp at
  the width the picture is drawn at: the canvas (canvas zoom included), the intro crop or the
  step's zoom (the deepest step while playing or scrubbing), and the screen's pixel density. A
  larger file that is already loaded is used instead. When a zoom needs a larger file it
  replaces the smaller one without the effect. A picture just uploaded has no sizes until the
  next save, so its full file is used.
- **Next pictures:** once the shown picture is ready, `useNextPictures` loads the step's other
  pictures one at a time, starting with the next in the list. It stops while the shown picture
  loads and when the step is left.
- `lib/pictures.js` loads the files and remembers the ready ones. After a save that moves a
  picture or gives it a new id, `followPictures(imageChanges)` keeps it "the same picture", so
  the new file replaces the old one without the effect.
- Draw a builder picture with `PictureLayers` (or pass `picture` to `IntroBackdrop` or `SceneFrame`), never
  with a plain `<img>` whose `src` changes: browsers keep the old picture until the new file
  is there.

## Step 1: Information (`StepInfo.jsx`)

- **Cover image (required to publish):** upload one, or pick a scene's image. A draft may
  have none ("No cover yet"; its admin card then uses scene 1, centred). The cover has its
  own credit field.
  The step 1 cover picture is 4:3, like the public card, and shows the saved crop.
- **Crop thumbnail** (`ThumbCrop.jsx`): a pop-up (the shared `Modal`) that opens with the
  **Crop thumbnail** button and by itself after a cover is uploaded or picked. Title "Crop
  thumbnail", one line "The frame is the same shape as the story card.", the whole cover with
  a frame locked to the card's 4:3 shape (drag to move, a corner to resize, wheel to zoom,
  arrow keys to nudge), and Reset, Cancel, Save. Nothing changes while dragging: **Save**
  stores `coverImage.crop` (see [data-model.md](data-model.md#image-reference-coverimage)),
  **Cancel**, ✕ and Esc leave the story as it was, **Reset** puts the frame back in the
  centre (saved as no crop). A new cover starts without a crop.
- **Story details:** title (required), description, author (a new story starts with the
  creator's name; "Use my name"), category, status (Active is disabled until published).
- **Status** changes at once, without saving the story. Taking a live story off the website
  (Draft or Inactive) asks first: Draft removes the published copy, Inactive hides it until
  it is Active again. The list and the top bar's buttons are locked while it runs; if it
  fails, a message says why and the list goes back to the true status. A new story keeps its
  choice for the first save.
- **After the story:** "About the author" and "Bibliography" with italic and link buttons.
  Empty means hidden. New stories start with the default texts from `constants.js`.
- **Story images** (`ImageUploader.jsx`, `useUploadQueue.js`): drop or pick files; each
  becomes a scene (`createScene`) in the order chosen, even if uploads finish out of order.
  Up to 3 upload at a time, each with progress, retry and cancel. Checked first in the
  browser (JPEG, PNG, WebP, at most 15 MB). Tiles can be dragged to reorder, replaced (the
  steps are kept, since focal points are fractions) or removed (with confirmation).
- Images that nothing in the story uses any more are deleted right away
  (`releaseImage`); the server refuses if a saved story still uses one.

## Step 2: Introduction (`StepIntro.jsx`)

Left: the background choices: **Automatic** (cover, else scene 1), the cover, and every
scene image. Each background keeps its own text, overlay, footer choice and crop
(`switchIntroImage`), so switching does not lose work. The stage, crop mode and the crop
previews show a clicked image at once ([above](#pictures-while-they-load-cr4)).

Centre: the stage (`StageCanvas`) at the chosen screen shape, with the same Impart header
and footer the reader sees. Buttons: **Add text** (first a title in Playfair Display 104,
then subtitles in Inter 34), **Play intro** (runs the text animation like the player),
**Crop image**.

**Crop mode** shows the whole picture with a box: drag to move, edge handles change one
side, corners both, wheel to zoom, arrow keys to nudge (Shift for bigger steps). The
Backdrop tab has sliders for the same box, Desktop and Phone previews, "Fit to screen
shape" and "Reset crop". Readers see exactly the box, centred; any spare room gets a
blurred copy of the picture.

Right tabs: **Text** (`TextInspector`, timing in seconds), **Layers** (`LayerList`: order,
duplicate, delete), **Backdrop** (crop, "When the viewer scrolls": Scene 1 slides over or
Intro fades away, logo and social icons on or off, overlay colour and opacity).

The (i) credit icon on the stage edits the credit of the picture the intro shows
(`CanvasCredit`).

## Step 3: Scroll experience (`StepScenes.jsx`)

Left: the scene list: drag to reorder, duplicate, delete (with confirmation). A warning
icon marks scenes with publish problems.

Centre has two views:

- **Focal point** (`FocalCanvas`): the whole image, drawn by the page with a transparent
  Konva canvas over it for the marks; click or drag to set the step's
  focal point. A dashed frame shows exactly what a 1920-wide screen of the chosen shape
  will see at this zoom, with the other steps' points and a warning when the point cannot
  reach its screen position. A small live preview of the step sits in the corner
  (`MiniPreview`, using `SceneFrame`).
- **Stage & text** (`StageCanvas` + `SceneFrame`): the scene drawn exactly as the reader
  sees it at this step, with draggable text boxes.

Switching scenes shows the new scene's picture at once in both views and in the small preview
([above](#pictures-while-they-load-cr4)).

Below both: the **timeline** (`StepTimeline.jsx`): the zoom curve across the scene's scroll,
step markers to drag to a new scroll position, a playhead to scrub, a play button (plays
the opening and steps at 1.6 s per screen of scroll), step chips, and **+ Step** (up to
30). Two steps cannot share a position: `freeProgress` moves a new one by 1% steps.
"+ Step" sits at the end of the sideways-scrolling chip row, so with many steps it is
off-screen: client feedback point 11
([client-feedback-2026-11-23.md](client-feedback-2026-11-23.md#11-step-navigation)).

Right tabs:

- **Step N** (`StepInspector`): move earlier or later, duplicate, delete (not the last);
  zoom speed for the scene; scroll position; zoom presets (1, 1.5, 2, 2.5, 3) and a custom
  slider; focal point X and Y, and "Where it sits on screen" (a 3×3 grid of thirds or exact
  values); camera move: easing, move duration (share of the gap), motion blur; this step's
  text list.
- **Text** (`TextInspector`, timing in shares of the scene's scroll): content with italic
  and link, typography (built-in and uploaded fonts; a missing font is marked), colour and
  background, shadow, position and size, opacity, animation (type, duration, delay,
  easing, "Keep until scene ends").
- **Scene** (`SceneSettings`): name, image credit, zoom speed (with presets and "Use this
  speed for all scenes"), image fit (Fill screen or Show whole image), scene opening (Whole
  image first or Start at step 1), overlay, and the transition to the next scene (type and
  length; none on the last scene).

**Add text** adds a box to the current step and switches to the stage view.

### Stage controls (`StageCanvas.jsx`, `EditorToolbar.jsx`)

- Screen shape: 16:9, 16:10, 21:9, 4:3 (default from Settings). Canvas zoom: Fit, 125%,
  150%, 200%.
- Drag a box to move it; it snaps to the centre lines (hold Alt to stop snapping). Drag its
  handle to change the width.
- Keyboard on the stage: arrows move the selected box (Shift for bigger steps), Delete or
  Backspace removes it, Ctrl+D duplicates it, Esc deselects.
- Text fields: Ctrl+I italic, Ctrl+K link (`ItalicWords.jsx`).
- `textOps.js` holds the list helpers (patch, duplicate, remove, layer order, next z-index).

## Settings page (`pages/SettingsPage.jsx`)

| Section | Who can change | What it holds |
|---|---|---|
| Story intro footer (`FooterSettings.jsx`) | Admins (editors see it read-only) | Brand name and whether it shows, logo (upload with `scope=footer`, or the built-in MAP logo), up to 12 buttons: type, on or off, mode (built-in action, share this story, open my link), URL, order. Live preview. Save or reset to defaults. |
| Fonts (`FontSettings.jsx`) | Admins | Upload font files (WOFF2, WOFF, TTF, OTF, at most 10 MB each); weight and style are guessed from file names and can be changed. Each family shows how many stories use it. Deleting warns that those stories fall back to Inter. |
| Profile | Everyone | Name. Email and role are read-only. |
| Password | Everyone | Current, new (at least 8), confirm. |
| Story Builder | Everyone, per browser | Autosave on or off, autosave delay (1 to 15 s), default screen shape. Stored in `localStorage` `sf_prefs`. |
| Connection | | The API address in use. |

## Changing the admin

- New story fields: add them to the zod schema, `contentOf` keys in `useStoryEditor.js`,
  the factory in `shared/rules/defaults.js`, and the player if readers see them. Update
  [data-model.md](data-model.md).
- Anything the reader sees must render through `web/src/shared/ui` so the preview and the
  public site stay the same.
- Check changes in the browser at `http://localhost:5173/admin/` with a real story,
  including the preview.

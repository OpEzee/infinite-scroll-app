# Folder structure

Every tracked folder and what each file is for. Use it to find the file for a task without
searching. How the parts fit together: [architecture.md](architecture.md).

Not in git (see `.gitignore`): `node_modules/`, `dist/`, `release/`, `.env`, `*.log`,
`smoke-out/`, `server/uploads/`.

## Root

| Path | What it is |
|---|---|
| `package.json` | Scripts only (`dev`, `build`, `start`, `test`, `install:all`, per-part `dev:*` and `build:*`) and `concurrently`. Node 20.12 or newer. |
| `scripts/dev-web.mjs` | Development web server on port 5173: runs the admin and client Vite apps in middleware mode and forwards `/api` and `/uploads` to the API. |
| `render.yaml` | Render blueprint for production. |
| `README.md` | Setup and authoring notes for people. |
| `.claude/launch.json` | Dev-server entries for the Claude desktop preview (`web`, `web-all`, `api`, `api-fake`, `admin`, `client`). |
| `CLAUDE.md` | Rules and the docs index for Claude. |
| `docs/` | Reference docs (this folder), the standards `commit.md` and `planning.md`, the plan in `docs/plan/`, and `AWS-S3-Setup-Guide.pdf` from the previous developer. |

## server/

Express API. ES modules (`"type": "module"`). Entry `src/index.js`.

| Path | What it is |
|---|---|
| `package.json` | Scripts: `dev`, `start`, `create-admin`, `test`, `images:check`, `images:to-s3`, `images:sizes`. All load `.env` if it exists. |
| `.env.example` | Every server variable with notes. Copy to `.env`. |
| `src/index.js` | Start-up: check env, connect MongoDB, create the bootstrap admin, listen, schedule the pending-upload cleanup, shut down cleanly. |
| `src/app.js` | Express app: security headers, CORS, health check, `/uploads`, all API routes, `/api/dashboard/stats`, static front-ends, 404 and errors. |
| `src/web.js` | Serves `web/dist/admin` at `/admin` and `web/dist/client` at `/client` when they exist; `/` redirects. |
| `src/config/env.js` | Reads the main variables into `env`; `assertEnv()` stops start-up if `JWT_SECRET` is missing or short. |
| `src/config/db.js` | `connectDb`, `dbReady`, `disconnectDb`; syncs indexes on connect. |
| `src/models/index.js` | All Mongoose models: `Admin`, `Story`, `PublishedStory`, `Image`, `Setting`, `Font`. |
| `src/middleware/auth.js` | `signToken`, `requireAuth` (Bearer JWT, reloads the account), `requireRole`. |
| `src/middleware/upload.js` | multer in memory: `imageUpload` (JPEG, PNG, WebP) and `fontUpload` (WOFF2, WOFF, TTF, OTF). |
| `src/middleware/validate.js` | `validate(schema, part)`: runs a zod schema and puts the result in `req.valid`. |
| `src/middleware/error.js` | `notFound` and `errorHandler` (JSON errors). |
| `src/routes/auth.routes.js` | Login, current account, profile, password. |
| `src/routes/story.routes.js` | Story list, create, read, save, delete, status, publish, duplicate. |
| `src/routes/upload.routes.js` | Image upload and delete. |
| `src/routes/settings.routes.js` | Footer settings. |
| `src/routes/fonts.routes.js` | Uploaded fonts. |
| `src/routes/public.routes.js` | Read-only endpoints for the public site; makes URLs absolute. |
| `src/services/storyService.js` | Story logic: derived fields, list, create, save, status, publish snapshot, duplicate, dashboard numbers, public list and read. |
| `src/services/imageService.js` | Image processing (sharp, WebP sizes), filing images into story folders, cleanup, footer logo, missing sizes. |
| `src/services/imageStore.js` | Chooses S3 or GridFS for images; S3 client, keys and URLs; `checkS3`. |
| `src/services/fileStorage.js` | GridFS read, write and delete with a small memory cache; `serveFile` for `/uploads`; `absolutizeUrls`. |
| `src/services/fontService.js` | Font upload checks, list with where each font is used, delete. |
| `src/services/settingsService.js` | Footer settings read, save and reset. |
| `src/services/adminService.js` | Accounts: bcrypt, login check, bootstrap admin, create admin. |
| `src/validation/schemas.js` | All zod schemas: login, profile, story and its parts, list query, ids, footer. |
| `src/utils/errors.js` | `ApiError` with helpers such as `notFound`, `conflict`, `unprocessable`. |
| `src/utils/inOrder.js` | Runs jobs with the same key one after another; used per story for publish, status, image filing, clean-up and delete. |
| `src/utils/serialize.js` | `newId()` (20 letters and digits), `now()`, `plain()` (`_id` to `id`, dates to ISO). |
| `scripts/create-admin.js` | `npm run create-admin -- --email … --password … [--name …] [--role admin\|editor]`. |
| `scripts/images-to-s3.js` | Checks S3, and copies GridFS images to S3 (`images:check`, `images:to-s3`). |
| `scripts/image-sizes.js` | Adds missing size variants to old images (`images:sizes`). |
| `scripts/demo/` | Demo content: `seed-demo.js` uploads `stories.js` (8 stories) with the 20 pictures in `images/`; `preview-framing.js` renders what each step shows on a 1920×1080 screen into contact sheets, to check focal points before seeding. |
| `test/api.test.js` | API tests against a temporary database on local MongoDB. |

## shared/

The rules shared by the server and the web apps. No dependencies of its own; `package.json`
only sets ES modules and the test script.

### shared/rules/ (plain JavaScript, used by server and web)

The only shared code the server imports. These files import only each other.

| File | What it holds |
|---|---|
| `index.js` | Re-exports every rules file. |
| `constants.js` | Limits and presets: zoom range, scroll lengths, zoom speed presets, opening length, transition and animation types, font families and weights, stage shapes, default author bio and bibliography, `stageUnit`. |
| `defaults.js` | Factories (`createEmptyStory`, `createScene`, `createStep`, `createTextElement`, `createIntroText`, `createIntro`, `imageRef`), `uid`, `cloneScene`, image credit helpers, intro crop helpers, `switchIntroImage`, `collectImageIds`, `relinkImages`. |
| `validate.js` | `validateForPublish` and its issue list (used by the server and the builder). |
| `richText.js` | `*italic*` and `[link](url)` parsing and editing helpers; `safeHref`. |
| `footer.js` | Intro footer: defaults, button types, `normalizeFooter`, `footerIssues`, brand name, citation text. |
| `fonts.js` | Font rules: built-in names, file types and size limit, weight names, `fontFamilyOptions`. |

Also `shared/test/rules.test.js` (rules tests).

## web/

Both front-ends in one package: the admin dashboard, the public site and the code they
share. One `package.json`, one `node_modules`. Each app has its own Vite config, and its Vite
root is its own folder, so its `index.html`, `public/` and optional `.env` sit there.

React code imports with three aliases: `@ui` (`web/src/shared/ui`), `@engine`
(`web/src/shared/engine`) and `@rules` (the root `shared/rules`). Files inside
`src/shared/` use relative imports only.

| Path | What it is |
|---|---|
| `package.json` | Scripts: `dev:admin`, `dev:client`, `build:admin`, `build:client`, `build` (both), `preview:admin`, `preview:client`, `test` (engine tests). |
| `package-lock.json` | One lockfile for both apps. Its internal name still says `story-platform-admin` ([known-issues.md](known-issues.md)). |
| `vite.admin.config.js` | Admin: root `src/admin`, base `/admin/`, builds to `dist/admin`, port 5173 (preview 4173), aliases, dev proxy (`/api`, `/uploads`, `/client` to 5175), old-link redirects. |
| `vite.client.config.js` | Client: root `src/client`, base `/client/`, builds to `dist/client`, port 5175 (preview 4175), aliases, proxy for `/api` and `/uploads`. |

Each config keeps its own pre-bundled packages in `node_modules/.vite/admin` or
`node_modules/.vite/client`, because both apps run at once in `scripts/dev-web.mjs`.
| `test/engine.test.js` | Animation engine tests. |
| `test/coverCrop.test.js` | Thumbnail crop tests. |
| `test/missingPictures.test.js` | Tests for the pictures missing from a copy. |

### web/src/shared/engine/ (plain JavaScript, the animation maths, used by admin and client)

No React and no DOM: Node also runs it (the tests and the server's demo script
`preview-framing.js`, which uses `camera.js`). Imports the rules by relative path
(`'../../../../shared/rules/constants.js'`).

| File | What it holds |
|---|---|
| `index.js` | Re-exports every engine file. |
| `camera.js` | Camera maths: `sortSteps`, `cameraKeyframes`, `cameraAt` (interpolation between steps), `cameraTransform` (focal point to transform), `visibleRegion`, `projectPoint`, `transformToCss`. |
| `layout.js` | Places the whole story on one scroll track (`buildLayout`): intro, scenes, transitions, end; `sceneLengths`, `sceneIndexAt`. |
| `text.js` | When each text box enters and leaves (`textWindows`, `textStateAt`), its entry offset, and its CSS styles. |
| `easing.js` | Easing functions and the `EASINGS` list; `clamp`, `clamp01`. |
| `imageSizes.js` | Picks which image size to load for a screen (`introImageUrl`, `sceneImageUrl`). |
| `coverCrop.js` | Thumbnail crop of the cover on story cards: the 4:3 box (`coverCropBox`), move / resize / zoom, card placement (`coverCropStyle`) and which file to load (`coverImageSrc`). |

### web/src/shared/ui/ (React, used by admin and client)

| File | What it is |
|---|---|
| `index.js` | Re-exports the components and helpers below. |
| `StoryPlayer.jsx` | The story viewer: loading, scroll track, GSAP and Lenis, intro, scenes, afterword. |
| `SceneFrame.jsx` | One scene image with camera, overlay and backdrop (`SceneFrame`, `SceneOverlay`, `IntroBackdrop`). Also used by the builder. |
| `PictureLayers.jsx` | Builder only: a picture's preview, then the full file sharpening in over it. |
| `TextElementView.jsx` | Draws one text box. |
| `IntroHeader.jsx` | Impart header on the cover (logo, search, menu links; `IMPART_HEADER`). |
| `CoverImage.jsx` | The cover picture of a story card with its thumbnail crop. Used by the public list, the admin list, the dashboard and builder step 1. |
| `IntroFooter.jsx` | Share and social buttons, logo and name on the cover; `BRAND_NAME`, `DEFAULT_SHARE_URL`, `resolveShareUrl`. |
| `StoryAfterword.jsx` | "About the author" and "Bibliography" after the last scene. |
| `ImageCredit.jsx` | The (i) icon and its credit text. |
| `RichText.jsx` | Renders `*italic*` and links. |
| `customFonts.js` | Registers uploaded fonts with the browser and waits for the ones a story uses. |
| `lens.js` | Motion blur on the image layer and the blurred backdrop style. |
| `player.css` | Styles for the player. |
| `assets/` | `brand-logo.png` (MAP), `impart-logo.png`, and `logo.svg` (not imported; same file as `src/admin/public/logo.svg`). |

### web/src/admin/

React 19 dashboard, served at `/admin/`.

| Path | What it is |
|---|---|
| `.env.example` | `VITE_API_URL`, `VITE_SHARE_URL` (both optional). |
| `index.html`, `public/` | Page shell, icons and logos. |
| `main.jsx` | Router with base `/admin`, `ToastProvider`, `AuthProvider`. |
| `App.jsx` | Routes; the builder and preview load on demand. |
| `index.css` | Tailwind 4 theme and shared classes. |
| `fonts.js` | Bundled fonts (Inter, Playfair Display, Montserrat, Lora, Oswald, Space Grotesk, Cormorant Garamond, Bebas Neue, Lato). |
| `lib/api.js` | axios client, token store, `authApi`, `storiesApi`, `uploadsApi`, `settingsApi`, `fontsApi`, error helpers. |
| `lib/utils.js` | `cx`, date and size formatting, editor preferences (`sf_prefs`). |
| `lib/missingPictures.js` | Which pictures a story saved as a copy lacks, because they were deleted meanwhile. |
| `lib/pictures.js` | Loads the builder's full pictures, remembers the ready ones and picks the file size (`pictureFile`). |
| `context/AuthContext.jsx` | Signed-in account, login, logout, session expiry. |
| `context/ToastContext.jsx` | Toast messages. |
| `hooks/` | `useElementSize`, `useCustomFonts` (uploaded font list, shared), `useFooterSettings` (footer settings, shared), `usePicture` (preview now, full picture when ready) and `useNextPictures` (loads the others ahead). |
| `components/layout/` | `AppLayout` (sidebar, `ProtectedRoute`, `Brand`), `ErrorBoundary`. |
| `components/ui/` | `Button`; `Fields` (`Field`, `RequiredMark`, `Input`, `Textarea`, `Select`, `NumberInput`, `RangeField`, `Toggle`, `Segmented`, `ColorField`); `Misc` (`StatusBadge`, `Spinner`, `EmptyState`, `ErrorState`, `PageHeader`, `Skeleton`); `Modal`, `ConfirmDialog`. |
| `pages/` | `LoginPage`, `DashboardPage`, `StoriesPage`, `SettingsPage`, `StoryPreviewPage`. |
| `features/builder/` | The story builder (below). |
| `features/settings/` | `FooterSettings`, `FontSettings`. |

### web/src/admin/features/builder/

| File | What it is |
|---|---|
| `StoryBuilderPage.jsx` | The builder page: three steps, save, preview, publish. |
| `PublishButton.jsx` | Publish story / Update story: muted with a count and a hover list of problems until the story can go live. |
| `StoryChangedDialog.jsx` | The message when someone else saved the story meanwhile: save mine as a copy, or load the latest. |
| `useStoryEditor.js` | Story state (immer), dirty tracking, save queue, autosave, relinking images after save, refused saves. |
| `useUploadQueue.js` | Uploads up to 3 images at a time; file checks. |
| `StepInfo.jsx` | Step 1, Information: cover, details, afterword, images. |
| `ThumbCrop.jsx` | Step 1's Crop thumbnail pop-up: the cover with a frame the shape of the story card. |
| `ImageUploader.jsx` | Story image list: upload, reorder, replace, remove. |
| `StepIntro.jsx` | Step 2, Introduction: background, crop, intro text, overlay, footer toggle. |
| `StepScenes.jsx` | Step 3, Scroll experience: scene list, focal view or stage, timeline, inspectors. |
| `FocalCanvas.jsx` | The whole picture with a Konva canvas over it, to place a step's focal point and see the visible region. |
| `PictureStatus.jsx` | The ring, the line on top of a canvas and the note when a picture cannot be loaded. |
| `StageCanvas.jsx` | Screen-shaped stage where text boxes are dragged and resized. |
| `StepTimeline.jsx` | Zoom curve, step markers to drag, preview playhead, "+ Step". |
| `StepInspector.jsx` | `StepInspector` (step settings), `SceneSettings`, `ZoomSpeedControl`. |
| `TextInspector.jsx` | All settings for one text box. |
| `LayerList.jsx` | Intro text layers: order, duplicate, delete. |
| `EditorToolbar.jsx` | `StageControls` (screen shape, zoom), `PanelTabs`. |
| `CanvasCredit.jsx` | The (i) credit icon on the stage, click to edit. |
| `ItalicWords.jsx` | Italic and link formatting for text fields (`FormatBar`, `ItalicTextarea`, Ctrl+I, Ctrl+K). |
| `textOps.js` | Helpers to change a list of text boxes (patch, duplicate, remove, layer). |

### web/src/client/

Public website, served at `/client/`.

| Path | What it is |
|---|---|
| `.env.example` | `VITE_API_URL`, `VITE_SHARE_URL` (both optional). |
| `index.html`, `public/` | Page shell (MAP title), icons, `brand-logo.png`. |
| `main.jsx` | Router: `/stories`, `/stories/:id`, others go to `/stories`. Starts loading uploaded fonts. |
| `api.js` | `fetch` client for the four public endpoints, with a 15 s timeout and small caches; `prefetch` on card hover. |
| `fonts.js` | Bundled fonts (same list as admin). |
| `index.css` | Tailwind theme for the site. |
| `pages/StoriesPage.jsx` | Stories list: header, category filter, cards. |
| `pages/StoryPage.jsx` | One story in `StoryPlayer`, with back and full-screen buttons that fade when idle. |

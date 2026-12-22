# Known issues and history

Problems, loose ends and surprises found while documenting the code (Dec 2026), and how the
project got here. Read this before planning work, and when something behaves oddly. Remove
an item in the same commit that fixes it. Open client requests are tracked in
[client-feedback-2026-11-23.md](client-feedback-2026-11-23.md), not here.

## Behaviour that may surprise

| Issue | Where | Effect |
|---|---|---|
| Every new story starts with one named author's biography (Rachel Parikh) and a six-line bibliography | `server/src/services/storyService.js` (`aboutAuthor ?? DEFAULT_ABOUT_AUTHOR`, `bibliography ?? DEFAULT_BIBLIOGRAPHY`), texts in `shared/rules/constants.js` | Editors must replace them, or the wrong author note is published. A server test expects this default. |
| The built apps are served whenever `web/dist/admin` or `web/dist/client` exist, in any `NODE_ENV` | `server/src/web.js` | After a local `npm run build`, the API on port 4000 also serves the old build. |
| Brand defaults are hard-coded to MAP and Impart | `DEFAULT_BRAND_NAME` (`shared/rules/footer.js`), `DEFAULT_SHARE_URL` `https://map-india.org/` and `IMPART_HEADER` (`web/src/shared/ui/`), `web/src/client/index.html` | Another brand means changing code, not settings (only the footer is in Settings). |
| Sessions are not cut off when a password changes | `server/src/middleware/auth.js` | A token stays valid until it expires (12 h, or 30 days with "remember me"). Deleting the account does end it. |
| A save that reached the server but whose answer was lost (connection dropped, or over 30 s) | `useStoryEditor.js` (`baseVersion`) | The page keeps the old version number, so its next save is refused and it says "You saved this story in another tab or device". Nothing is lost: both choices work. |
| Uploads into a saved story that are never saved with it stay on the server | `cleanupPendingUploads` in `server/src/services/imageService.js` | Only `pending-uploads` is cleaned. Files left by closing the page, or by "Load the latest" or "Save mine as a copy", take up space. |
| Pictures that only the published copy still used stay on the server when that copy is replaced by a new publish, or removed by going back to draft | `tryPublish` and `setStatus` in `server/src/services/storyService.js` | Readers notice nothing; the files take up space. |
| New steps use `sine.inOut`; a step with no easing set is drawn with `power2.inOut` | `createStep` in `shared/rules/defaults.js`; `camera.js`, `StepInspector.jsx` | Not a bug (the editor and player agree), but the two defaults differ. |
| The admin's 15 MB upload check is fixed in code | `MAX_MB` in `web/src/admin/features/builder/useUploadQueue.js` | Raising `MAX_UPLOAD_MB` on the server does not let bigger files through the builder; change both. |
| `npm install` on Windows breaks the web lockfile | `web/package-lock.json` | npm on Windows drops the three `@emnapi` WebAssembly entries, and `npm ci` (Render's build) then refuses the lockfile. The committed lockfile is the old admin one, kept as is: it passes `npm ci`, and its internal name still says `story-platform-admin` (cosmetic). After changing web packages, check `npm ci` passes before committing (plan decision D4). |
| `npm audit` reports 2 critical advisories in the server's production packages | the `mongodb` driver under `mongoose` 8.24.10 (`server/package.json`) | Fixed by moving to Mongoose 9, a breaking upgrade (the Mongoose upgrade in D3). `npm audit fix --force` would do it without review; don't. |
| Likes are kept only in the reader's browser | `IntroFooter.jsx` (`sf_liked_stories`) | No counts anywhere. |

## Missing pieces

- **No account management.** The API has sign-in, profile and password only. Accounts are
  added with `npm run create-admin` or the `.env` start-up admin; there is no way to list,
  change the role of, or delete accounts except in the database.
- **No lint, formatter or `.editorconfig`.** Style is kept by hand
  ([conventions.md](conventions.md)).
- **No front-end or browser tests.** Only engine and API tests ([testing.md](testing.md)).
- **The public site has no search box**, although `GET /api/public/stories` accepts
  `search`.

## Out-of-date text in the repository

| What | Where | Correct state |
|---|---|---|
| `api-fake` preview entry | `.claude/launch.json` | Points to `server/test/fake-server.js`, which does not exist. |
| Font model comment says font files are in the `images` bucket | `server/src/models/index.js` (Font) | They are in the `fonts` bucket (`fileStorage.js`). |
| Image model comment says the files are in GridFS | `server/src/models/index.js` (Image) | GridFS or S3, per `storage`. |
| `render.yaml` has no AWS variables and says images are kept in MongoDB | `render.yaml` | S3 is used when the AWS variables are set; add them on Render ([deployment.md](deployment.md)). |
| README says the admin's `VITE_API_URL` defaults to `http://localhost:4000/api` | `README.md` | It defaults to `/api` on the same site (`web/src/admin/.env.example`, `web/src/admin/lib/api.js`). |
| README says images live in MongoDB / GridFS | `README.md` | GridFS or S3 ([images-and-storage.md](images-and-storage.md)). |
| Node 20.12 given as the minimum | `engines` in the root, server and web `package.json`, `CLAUDE.md`, `docs/development.md`, `docs/folder-structure.md` | Vite 8, its React plugin and rolldown need Node 20.19+ or 22.12+. Render sets Node 22, so deploys work. |
| `server/uploads/` in `.gitignore` | `.gitignore` | Left from when images were kept on disk. |
| Mixed names: "Storyframe", "Storyframe Studio", `interactive-story-platform`, `story-platform-*`, `@story/shared`, repository `infinite-scroll-app` | `package.json` files, `web/src/admin/index.html`, README | Harmless, but search for all of them when renaming. |

## History (from git)

| Date | What changed |
|---|---|
| 18 Nov 2026 | First commit. Firebase back end, images on the server's disk, with Firestore storage and a fall-back for files missing on disk. Render blueprint added. |
| 19 Nov 2026 | Server moved from Firebase to MongoDB (Mongoose models, GridFS images). |
| 23 Nov 2026 | Firebase removed. Slower zooming with a Slow–Fast speed slider. Editable intro footer and font uploads in Settings. Client feedback PDF received. |
| 25 Nov 2026 | Images moved to S3 with one folder per story; per-image intro text, scene overlays, cover-only footer. |
| 26–30 Nov 2026 | Client feedback work: image sizes, immediate zoom response, story afterword. A desktop app was removed. S3 set-up guide added. Merged in pull requests 1 and 2. |
| 15 Dec 2026 | Documentation phase: `CLAUDE.md`, `docs/`, plan and standards ([plan/plan.md](plan/plan.md)). |
| 15–16 Dec 2026 | Thumbnail crop and required fields; folder restructure into `server/`, `web/` (all React, one package) and `shared/rules` ([plan/cr03-folder-restructure.md](plan/cr03-folder-restructure.md)). |

Images uploaded while files were kept on disk may be gone for good; `npm run images:to-s3`
lists them as missing ([images-and-storage.md](images-and-storage.md)).

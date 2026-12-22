# Plan

The main plan for the Infinite Scroll storytelling app. Development follows this file and the
change requests linked from it, and every item's status is kept true as work happens.

Changes and corrections the owner asks for after review are change requests: each is listed in
[Change requests](#change-requests) below, with its own file in this folder when it needs one.

**Last updated:** 2026-12-22
**Now:** Paused on 2026-12-22, to be continued on another computer. Start at [Continue here](#continue-here). CR5 (safe when two people use the admin) is half built. CR4 waits for the owner's check. CR1 to CR3 are done.

## How to read this

Numbering: `1` is a phase, `1.1` a sub-plan, `1.1.1` a task. Change requests are numbered
`CR1`, `CR2`…, and their tasks `CR1.1`, `CR1.2`….

| Status | Meaning |
|---|---|
| `not-started` | Nothing done yet. |
| `started` | A task that is being worked on now. |
| `ongoing` | A phase or sub-plan with some tasks done or started and some left. |
| `paused` | Begun, then put on hold. The reason is in the Notes column. |
| `completed` | Finished and checked. |

Rules for keeping it true:

- A task moves to `started` when work begins and to `completed` only after it is checked.
- A parent is `completed` only when all its children are.
- The status change is committed together with the work it describes.
- New work is first proposed to the owner. Only after the owner agrees is it added here, and
  only then is it done.

Where work goes:

| Kind of work | Where it goes |
|---|---|
| A fault found while doing a planned item | That item's notes here. |
| A change or correction the owner asks for | A row in [Change requests](#change-requests); its own file `crNN-<what-it-does>.md` if it has more than one task or needs a decision. |

## Continue here

Written on 2026-12-22, when work was paused to move to another computer. Remove this section
once work is running again and its points are dealt with.

**Where it stands:** CR5.1, CR5.2 and the builder half of CR5.3 are finished, checked and
committed on `develop`. The server half of CR5.3 and everything after it is not begun; no
half-finished code was left behind.

**Next steps, in this order**

1. Set up the new computer (below) and run `npm test`: 13 rules, 26 engine and 20 API tests pass.
2. CR5.3, server half; then CR5.4, CR5.5, CR5.6. What to build and check is in
   [cr05, Left to do](cr05-safe-shared-editing.md#left-to-do).
3. The owner checks CR4 (can be done at any time), and CR5 when CR5.6 is done.
4. The owner answers the open questions under [Waiting on](#waiting-on-the-owner-or-others).
   Then the next plan is written.

**What is not in the repository**

| What | What to do on the new computer |
|---|---|
| `server/.env` (secrets, never committed) | The owner sets it up from `server/.env.example` ([development.md](../development.md#first-time-setup)). |
| The stories, accounts and settings | They are in the MongoDB on the old computer. A new database starts empty: create the first admin and a test story, or the owner copies the database over. "testing", named in the CR notes, is such a story. |
| The "ui" and "server" sessions and the manager's chat | Start new ones. D16 and D20 say how they work together. |

**Working agreements that were only said in chat**

- Commit finished, checked tasks directly on `develop` (D8, D9). The owner pushes or asks for
  it; do not bring it up.
- Ask before starting, stopping or restarting a service, each time. The API was started without
  watch mode, so it needed a restart to run new server code.
- The owner signs in themselves. Ask before creating any test account.
- Never test on the owner's stories: use a duplicate and delete it afterwards.
- Explain plans in simple words with a visual sketch, using the real wording of the screen.

## Overview

| No. | Phase | Status |
|---|---|---|
| 0 | Project documentation and standards | `completed` |

## Change requests

| No. | Change request | File | Asked | Status |
|---|---|---|---|---|
| CR1 | Thumbnail crop: choose the part of the cover image shown on story cards (client feedback point 1) | [cr01-thumbnail-crop.md](cr01-thumbnail-crop.md) | 2026-12-15 | `completed` |
| CR2 | Required fields: red stars, cover required, step 1 and Update story locked until done | [cr02-required-fields.md](cr02-required-fields.md) | 2026-12-15 | `completed` |
| CR3 | Folder restructure: `server/`, one `web/` for all React, `shared/rules` for what both use | [cr03-folder-restructure.md](cr03-folder-restructure.md) | 2026-12-15 | `completed` |
| CR4 | Builder pictures: show at once that a picture is changing, and load it faster | [cr04-image-loading-feedback.md](cr04-image-loading-feedback.md) | 2026-12-22 | `completed` |
| CR5 | Safe when two people use the admin: no accidental unpublishing or overwriting, separate sign-ins per tab, a password change signs out other devices | [cr05-safe-shared-editing.md](cr05-safe-shared-editing.md) | 2026-12-22 | `paused` |

## Queue

Approved plans go to the sessions one at a time (D20). When a plan is finished the owner checks it;
feedback is reworked first, and the next plan starts only after the owner is satisfied.

| Order | Plan | State |
|---|---|---|
| 1 | CR4 | Built and reviewed by the manager. Waits for the owner's check. |
| 2 | CR5 | Paused after the builder half of CR5.3 (started before D20). The owner checks it when CR5.6 is done. |

### Being discussed, not approved

Nothing here may be built yet. Each needs the owner's yes, then a plan the owner approves.

| Order | Problem | Where it stands |
|---|---|---|
| 1 | "+ Step" leaves the screen when a scene has many steps ([client point 11](../client-feedback-2026-11-23.md#11-step-navigation)) | Seen at 1440 × 900 from 11 steps on. Proposed with a sketch: the button stays fixed on the right, only the step chips scroll, a thin scroll bar shows when they do not fit, and a selected or new step moves into view. File: `StepTimeline.jsx`. Waits for the owner's answer; it would be CR6. |
| 2 | Social icons only after Share is clicked (client point 7) | Not discussed yet. |
| 3 | "LOOK A LITTLE CLOSER" title layout (client point 7) | Not discussed yet. |
| 4 | Embedding in the Impart website (client point 8) | Needs a decision with the client. |
| 5 | Mongoose 9 security upgrade, with the Node minimum corrected ([known-issues.md](../known-issues.md)) | Not discussed yet. |
| 6 | A Users page in the admin, together with D17 | Not discussed yet. |

Also open: an S3 bucket of the owner's own (D3), written answers to the client on points 2 and
9, leftover story content (client point 7), and the out-of-date texts in
[known-issues.md](../known-issues.md).

## Decisions

| No. | Question | Answer | Status |
|---|---|---|---|
| D1 | Approve each commit message first, or commit each finished task directly? | Commit each finished, checked task directly during Phase 0. The owner reviews the whole phase before anything is pushed. | `decided` |
| D2 | Copy the commit and planning standards into the repo, or only link to the owner's folder? | Copy them into `docs/`, so the repo works on any machine. | `decided` |
| D3 | Put other known work in the plan now? | Only Phase 0 for now. Other work (client feedback gaps, own S3 bucket, folder restructure, Mongoose upgrade) is proposed later as change requests. | `decided` |
| D4 | What happens to the uncommitted lockfile changes and the QA test script? | Kept out of Phase 0 commits and dealt with separately. On 2026-12-15 the lockfile changes were discarded (npm 11 on Windows had dropped Linux and WebAssembly entries the Render build needs), and the QA script, its test story and its login lines in `server/.env` were removed. | `decided` |
| D5 | Should `README.md` point to the new docs? | Yes, one short line. | `decided` |
| D6 | Which planning standard? | Version 2 (`planning-v2-lean-session-start.md`): a session starts by reading the top of this plan and only open change requests. | `decided` |
| D7 | Add small `CLAUDE.md` files in subfolders as a second reminder? | No. The routing table in the root `CLAUDE.md` is enough, and fewer files stay current more easily. | `decided` |
| D8 | Which branch does the work go on? | `develop`, which the owner treats as the working main. `main` stays at `14d99b0` (Merge pull request #2) and gets nothing unless the owner asks. On 2026-12-15 the Phase 0 commits were moved from `main` to `develop`. | `decided` |
| D9 | Now that Phase 0 is over, approve each commit message first, or commit each finished task directly? | Commit each finished, checked task directly, without asking. Still never push unless asked. | `decided` |
| D10 | CR2: how does a blocked Update story button say what is missing? | Muted button with a styled count badge in place of the rocket; the list shows on hover; the number pops once when it changes; the rocket comes back at zero. No click to open, no continuous toggling. | `decided` |
| D11 | CR2: can Save draft work without a cover? | Yes. A draft needs only a title. | `decided` |
| D12 | Which screens is the admin panel designed for? | Laptops and PCs. Phone use is not a design goal (hover can be relied on). | `decided` |
| D13 | CR3: where does the animation maths (camera, layout, text, easing, image sizes, cover crop) go? | Into `web/src/shared/engine`: only the browser uses it. Only the rules stay shared with the server. | `decided` |
| D14 | CR3: what is the folder layout? | `server/`; `web/` with `src/admin`, `src/client`, `src/shared/ui`, `src/shared/engine` and still two builds; `shared/rules` at the root. Details in [cr03](cr03-folder-restructure.md). | `decided` |
| D15 | CR3: what short import names do React files use? | `@ui`, `@engine`, `@rules`. Engine files use relative paths, because Node runs them too. | `decided` |
| D16 | Who does the work from now on? | The main session is the manager: it plans with the owner and reviews. Work goes to two sessions, "ui" (front-end) and "server" (back-end, shared rules, deploy). They may use subagents when that saves at least about 10 minutes and stays accurate. | `decided` |
| D17 | Editors cannot publish, but setting a story to draft deletes its published copy (and inactive hides it). Is that intended for editors? | | `open` |
| D18 | CR5: what can someone do when their save is refused because the story was saved by someone else? | Save mine as a copy, or load the latest. No "overwrite anyway" button. | `decided` |
| D19 | CR5: two sign-ins in one browser? | Each tab keeps its own sign-in. | `decided` |
| D20 | How does work move from one plan to the next? | The owner and the manager discuss problems and write plans while the sessions build. Approved plans wait in the queue. The owner checks each finished plan: feedback is reworked; once satisfied, the manager sends the next approved plan. | `decided` |

## Waiting on the owner or others

| Item | Affects |
|---|---|
| The owner's check of CR4: in a story, click different backgrounds in Introduction and switch scenes in Scroll experience. The new picture shows at once, blurred while it loads, then sharp | Closing CR4 in the queue |
| Should "+ Step" stay fixed on the right, as in the sketch? | Writing CR6 |
| Test accounts for two people | CR5.6; ask before creating them |
| D17: the owner decides whether editors may take a story off the site (set it to draft) | The status rules for editors in `storyService.js`; nothing planned yet |

## 0. Project documentation and standards — `completed`

Give every new session the knowledge it needs without searching the code: a small `CLAUDE.md`
that is always loaded, and focused docs in `docs/` that are read only when a task needs them.
Every doc is written from the code as it is, not from older notes.

| No. | Item | Status | Notes |
|---|---|---|---|
| 0.1 | Standards | `completed` | |
| 0.1.1 | `docs/commit.md`: exact copy of the owner's commit rules | `completed` | Checked: file hash matches the owner's `COMMIT.md`. |
| 0.1.2 | `docs/planning.md`: exact copy of the owner's planning rules, version 2 | `completed` | Checked: file hash matches the owner's `planning-v2-lean-session-start.md`. Re-copied on 2026-12-15 after the owner added one sentence to section 10 (do not read lower phase sections or completed change requests unless needed); hash matches again, and the same sentence was added to the planning block in `CLAUDE.md`. |
| 0.2 | Reference docs | `completed` | |
| 0.2.1 | `docs/architecture.md`: apps, request flow, dev vs production, storage, login and roles | `completed` | Old `ARCHITECTURE.md` renamed with `git mv` and its text replaced. Checked against `server/src/index.js`, `app.js`, `web.js`, `middleware/auth.js`, the route files' `requireRole` calls, `storyService.js` (status and publish), `imageStore.js`, `scripts/dev-web.mjs`, both Vite configs, root `package.json`, admin `lib/api.js` and client `api.js`. |
| 0.2.2 | `docs/folder-structure.md`: every folder and key file | `completed` | Checked against `git ls-files`: every tracked file is listed, except the 20 demo pictures (listed as a folder). Export names checked by searching each file. Found `shared/package.json`, so `architecture.md` was corrected in its own commit. |
| 0.2.3 | `docs/data-model.md`: collections and fields, draft vs published copy | `completed` | Checked field by field against `models/index.js` and `validation/schemas.js`; defaults against `shared/engine/defaults.js`, `constants.js` and `footer.js`; status and publish rules against `storyService.js`; publish checks against `validate.js`. Found model comments that are out of date (image and font storage), to record in 0.2.14. |
| 0.2.4 | `docs/api.md`: every endpoint, who may call it, inputs and outputs | `completed` | Checked against every file in `server/src/routes/`, `app.js`, the middleware (`auth`, `validate`, `upload`, `error`), `utils/errors.js`, the services each route calls, and the calls in admin `lib/api.js` and client `api.js`. |
| 0.2.5 | `docs/animation-engine.md`: scroll layout, zoom math, text timing, image sizes, the player | `completed` | Checked against `shared/engine/` (`camera.js`, `layout.js`, `text.js`, `constants.js`, `easing.js`, `imageSizes.js`, `richText.js`), `shared/react/` (`StoryPlayer.jsx`, `SceneFrame.jsx`, `lens.js`, `customFonts.js`, `TextElementView.jsx`, `RichText.jsx`, `player.css`) and the test names in `engine.test.js`. |
| 0.2.6 | `docs/admin-editor.md`: builder, editing tools, settings, saving and publishing | `completed` | Checked against `App.jsx`, every page in `admin/src/pages/`, every file in `features/builder/` and `features/settings/`, `useStoryEditor.js`, `useUploadQueue.js`, the hooks and `lib/utils.js`. |
| 0.2.7 | `docs/public-site.md`: stories list, story page, header, footer, sharing, credits, afterword | `completed` | Checked against every file in `client/src/`, `client/index.html`, and `IntroFooter.jsx`, `IntroHeader.jsx`, `StoryAfterword.jsx`, `ImageCredit.jsx`, `StoryPlayer.jsx`, `shared/engine/footer.js` and the credit helpers in `defaults.js`. Embedding headers will be checked against a running server in 0.4.1. |
| 0.2.8 | `docs/images-and-storage.md`: uploads, sizes, folders, S3 vs GridFS, cleanup, relinking, migrations | `completed` | Checked against `imageService.js`, `imageStore.js`, `fileStorage.js`, `fontService.js`, `middleware/upload.js`, `public.routes.js`, the story service's save, delete and publish code, the clean-up timer in `index.js`, both image scripts, and `collectImageIds` / `relinkImages`. |
| 0.2.9 | `docs/development.md`: setup, environment variables, running, ports, local MongoDB | `completed` | Checked against `server/.env.example`, `config/env.js`, `config/db.js`, `index.js`, `web.js`, `middleware/error.js`, `adminService.js` (start-up admin), `scripts/create-admin.js`, `scripts/dev-web.mjs`, every `package.json`, both Vite configs, both front-end `.env.example` files and `.claude/launch.json`. Found that `web.js` serves the builds whenever `dist` exists, not only in production. |
| 0.2.10 | `docs/deployment.md`: Render, build, Atlas, S3, security headers, embedding | `completed` | Checked against `render.yaml`, `app.js`, `web.js`, `auth.routes.js` (rate limit), `middleware/error.js`, `imageStore.js`, `images-to-s3.js`, `server/.env.example`, the README's deploy section and the Lenis set-up in `StoryPlayer.jsx`. Headers will be checked against a running server in 0.4.1. |
| 0.2.11 | `docs/conventions.md`: coding style from the code, and which doc to update for which change | `completed` | Style checked across all tracked source files (no TypeScript, no tab indents, no double-quoted imports, file name patterns). Server rules checked against routes, `validate.js`, `errors.js`, `serialize.js`; shared purity by searching `shared/engine` for DOM use; storage keys by search. While checking, found and fixed the upload path in `images-and-storage.md` and added the demo scripts to `development.md`. |
| 0.2.12 | `docs/testing.md`: automated tests and visual checks | `completed` | Checked against both test files, every `package.json` test script, and a run on 15 Dec 2026: shared 31/31 passed; the server suite could not connect because no MongoDB was running at `127.0.0.1:27017` (no `MongoDB` service on this machine). It passed 12/12 in an earlier session. |
| 0.2.13 | `docs/client-feedback-2026-11-23.md`: the client's 12 points and their verified status | `completed` | Points re-read from the PDF (summarised, not copied). Statuses from the earlier browser check, re-checked in code: crop, credits, Lato, italics, links, header, footer, afterword, `StepTimeline.jsx` (the "+ Step" button is inside the scrolling chip row), helmet defaults, image sizes, git history for point 10. |
| 0.2.14 | `docs/known-issues.md`: technical debt and project history | `completed` | Each item re-checked in the file it names (story defaults, `web.js`, `auth.js`, easing defaults, auth routes, model comments, `launch.json`, `render.yaml`, README, `.gitignore`, package names); history from `git log`. Left out the MongoDB driver warning seen earlier, because it could not be re-checked without a running MongoDB. While checking, linked the repo's S3 guide from `deployment.md`. |
| 0.3 | Entry points | `completed` | |
| 0.3.1 | `CLAUDE.md`: overview, main rules, commands, docs index, routing and doc-update rules | `completed` | 110 lines, no `@` imports. Planning block copied word for word from `docs/planning.md` section 10. Every doc link checked to open an existing file; commands checked against the root and server `package.json`. The doc-update table in `conventions.md` was replaced by a pointer, so there is one copy. |
| 0.3.2 | `README.md`: one line pointing to `CLAUDE.md` and `docs/` | `completed` | The line replaces the README's link to `docs/ARCHITECTURE.md`, which no longer existed; that item was removed from `known-issues.md`. The README's other out-of-date lines are left as listed in `known-issues.md` (D3). |
| 0.3.3 | Check every correct part of the old `docs/ARCHITECTURE.md` is covered by the new docs | `completed` | Windows treats `ARCHITECTURE.md` and `architecture.md` as one file, so 0.2.1 renames the old file and replaces its text. Went through the old file (kept from before the rename) section by section and searched the new docs for each point: overview, ids, embedded story document, draft and publish, story, scene, step and text fields, design units, timing, every endpoint, upload checks, in-memory listing, screens, camera maths, log-space zoom, scroll timeline, text reveal, Lenis, image loading and clean-up. Only the listing scale note was missing; added to `api.md`. Its out-of-date parts (GridFS only, old folder names, `SceneView`, `IntroView`, `styles.css`) were not carried over. |
| 0.4 | Check | `completed` | |
| 0.4.1 | Code against docs: routes, environment variables, paths, model fields | `completed` | By script: all 26 routes (route files and `app.js`) appear in `api.md`; every key in `models/index.js` appears in `data-model.md`; every file path written in the docs exists in git (except the documented missing `fake-server.js`, built `dist/index.html` and plan-file examples); every `process.env` / `import.meta.env` name is in `development.md` once `CLIENT_PROXY_TARGET` and `MONGODB_TEST_URI` were added (`BASE_URL` is Vite's own). Headers checked on the real app with `NODE_ENV=production`: `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'`, CORP `cross-origin`, public CORS open, public `no-cache`, health 503 without a database; all as documented. |
| 0.4.2 | Every link in `CLAUDE.md` and `docs/` opens an existing file | `completed` | By script over `CLAUDE.md`, `README.md` and every file in `docs/`: 77 relative links, each file exists and each `#anchor` matches a heading in its target. The script's three other hits are `[words](url)` syntax examples inside inline code, not links. |
| 0.4.3 | Fresh-chat test: an agent with only `CLAUDE.md` answers typical questions from the right doc | `completed` | A fresh agent was told to start from `CLAUDE.md` and read no source code. It answered 7 typical questions (upload limit, draft vs live, roles, "+ Step" fix and docs to update, iframe embedding, image size choice, commit rules), all correct when checked against the code, using only the routed docs (9 of 16, no code). Gaps it reported, fixed here: `CLAUDE.md` now says where the `Plan:` line comes from and that commits wait for approval unless the owner said otherwise; `admin-editor.md` names `StepTimeline.jsx` and links to feedback point 11; `data-model.md` says a `status` in a save follows the status rules; `known-issues.md` lists the admin's fixed 15 MB check. Not changed: where to stop reading the plan, since that wording is the owner's standard. |

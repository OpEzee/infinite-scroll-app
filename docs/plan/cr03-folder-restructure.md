# CR3. Folder restructure

Back to the [plan](plan.md#change-requests).

**Asked:** 2026-12-15, by the owner.
**Status:** `completed`

## Why

The folders grew by history, not by design:

- `admin/` and `client/` are two separate React projects. Every package the public site uses
  is also in the admin, so React, Vite, Tailwind and the fonts are installed twice (about
  116 MB twice over), and every upgrade has to be done twice.
- `shared/engine/` holds two different things under one name: the animation maths, which
  only the browser uses, and the rules (limits, defaults, publish checks, footer, fonts),
  which the server and the browser both use. From the folder alone you cannot tell whether a
  change there affects the server.
- `shared/react/` sits outside the front-end, though only the front-end uses it.

Nothing about how the app behaves changes. Files move and import paths change; no feature,
look or speed changes.

## Agreed layout

```
infinite-scroll-app/
├── server/                API: uses shared/rules only
├── web/                   all React, one package.json, one node_modules
│   ├── vite.admin.config.js     builds /admin/  → web/dist/admin
│   ├── vite.client.config.js    builds /client/ → web/dist/client
│   └── src/
│       ├── admin/         was admin/src
│       ├── client/        was client/src
│       └── shared/        used by admin + client only
│           ├── ui/        was shared/react (player, header, footer, cover image…)
│           └── engine/    camera, easing, layout, text, imageSizes, coverCrop
└── shared/
    └── rules/             constants, defaults, validate, footer, fonts, richText
```

- **Still two builds** (D14). Readers never download the editor's libraries, and the public
  site can still be built on its own (useful for embedding in Impart, client point 8).
- **`richText` is a rule, not animation.** The server's font check (`fonts.js`) uses it to see
  whether a story uses italics, so it stays in `shared/rules`.
- **`coverCrop` goes to the web engine.** Only the admin and the cards use it; the server checks
  the crop's shape with its own schema.
- **Who imports what:** `server/` → `shared/rules` only. `web/` → its own folders and
  `shared/rules`. `shared/rules` imports nothing outside itself and has no npm packages.
  The one exception is the development-only demo script
  `server/scripts/demo/preview-framing.js`, which imports the camera from `web/`.

## Rules for the work

- **Short import names only in React code** (D15): `@ui`, `@engine`, `@rules` in the Vite
  configs. The engine files import the rules by relative path, because Node also runs them
  (tests and the demo script) and Node does not know Vite's names.
- **Files move with `git mv`**, so their history follows them.
- **Every commit leaves the app working**: `npm test` passes and both front-ends build.
- **The new lockfile must keep the Linux build packages** Render needs (see D4: npm on Windows
  once dropped them). Check before committing.
- **Each task updates the docs that name the paths it moved**, in the same commit.
- **One session works at a time.** Both work in the same folder, and each task changes paths
  the next one depends on.
- **Dev servers:** the manager stops and restarts them between tasks (approved by the owner on
  2026-12-15). The site on 5173 is stopped while `web/` is created; port 4000 is freed for the
  production run in CR3.4.
- **Leftovers:** after CR3.2 the old `admin/` and `client/` folders (`node_modules`, `dist`,
  about 250 MB, not in git) are deleted (approved by the owner on 2026-12-15).

## Tasks

| No. | Task | Who | Status | Notes |
|---|---|---|---|---|
| CR3.1 | Split the rules: move `constants`, `defaults`, `validate`, `footer`, `fonts`, `richText` to `shared/rules/`; update every import (server, scripts, tests, `shared/engine`, `shared/react`, admin, client); split the tests and the `index.js` re-export file to match | server | `completed` | Done when `npm test` passes, both front-ends build, and the server imports only from `shared/rules`. Six files moved with `git mv`; imports fixed in 8 server files, 17 admin files, 3 engine and 5 `shared/react` files. `index.js` split into `shared/rules/index.js` and `shared/engine/index.js` (only the tests import them). Tests split into `rules.test.js` (13) and `engine.test.js` (18). Checked: `npm test` 36 shared + 12 API pass; admin and client build (`dist` deleted after); search finds no import of a moved file under `shared/engine`, and the server imports only `shared/rules` (plus the demo `preview-framing.js` camera import). `CLAUDE.md` rows naming `shared/engine/` left for the manager. |
| CR3.2 | Create `web/`: move `admin/src`, `client/src`, `shared/react` and the animation files into `web/src/`; one `package.json` and lockfile; two Vite configs with `@ui`, `@engine`, `@rules`; update `scripts/dev-web.mjs` and the root scripts | ui | `completed` | Done when dev runs from `web/` and the dashboard, all three builder steps, preview, thumbnail crop, public list and a story work in the browser. Moved with `git mv`; each app's Vite root is its own folder (`web/src/admin`, `web/src/client`) holding its `index.html`, `public/` and `.env.example`; engine tests in `web/test/`; each app has its own Vite cache (`node_modules/.vite/<app>`). The admin and client dependencies were identical, so no version had to be chosen. Lockfile: npm on Windows dropped the three `@emnapi` WebAssembly entries again (D4) and `npm ci` then refused it, so admin's lockfile is kept as it was: it passes `npm ci`, has the Linux x64 rolldown, lightningcss and Tailwind oxide builds, and its internal name still says `story-platform-admin` (cosmetic; in known-issues.md). Checked: `npm test` 13 rules + 23 engine + 12 API pass; `npm --prefix web run build` builds `web/dist/admin` and `web/dist/client` (deleted after); in the browser on 5173 the stories list, builder steps 1 to 3, the Crop thumbnail pop-up (opened and cancelled), preview, Settings footer and fonts, the public list and a story scrolled to the end work with no console errors; nothing saved. Old `admin/` and `client/` folders deleted. Search finds no old path except `server/src/web.js` and `server/scripts/demo/preview-framing.js` (CR3.3). |
| CR3.3 | Server serving and deploy: `server/src/web.js` serves `web/dist/admin` and `web/dist/client`; `render.yaml`; the demo script's camera import | server | `completed` | Done when a local production build starts and serves both sites. `web.js` defaults are now `web/dist/admin` and `web/dist/client` (`ADMIN_DIST` and `CLIENT_DIST` still override); the demo `preview-framing.js` imports `web/src/shared/engine/camera.js` and was run once (8 contact sheets, written outside the repo). `render.yaml` needed no change: `npm run build` and `npm start` match the root scripts. Docs: the "until CR3.3" notes removed and `web.js` paths updated. Checked: `npm test` 13 rules + 23 engine + 12 API pass; `npm --prefix web run build`, then the server with `NODE_ENV=production` and `API_PORT=4100` set for that process only (everything else from `server/.env`): health 200, `/` redirects to `/client/stories`, `/admin/`, `/admin/stories`, `/client/stories` and `/client/stories/<id>` give `index.html` (`no-cache`) and their JS and CSS (200, one-year `immutable`), public stories API 200; then stopped and `web/dist` deleted. Search outside `docs/plan` finds no `admin/dist`, `client/dist` or old `shared/engine` path. |
| CR3.4 | Full check: clean install from scratch, `npm test`, production run, browser walkthrough, search for old paths in code and docs; manager reviews the whole change | server, ui, manager | `completed` | After this the owner decides when to push, so Render can be checked. Clean install (server): a fresh clone of `develop` at `6e4da62` ran the root `npm run build` (what Render runs) with no lockfile complaint in about 13 s (warm npm cache); 13 rules and 23 engine tests pass there; nothing in the build depends on files outside git except `server/.env`. Production walkthrough (ui): the build served on port 4100 showed the list (11 cards with crops), a story scrolled to the end and the admin sign-in page, with every asset 200 and no app console errors. Manager: reviewed each commit (`f3ea52e`, `cfcd3e8`, `79e7794`, `6e4da62`): moves are renames, the lockfile is byte for byte the old admin one, and no old path is left outside plan history. Found, not part of CR3 (in known-issues.md, for the owner to plan): `engines` says Node 20.12+, but Vite 8 needs 20.19+ or 22.12+ (Render uses Node 22, so deploys work); `npm audit` reports 2 critical advisories in the `mongodb` driver under Mongoose 8, fixed by the Mongoose upgrade (D3). Not checked: a deploy on Render (needs a push). |

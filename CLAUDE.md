# Infinite Scroll Stories

Scroll-driven picture stories for the Museum of Art & Photography (MAP) and its Impart
website. Editors build a story in the admin from images: an intro screen, then scenes where
scrolling zooms the camera to focal points and reveals text. Readers scroll through it on the
public site.

| Part | What it is |
|---|---|
| `server/` | Express 5 API on MongoDB (Mongoose). Images in S3 or GridFS. In production it also serves both built front-ends. |
| `web/` | All React code, one package, two builds. `src/admin/`: dashboard and three-step story builder, at `/admin/`. `src/client/`: public site (story list and story player), at `/client/`. `src/shared/ui/`: the story player and parts used by admin preview and client. `src/shared/engine/`: animation maths. |
| `shared/rules/` | Limits, defaults, publish checks, footer and font rules, used by the server and `web/`. |

This file is always loaded; the details live in `docs/`. Read a doc only when the task needs
it, using the tables below. Do not search the whole codebase for something a doc answers.

## Planning

At the start of every session read `docs/plan/plan.md` down to the first phase section (Now,
Overview, Change requests, Decisions, Waiting on), and the files of change requests that are not
completed. Do not read the phase sections below that, or the files of completed change requests,
unless the task needs them. Before working in the area of a completed change request, read its file too. If the
owner says "full context", read the whole plan and every change request.

1. Work only on items that exist in `docs/plan/plan.md` or in a change request linked from it.
   If something new is needed, describe it to the owner and ask first. Only after the owner
   agrees, add it to the plan, and only then do it.
   - A fault found while doing a planned item belongs to that item's notes.
   - A change or correction the owner asks for is a change request: a row in the main plan's
     "Change requests" table and, if it has more than one task or needs a decision, its own
     file `docs/plan/crNN-<what-it-does>.md`, linked from that row and linking back.
2. Keep the status true. Set an item to `started` when work begins and to `completed` only
   when it is finished and checked. Update parents too, and a change request's row together
   with its own file.
3. One plan item at a time, in plan order unless the owner says otherwise.
4. Commit each finished, checked item before starting the next, following `docs/commit.md`.
   Never push unless asked.
5. Ask, do not guess. Open questions go in the "Decisions" table.
6. When the owner asks for a plan, write it and wait for approval. Do not start the work.

Full rules: `docs/planning.md`.

## Commits

Follow `docs/commit.md`. In short:

- Imperative heading of about 50 characters at most; body lines start with `- `, wrapped at 72.
- One logical change per commit; end the body with `Plan: <number>` (`docs/planning.md`
  section 9).
- Show the message and wait for approval before committing, unless the owner has said to
  commit directly (see the Decisions table in the plan).
- No AI attribution of any kind: no `Co-Authored-By`, no "Generated with", none in PRs.
- Never change the git identity or use `--author`. Never push unless asked.
- Stage files by name. Never commit `.env` files, secrets or build output.

## Commands

| Command (repo root) | Does |
|---|---|
| `npm run install:all` | Installs server and web (each has its own `node_modules`). |
| `npm run dev` | API on 4000 + admin and client on `http://localhost:5173/admin/` and `/client/stories`. |
| `npm test` | Rules and engine tests, then API tests (the API tests need a running MongoDB). |
| `npm run build` then `npm start` | Production build and one-port server. |
| `npm --prefix server run create-admin -- --email … --password … [--role editor]` | Adds an account. |

Needs Node 20.12+ and MongoDB; settings in `server/.env` (see `docs/development.md`).

## Docs index

| Doc | Read when |
|---|---|
| [architecture.md](docs/architecture.md) | You need the big picture: parts, request flow, draft vs published, dev vs production, roles. |
| [folder-structure.md](docs/folder-structure.md) | You need to find which file does something, or add, move or rename files. |
| [data-model.md](docs/data-model.md) | You touch collections, fields, limits, defaults, story content, or publish rules. |
| [api.md](docs/api.md) | You call, add or change an endpoint. |
| [animation-engine.md](docs/animation-engine.md) | You touch camera, zoom, scroll layout, text timing, easing, image size choice, or the player. |
| [admin-editor.md](docs/admin-editor.md) | You work on admin pages, the builder, saving, preview, publishing or Settings. |
| [public-site.md](docs/public-site.md) | You work on what readers see: list, story page, cover header and footer, sharing, credits, afterword. |
| [images-and-storage.md](docs/images-and-storage.md) | You touch uploads, image sizes, S3 or GridFS, folders, clean-up, fonts storage or image scripts. |
| [development.md](docs/development.md) | You set up, run, or change scripts, ports or environment variables. |
| [deployment.md](docs/deployment.md) | You touch hosting, `render.yaml`, security headers, CORS, S3 bucket set-up or embedding. |
| [conventions.md](docs/conventions.md) | You write or review code: style, naming, server layers, shared and admin rules. |
| [testing.md](docs/testing.md) | You run, add or change tests, or need to know what is checked by hand. |
| [client-feedback-2026-11-23.md](docs/client-feedback-2026-11-23.md) | Work relates to the client's Nov 23 feedback points, or you report on them. |
| [known-issues.md](docs/known-issues.md) | You plan work, or something behaves oddly. |
| [commit.md](docs/commit.md), [planning.md](docs/planning.md) | Full commit and planning rules. |
| [plan/plan.md](docs/plan/plan.md) | Start of every session (see Planning). |

## Before and after changing code

Read the doc for the area first. In the same commit as the change, update the doc that
describes it, so the docs stay true.

| Area | Read first | Update after changing |
|---|---|---|
| `server/src/routes/`, `middleware/`, `validation/` | api.md, conventions.md | api.md |
| `server/src/models/`, story fields, limits, defaults | data-model.md | data-model.md (and api.md if responses change) |
| `server/src/services/storyService.js` (save, publish, status) | data-model.md, api.md | data-model.md, api.md |
| `server/src/services/image*`, `fileStorage.js`, `fontService.js`, `server/scripts/` | images-and-storage.md | images-and-storage.md |
| `server/src/app.js`, `web.js`, `render.yaml` | deployment.md | deployment.md |
| `server/src/config/`, `.env.example`, `package.json` scripts, `scripts/dev-web.mjs`, Vite configs | development.md | development.md |
| `shared/rules/` | data-model.md, conventions.md | data-model.md |
| `web/src/shared/engine/` | animation-engine.md | animation-engine.md |
| `web/src/shared/ui/` | animation-engine.md, public-site.md | animation-engine.md or public-site.md |
| `web/src/admin/` | admin-editor.md, conventions.md | admin-editor.md |
| `web/src/client/` | public-site.md | public-site.md |
| Tests | testing.md | testing.md |
| Files added, moved, removed or renamed | folder-structure.md | folder-structure.md |
| A known problem found or fixed | known-issues.md | known-issues.md |
| A client feedback point | client-feedback-2026-11-23.md | client-feedback-2026-11-23.md |
| A new doc | | The docs index above |

Anything a reader sees renders through `web/src/shared/ui/`, so a change there changes both the
admin preview and the public site: check both in the browser.

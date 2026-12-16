# Architecture

How the parts of the app fit together. Read this first when a task touches more than one
part, or when you need to know where something runs.

Details live in other docs: fields in [data-model.md](data-model.md), endpoints in
[api.md](api.md), animation maths in [animation-engine.md](animation-engine.md), uploads in
[images-and-storage.md](images-and-storage.md).

## What the app is

A platform for scroll-driven picture stories. Staff build a story in the admin dashboard
from large images: each image is a scene, and each scene has steps that zoom the camera to a
point of the picture and reveal text as the reader scrolls. Readers open the public website,
pick a story, and scroll through it.

The project's name in code and README is "Storyframe". The public site is branded for the
Museum of Art & Photography (MAP) and its Impart website.

## The parts

```
┌──────────────────────────────┐  admin: JWT, /api/  ┌──────────────────────────────┐
│ web/   React + Vite          │ ──────────────────▶ │ server/   Express + Mongoose │
│  src/admin/   dashboard and  │  client: no login,  │  MongoDB: data, GridFS files │
│               builder        │  /api/public/  ───▶ │  S3: images (when set up)    │
│  src/client/  stories list,  │                     └──────────────┬───────────────┘
│               viewer         │                                    │ imports
│  src/shared/ui/      player  │                     ┌──────────────▼───────────────┐
│  src/shared/engine/  maths   │ ──── imports ─────▶ │ shared/rules/   plain JS     │
└──────────────────────────────┘                     └──────────────────────────────┘
```

| Part | What it is | Who uses it |
|---|---|---|
| `server/` | Express 5 API, Mongoose 8 on MongoDB. The only part that talks to the database, S3 or the JWT secret. In production it also serves the two built front-ends. | Admin and client over HTTP. |
| `web/src/admin/` | React 19 + Vite dashboard at `/admin/`: login, dashboard, stories list, the three-step story builder, preview, settings. | Staff (roles `admin`, `editor`). |
| `web/src/client/` | React + Vite public website at `/client/`: the stories list and the story viewer. | Readers. |
| `web/src/shared/engine/` | Plain JavaScript with no framework: camera and layout maths, text timing, easing, image sizes, cover crop. | Admin and client (and the server's demo script `preview-framing.js`, for the camera). |
| `web/src/shared/ui/` | React components that render a story: `StoryPlayer`, `SceneFrame`, intro header and footer, afterword, credits, rich text. | Admin and client only. The server never imports it. |
| `shared/rules/` | Plain JavaScript with no framework: constants and limits, defaults, publish validation, rich text, footer and font rules. | Server, admin and client. |

Why shared code exists: the admin preview and the public site must draw a story exactly the
same way, and the server must check a story with the same rules the editor shows. One copy
of that code keeps the three in step. Code only the two front-ends use lives in
`web/src/shared/`; the rules the server also needs live in the root `shared/rules/`.

`server/` and `web/` each have their own `package.json` and `node_modules`; `web/` holds both
front-ends, each with its own Vite config. The root `shared/` has a `package.json` only to
mark it as ES modules and run its tests; it has no dependencies and no `node_modules`. React
code in `web/src` imports shared code through the `@ui`, `@engine` and `@rules` aliases; the
server imports `shared/rules` by relative path. The root `package.json` only holds scripts
and `concurrently`.

## Request flow

### Admin

1. The admin app calls `/api/...` on its own origin (`VITE_API_URL`, default `/api`).
2. `POST /api/auth/login` returns a JWT. The app keeps it under `sf_token`, in
   `localStorage` when "remember me" is ticked, otherwise in `sessionStorage`, and sends it
   as `Authorization: Bearer <token>`.
3. Every protected request reloads the account from the database (`requireAuth`), so a
   deleted account loses access at once. A 401 makes the app fire `auth:expired` and go
   back to the login page.
4. The builder edits the story in memory (immer) and saves the whole story with
   `PUT /api/stories/:id`: by hand, or by autosave after a few idle seconds.

### Public site

1. The client calls only the public endpoints: `GET /api/public/stories`,
   `/api/public/stories/:id`, `/api/public/settings` and `/api/public/fonts`. No login.
2. These read the `publishedStories` collection, never the working copies, and only stories
   whose status is `active`.
3. Image URLs in the response are absolute: S3 URLs, or `/uploads/...` made absolute with
   `PUBLIC_URL` or the request's host.

### Files

- `/uploads/*` is served by the server from MongoDB GridFS (fonts always, images when S3 is
  not set up).
- With S3 set up, image URLs point straight at the bucket (or `S3_PUBLIC_URL`, for example
  a CloudFront address), so they never pass through the server.

## Draft and published copies

The most important rule of the data:

- `stories` holds the working copy. Saving, autosave, duplicating and status changes write
  only here.
- `publishedStories` holds the snapshot readers see. Only **Publish** (`POST
  /api/stories/:id/publish`, admin only) writes it, after `validateForPublish` from
  `shared/rules/validate.js` passes (otherwise 422).
- So a live story keeps showing its last published version while staff edit it.
  `hasUnpublishedChanges` tells the dashboard there is newer work to publish.
- Status is `draft`, `active` or `inactive`. A story can be `active` only after it has been
  published (409 otherwise). Setting it back to `draft` deletes the snapshot and unpublishes
  it. `inactive` hides a published story from readers but keeps the snapshot.

## Development and production

### Development: `npm run dev`

`concurrently` starts two processes:

| Process | Port | What it does |
|---|---|---|
| `api` | 4000 (`API_PORT` or `PORT`) | `server/`: `node --watch --env-file-if-exists=.env src/index.js`. |
| `web` | 5173 (`WEB_PORT`) | `scripts/dev-web.mjs`: one Node HTTP server running both Vite apps in middleware mode, `/admin/...` and `/client/...`, with hot reload on the same port. It forwards `/api` and `/uploads` to the API (`API_PROXY_TARGET`) and keeps the `Host` header, so image URLs point back at port 5173 and work from other devices on the network. |

Open `http://localhost:5173/admin/` and `http://localhost:5173/client/stories`. Each app can
also run on its own Vite server: `npm run dev:admin` on 5173 (in place of `dev-web`) and
`npm run dev:client` on 5175. Setup and every variable: [development.md](development.md).

### Production: `npm run build`, then `npm start`

- `npm run build` installs the server and web packages and builds `web/dist/admin` and
  `web/dist/client`. (`server/src/web.js` still looks in `admin/dist` and `client/dist`
  until CR3.3 points it at the new folders.)
- `npm start` runs only the server. `server/src/web.js` serves the two builds:
  `/admin/...` and `/client/...`, with `index.html` for every other page under each path
  (single-page apps), and `/` redirects to `/client/stories`. Hashed files under `assets/`
  are cached for a year; `index.html` is never cached.
- So the whole platform runs at one address. It is deployed on Render (`render.yaml`) with
  MongoDB Atlas. Details: [deployment.md](deployment.md).

## Server start-up and request pipeline

`server/src/index.js`, in order:

1. `assertEnv()`: stops if `JWT_SECRET` is missing or shorter than 32 characters.
2. `connectDb()`: connects to `MONGODB_URI` and runs `syncIndexes` on every model.
3. `ensureBootstrapAdmin()`: creates the first admin from `ADMIN_EMAIL` and
   `ADMIN_PASSWORD` if that account does not exist yet. It never changes an existing one.
4. Listens, logs which image store is in use (S3 or GridFS), and schedules the cleanup of
   old pending uploads (60 s after start, then every 6 h).
5. Closes cleanly on `SIGINT` and `SIGTERM`.

`server/src/app.js` sets up each request:

- `trust proxy` is 1: the client IP and protocol come from one proxy in front (used by
  the login rate limit and for absolute URLs).
- `helmet` with a custom Content Security Policy (images, media, fonts and connections
  allowed from `https:`, `data:` and `blob:`), `compression`, and `morgan` request logs
  outside production.
- `/api/health` returns 200 when the database is up, 503 when not.
- `/uploads/*` serves GridFS files.
- `/api/public/*` allows any origin (CORS).
- The other `/api/*` routes allow only `CORS_ORIGINS` (requests with no `Origin` header
  pass) and take JSON bodies up to 2 MB.
- Then the static front-ends (`mountWebApps`), a JSON 404, and the error handler, which
  returns `{ error: { message, details } }` and hides 500 details in production.

Code layout inside `server/src`: `config/` (env, db), `models/`, `middleware/` (auth,
upload, validate, error), `routes/` (thin), `services/` (the logic), `validation/` (zod),
`utils/`. Every folder and file: [folder-structure.md](folder-structure.md).

## Accounts and roles

| Role | Can |
|---|---|
| `admin` | Everything. |
| `editor` | Create, edit, duplicate and preview stories, change status, upload and delete images. Cannot publish, delete stories, change the footer settings or upload and delete fonts. |

- There is no API or screen to add, remove or change other accounts. Accounts come from the
  bootstrap admin in `.env` or from `npm run create-admin` in `server/`.
- Each user can change their own name and password in Settings.
- Login is rate limited to 20 tries per 15 minutes. A wrong email takes about as long as a
  wrong password (a dummy bcrypt hash is checked), so emails are hard to guess by timing.
- Tokens last `JWT_EXPIRES_IN` (12 h), or `JWT_REMEMBER_EXPIRES_IN` (30 d) with
  "remember me".

## Storage at a glance

| What | Where |
|---|---|
| Accounts, stories, published snapshots, image records, settings, font records | MongoDB collections. |
| Image files | Amazon S3 when `AWS_S3_BUCKET`, `AWS_REGION` and the keys are set (and `IMAGE_STORAGE` is not `gridfs`); otherwise the GridFS bucket `images`. |
| Font files | Always the GridFS bucket `fonts`. |

Every upload becomes WebP in several sizes, and the original is kept. Images are filed into
a folder per story when the story is saved. Details: [images-and-storage.md](images-and-storage.md).

## The story player

`web/src/shared/ui/StoryPlayer.jsx` is the one renderer for both the admin preview and the
public story page. It lays the whole story out on one scroll track (intro, scenes,
transitions, afterword), drives it with GSAP ScrollTrigger and Lenis smooth scrolling, and
loads full images only near the current scene. The camera and text maths live in
`web/src/shared/engine`.
Details: [animation-engine.md](animation-engine.md).

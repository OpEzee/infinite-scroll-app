# Development

How to set up, run and check the app on your own machine. Read this when setting up,
running, or changing scripts, ports, environment variables or the dev server. Hosting is in
[deployment.md](deployment.md); tests in [testing.md](testing.md).

## Needs

- Node.js 20.12 or newer (`engines` in the root and server `package.json`). The server
  uses `node --env-file-if-exists` and `node --watch`.
- MongoDB: a local server (`mongodb://127.0.0.1:27017`) or an Atlas connection string.
- S3 is optional. Without it, images go to MongoDB GridFS
  ([images-and-storage.md](images-and-storage.md)).

## First-time setup

1. `npm install` in the root (installs `concurrently`), then `npm run install:all`
   (`server/` and `web/` each have their own `node_modules`; `web/` holds both front-ends).
   The root `shared/` has no dependencies.
2. Copy `server/.env.example` to `server/.env` and fill it in (table below). At least
   `JWT_SECRET` (32+ characters) and `MONGODB_URI`.
3. Create the first admin. Either set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` (the
   server creates the account at start-up if that email has none; an existing account is
   left alone), or run:

   ```powershell
   npm --prefix server run create-admin -- --email you@example.com --password "min-8-chars" --name "Name" --role admin
   ```

   `--role editor` makes an editor. There is no other way to add or remove accounts yet.
4. `web/src/admin/.env` and `web/src/client/.env` are optional (see below).

Never commit any `.env` file.

## Running

| Command (root) | What runs | Open |
|---|---|---|
| `npm run dev` | API on 4000 (watch mode) + one web server on 5173 with both apps | `http://localhost:5173/admin/` and `http://localhost:5173/client/stories` |
| `npm run dev:server` | API only | `http://localhost:4000/api/health` |
| `npm run dev:web` | Web server only (`scripts/dev-web.mjs`) | 5173 |
| `npm run dev:admin` | Admin's own Vite on 5173 (`web/vite.admin.config.js`); forwards `/client` to 5175 | `/admin/` |
| `npm run dev:client` | Client's own Vite on 5175 (`web/vite.client.config.js`) | `http://localhost:5175/client/stories` |

`npm run dev` is the normal way. `scripts/dev-web.mjs` loads Vite once from `web/` and runs
both apps (from `web/vite.admin.config.js` and `web/vite.client.config.js`) in middleware
mode on one port (`WEB_PORT`, default 5173) and forwards `/api` and `/uploads` to the API
(`API_PROXY_TARGET`, default `http://localhost:4000`) keeping the Host header, so GridFS
image links point back at 5173. It listens on all network addresses and prints the LAN
links, so a phone on the same network can open the site.

With `npm run dev:admin`, the admin's Vite forwards `/client` to `CLIENT_PROXY_TARGET`
(default `http://localhost:5175`, where `npm run dev:client` runs), and `/api` and `/uploads`
to `API_PROXY_TARGET`. The client's own Vite uses `API_PROXY_TARGET` the same way.

Other ports: admin `vite preview` 4173, client `vite preview` 4175. Vite ports are strict:
if one is taken, the command fails instead of moving.

The API's port is `API_PORT`, else `PORT`, else 4000. `API_PORT` wins so a stray `PORT` in
the shell does not move the API.

`.claude/launch.json` has preview entries: `web`, `web-all`, `api`, `admin`, `client`, and
`api-fake`, which points to `server/test/fake-server.js` (that file does not exist).

## Production build on your machine

```powershell
npm run build
```

Installs `server/` and `web/` with `npm ci` and builds `web/dist/admin` and
`web/dist/client`. Then `npm start` serves both apps and the API from one port
(`server/src/web.js`): `/admin/`, `/client/`, and `/` redirects to `/client/stories`.
`web.js` mounts each app whenever its `dist/index.html` exists, whatever `NODE_ENV` is
(`ADMIN_DIST` and `CLIENT_DIST` can point elsewhere). `web.js` still looks in `admin/dist`
and `client/dist` until CR3.3 points it at `web/dist`; until then `npm start` does not find
the new build. Delete the `dist` folders, or ignore them, when you go back to `npm run dev`:
the API on 4000 would otherwise also serve the old build.

## Server environment variables (`server/.env`)

| Variable | Default | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `production` turns off request logging (morgan) and hides the details of unexpected errors from responses. |
| `API_PORT` / `PORT` | 4000 | |
| `JWT_SECRET` | none | Required, at least 32 characters. The server will not start without it. |
| `JWT_EXPIRES_IN` | `12h` | Normal sign-in. |
| `JWT_REMEMBER_EXPIRES_IN` | `30d` | "Remember me". |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated origins allowed to call the admin API from another origin. |
| `MAX_UPLOAD_MB` | 15 | Per image. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | none | First admin, created at start-up if missing. |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/infinite_scroll_app` | Must start with `mongodb://` or `mongodb+srv://`. |
| `PUBLIC_URL` | none | Base for GridFS image links in public responses, when the API sits behind a proxy or on another domain. |
| `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | none | All four turn on S3. |
| `S3_ROOT_FOLDER` | `infinite-scroll-app` | Top folder in the bucket (and in GridFS keys). |
| `S3_PUBLIC_URL` | none | CDN address for image links. |
| `IMAGE_STORAGE` | none | `gridfs` forces GridFS even with S3 keys set. |
| `FILE_CACHE_MB` | 48 | GridFS read cache. Not in `.env.example`. |
| `FILE_READS_PARALLEL` | 4 | GridFS reads at once. Not in `.env.example`. |
| `ADMIN_DIST`, `CLIENT_DIST` | `admin/dist`, `client/dist` | Built apps to serve. Not in `.env.example`. |

Front-end variables (both optional, in `web/src/admin/.env` or `web/src/client/.env`):

| Variable | Default | Notes |
|---|---|---|
| `VITE_API_URL` | `/api` on the same site | Set only when the built app is hosted apart from the API. |
| `VITE_SHARE_URL` | admin: `https://map-india.org/`; client: `<site>/client/stories/<id>` | Share link template, `{id}` becomes the story id. |

## Start-up

`server/src/index.js`: checks the environment, connects to MongoDB (8 s timeout) and
syncs the indexes of every model, creates the `.env` admin if needed, starts listening,
prints whether images go to S3 or GridFS, and schedules the pending-upload clean-up. It
never prints the MongoDB URI. Ctrl+C closes the server and the database connection.

## Checking your work

- `npm test` in the root runs the rules tests (`shared/`), the engine tests (`web/`), then
  the server tests. The server tests
  need a local MongoDB, or one at `MONGODB_TEST_URI` ([testing.md](testing.md)).
- There is no linter or formatter set up. Match the style of the file you edit
  ([conventions.md](conventions.md)).
- For anything readers or editors see, open it in the browser: the admin builder and
  preview, and the story on the public site.
- Sign-in is rate-limited: 20 tries per 15 minutes per address.

## Useful scripts (`server/`)

| Command | What it does |
|---|---|
| `npm run create-admin -- …` | Adds an admin or editor (above). |
| `npm run images:check`, `images:to-s3`, `images:sizes` | S3 check, move images to S3, add missing sizes ([images-and-storage.md](images-and-storage.md#scripts-server)). |
| `node --env-file=.env scripts/demo/seed-demo.js http://localhost:4000` | With the API running: signs in as `ADMIN_EMAIL`, uploads and publishes the 8 demo stories in `scripts/demo/stories.js` through the real API. Skips titles that exist; `--replace` rebuilds them. |
| `node scripts/demo/preview-framing.js <outDir>` | Contact sheets of what each demo step shows on a 1920×1080 screen, to check focal points. |

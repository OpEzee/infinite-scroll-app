# API

Every HTTP endpoint of `server/`, who may call it, what it takes and what it returns. Read
this before adding or changing a route, or calling the API from a front-end. Field shapes:
[data-model.md](data-model.md).

## Conventions

- Base path `/api`. JSON bodies, at most 2 MB (uploads use multipart).
- Login: `Authorization: Bearer <JWT>` from `POST /api/auth/login`. Every protected request
  reloads the account; a deleted account gets 401 at once.
- Roles: **A+E** means admin or editor; **A** means admin only. **Public** needs no login.
- Inputs are checked with zod (`server/src/validation/schemas.js`) through `validate()`; the
  parsed values are in `req.valid.body`, `req.valid.query` or `req.valid.params`.
- Ids in paths must match `^[A-Za-z0-9_-]{1,64}$` (400 otherwise).
- Responses wrap the object: `{ story }`, `{ admin }`, `{ footer }`, `{ font }`, `{ fonts }`,
  `{ images }`. Dates are ISO strings and `_id` is `id`.
- Routes are thin: the logic is in `server/src/services/`. Route handlers may `throw`; Express
  5 passes the error to the error handler.

### Errors

Every error is `{ "error": { "message": "…", "details": [ { "path": "…", "message": "…" } ] } }`
(`details` only when there are any). Errors a page acts on also have a `code` and `data`; the
only one so far is `story_changed` (below). Built with `ApiError` (`server/src/utils/errors.js`).

| Status | When |
|---|---|
| 400 | Validation failed (`details` lists each field), bad upload, malformed JSON, wrong current password. |
| 401 | No token, invalid or expired token, account gone, wrong email or password. |
| 403 | Signed in but the role may not do this. |
| 404 | Unknown id or route. |
| 409 | Conflict: the story was saved by someone else meanwhile (`code: "story_changed"`), active without publishing, image still in use, email taken, font name is built in. |
| 413 | JSON body over 2 MB. |
| 422 | Story not ready to publish (`details` from `validateForPublish`), or footer buttons missing links. |
| 429 | Too many login attempts. |
| 500 | Anything else. In production the message is hidden unless it is an `ApiError`. |

The admin app (`web/src/admin/lib/api.js`) shows `error.message`, maps `details` onto form fields,
and on any 401 (except from login) clears the token and fires `auth:expired`.

## Health and files

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/health` | Public | `{ ok, db, time }`; 200 when MongoDB is connected, 503 when not. |
| GET | `/uploads/*path` | Public, any origin | A file from GridFS (fonts, and images when S3 is off). Cached for a year (`immutable`) with an ETag; 304 when unchanged; 404 when missing or the path has `.` or `..` parts. |

## Auth: `/api/auth`

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| POST | `/login` | Public, 20 tries per 15 min per IP | `{ email, password, remember? }` | `{ token, admin }`. Token lasts 12 h, or 30 d with `remember`. Wrong details give 401 "Incorrect email or password." |
| GET | `/me` | Signed in | | `{ admin }` |
| PATCH | `/me` | Signed in | `{ name }` (1 to 80) | `{ admin }` |
| POST | `/change-password` | Signed in | `{ currentPassword, newPassword }` (new at least 8) | `{ message }`. Wrong current password: 400 with a `currentPassword` detail. |

`admin` is the account without `passwordHash`: `{ id, name, email, role, createdAt,
updatedAt, lastLoginAt }`. There are no endpoints to list, add or remove accounts.

## Stories: `/api/stories` (A+E unless marked)

| Method | Path | Who | Input | Returns |
|---|---|---|---|---|
| GET | `/` | A+E | Query `page` (1), `limit` (12, at most 50), `search`, `status` (`all`, `draft`, `active`, `inactive`), `sort` (`newest`, `oldest`, `updated`, `title`) | `{ items, pagination: { page, limit, total, totalPages }, counts: { all, active, inactive, draft } }` |
| POST | `/` | A+E | Story fields; `title` required. `status: active` gives 409. | 201 `{ story }` with `imageChanges` |
| GET | `/:id` | A+E | | `{ story }` with `imageSizes` |
| PUT | `/:id` | A+E | Any story fields (partial) except `status`, which is ignored; `title` cannot be empty. Optional `contentVersion`. | `{ story }` with `imageSizes` and `imageChanges`. 409 `story_changed`. |
| DELETE | `/:id` | **A** | | 204. Deletes the working copy and the snapshot, then unused images. |
| PATCH | `/:id/status` | A+E | `{ status }` | `{ story }`. `active` before publishing gives 409; `draft` unpublishes. |
| POST | `/:id/publish` | **A** | Optional `{ contentVersion }`; the body may be left out | `{ story }`. 409 `story_changed`; 422 with `details` when `validateForPublish` finds problems. |
| POST | `/:id/duplicate` | A+E | | 201 `{ story }`: a draft named "<title> (Copy)". |

- List items are summaries (no scenes): `title`, `description`, `category`, `coverImage`,
  `thumbnail`, `status`, `sceneCount`, `imageCount`, `isPublished`, `publishedAt`,
  `hasUnpublishedChanges`, `createdAt`, `updatedAt`. The server loads every summary and
  filters, sorts and pages in memory. `search` matches title, description and category.
  This is fine up to a few thousand stories; beyond that, filter in MongoDB or add a search
  index.
- Story fields and limits: `title` 160, `description` 2000, `author` 120, `aboutAuthor`
  5000, `bibliography` 20000, `category` 60, `coverImage`, `status`, `intro`, `scenes` (at
  most 60). Nested limits: [data-model.md](data-model.md).
- `imageChanges` is `{ [oldImageId]: { imageId, url, thumbUrl } }` after the server filed
  the story's images into its folder. The editor applies it with `relinkImages`
  ([images-and-storage.md](images-and-storage.md)).
- `imageSizes` is `{ [imageId]: [{ w, h, url }] }`, smallest first.
- Every `{ story }` has `contentVersion` ([data-model.md](data-model.md)), 0 for older stories.

### A story that changed meanwhile

A page sends the `contentVersion` it started from with PUT and publish. When the story has been
saved since, the answer is 409 and nothing has changed on the server:

```json
{ "error": {
  "message": "Ed saved a newer version of this story. Your changes were not saved.",
  "code": "story_changed",
  "data": {
    "contentVersion": 4,
    "savedAt": "2026-12-22T05:12:30.120Z",
    "savedByName": "Ed",
    "savedByYou": false
  }
} }
```

- `contentVersion` is the number the story has now. `savedAt` and `savedByName` are those of
  the last **content** save, not of a later publish or status change. `savedByName` is `null`
  when that account no longer exists ("Someone" in the message).
- `savedByYou`: the last save came from the same account, so from another tab or device. The
  message then starts "You saved a newer version of this story in another tab or device."
- For publish the message ends "It was not published." There are no `details`.
- A page may take over the number only together with the content it belongs to: from GET, POST
  (create, duplicate) and its own PUT. **Not** from the answer to a status change or publish,
  nor from the 409: those can hold the number of a version the page has never shown, and its
  next save would then overwrite that version.
- The answer to a PUT is always that save's own content and number, also when someone saved
  again while its images were being filed.
- Without `contentVersion` both calls work as before (until CR5.3).

## Dashboard

| Method | Path | Who | Returns |
|---|---|---|---|
| GET | `/api/dashboard/stats` | A+E | `{ totals: { total, active, inactive, draft, live, images }, recentStories }`. `live` counts active snapshots; `recentStories` are the 6 most recently updated summaries. |

## Uploads: `/api/uploads` (A+E)

| Method | Path | Input | Returns |
|---|---|---|---|
| POST | `/images` | multipart: field `images` (1 to 20 files, JPEG, PNG or WebP, each at most `MAX_UPLOAD_MB`, default 15 MB, and under 120 megapixels). Optional text fields, sent before the files: `storyId` (file into that story's folder) and `scope=footer` (the footer logo). | 201 `{ images: [image] }`, the full image records (see data model). |
| DELETE | `/:id` | | 204. 409 if any story, snapshot or the footer still uses the image. |

Files are read into memory, decoded with sharp (a file that does not decode is rejected) and
stored as WebP sizes plus the original. Details: [images-and-storage.md](images-and-storage.md).

## Settings: `/api/settings`

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| GET | `/footer` | A+E | | `{ footer }` (defaults until saved) |
| PUT | `/footer` | **A** | `{ brandName, showBrandName, showLogo, logo, buttons }` | `{ footer }`. 422 when an enabled link button has no URL. A logo uploaded elsewhere is moved to `settings/footer-logo`; a replaced logo is deleted if unused. |
| DELETE | `/footer` | **A** | | `{ footer }`: reset to the defaults. |

## Fonts: `/api/fonts`

| Method | Path | Who | Input | Returns |
|---|---|---|---|---|
| GET | `/` | A+E | | `{ fonts }`, A to Z, each with `usedBy` (number of stories whose text uses it). |
| POST | `/` | **A** | multipart: `family` (name; letters, digits, spaces, `-`, `_`, at most 60), `files` (1 to 20, WOFF2, WOFF, TTF or OTF, each at most 10 MB), `variants` (JSON `[{ weight, style }]` in file order; weight 100 to 900 in hundreds, style `normal` or `italic`) | 201 `{ font }`. Adds to the family if it exists; a weight and style it already has is replaced. File content is checked by its first bytes. A built-in font name gives 409. |
| DELETE | `/:id/files/:key` | **A** | `key` like `700-italic` | `{ font }`, or `{ font: null }` when that was the last file and the font was deleted. |
| DELETE | `/:id` | **A** | | 204. Stories using it fall back to the default font. |

A font in responses: `{ id, family, files: [{ key, weight, style, format, url, size,
originalName }], createdAt, updatedAt, createdBy }` (no storage `path`).

## Public: `/api/public` (no login, any origin, `Cache-Control: no-cache`)

Reads only `publishedStories` with status `active`. URLs starting `/uploads/` are made
absolute with `PUBLIC_URL`, or the protocol and host the request came in on.

| Method | Path | Input | Returns |
|---|---|---|---|
| GET | `/stories` | Query `search` (title and description), `category` | `{ items, categories }`. Items: `id`, `title`, `description`, `category`, `coverImage`, `sceneCount`, `publishedAt`, newest published first. `categories` is every category in use, sorted. |
| GET | `/stories/:id` | | `{ story }`: the snapshot without `imageIds` and `titleLower`, plus `imageSizes`. 404 if missing or not active. |
| GET | `/settings` | | `{ footer }` |
| GET | `/fonts` | | `{ fonts }` (no `usedBy`) |

The public site (`web/src/client/api.js`) calls these with a 15 s timeout. The admin login page
also reads `/public/settings` for the logo.

## Adding an endpoint

1. Add a zod schema in `server/src/validation/schemas.js`.
2. Add the logic to a service in `server/src/services/`.
3. Add the route in the right file in `server/src/routes/` with `requireAuth`,
   `requireRole(...)` and `validate(...)`. A new router is mounted in `server/src/app.js`.
4. Add the call to `web/src/admin/lib/api.js` or `web/src/client/api.js`.
5. Add a test in `server/test/api.test.js` and update this file.

# Testing

What the automated tests cover, how to run them, and what still has to be checked by hand.
Read this before adding or changing tests, or when checking a change is safe.

## Running

```powershell
npm test
```

Runs, from the root: the rules tests in `shared/`, then the engine tests in `web/`, then the
`server` tests (Node's built-in `node:test`, no extra test packages). Each part can also run
alone: `npm --prefix shared test`, `npm --prefix web test`, `npm --prefix server test`.

- **The server tests need a running MongoDB** at `127.0.0.1:27017`, or
  `MONGODB_TEST_URI` (without a database name). If none is running, the server suite fails
  at start-up with `ECONNREFUSED`; this is not a code failure.
- They create a database `story_platform_test_<pid>` and drop it at the end. They do not
  touch the normal `infinite_scroll_app` database.
- They force GridFS (`IMAGE_STORAGE=gridfs`) and use the folder `test-app`, so no S3
  bucket is ever touched. They set their own `JWT_SECRET`; `server/.env` is not read.

## Engine and rules tests (39 tests)

`web/test/engine.test.js` (19 tests), the animation engine with no browser: camera
position, zoom and clamping, scene opening, zoom speed, wheel response, copied and edge focal
points, scene layout, text timing, motion blur and image size choice. The test names are
listed in [animation-engine.md](animation-engine.md#tests).

`shared/test/rules.test.js` (13 tests), the rules in `shared/rules/`: stage unit, publish
validation (including the required cover), per-background intro text, overlay, footer and
crop, image credits, italics and links, uploaded fonts (name guessing, format sniffing), and
the Cite text.

`web/test/coverCrop.test.js` (5 tests) covers the thumbnail crop: no crop = the centred
4:3 box; a saved box is snapped to 4:3 and kept inside the image; move, corner resize and zoom
keep the shape; card placement and other card shapes centring on the box; full file for small
boxes and rounding on save.

`web/test/missingPictures.test.js` (2 tests) covers the pictures missing from a copy (CR5):
named by where they are used; one the server did not file counts only if its file does not load.

## Server tests (`server/test/api.test.js`, 20 tests)

Runs the real app (`createApp()`) on a random port and calls it over HTTP, with one admin
(Ada) and one editor (Ed).

| Test | Checks |
|---|---|
| health check | `GET /api/health` is 200. |
| login validates input and credentials | 400 bad input, 401 wrong password, 200 with token, email case ignored, no password hash returned. |
| protected routes require a valid token | 401 without or with a bad token; `/api/auth/me`. |
| image upload: resized, re-encoded, stored with thumbnail | 5000×2500 PNG → 3840 full, sizes 960/1920/5120, original kept in `-originals`, 6 files, served as WebP; unknown file 404. |
| image upload rejects spoofed and disallowed files | Text named `.png` and a GIF → 400. |
| story create, list, search and status rules | Active without publishing → 409; empty title → 400; author defaults to the creator; default about-the-author and bibliography; image filed into the story folder and the old file removed; stale links fixed on save; upload with `storyId` goes straight to the folder; list search, summaries only, counts. |
| publish validates, snapshots, and the public site only sees published+active | 422 with details for an empty story; editors cannot publish (403); bibliography limit; publishing without a cover is 422 with only `coverImage` listed; the cover's thumbnail crop is kept, checked (400 when out of range) and reaches the admin list and the public list; the public story has the published fields and no `imageIds`; edits do not reach readers until re-published; inactive stories are hidden (404). |
| dashboard stats | Totals and recent stories. |
| image refcounting across duplicate and delete | Image in use → 409; duplicate gets its own copies (12 files); editors cannot delete (403); deleting removes only unused files, down to 0. |
| contentVersion goes up with content saves only | 0 on create and duplicate, +1 per save with or without the number, unchanged by publish and status; in every answer. |
| a stale save is refused | 409 `story_changed` with the last content saver's name and time (not the later publisher's), `savedByYou` for the same account; story, snapshot and image files unchanged. |
| two saves from the same version | Exactly one 200 and one 409, also when the other lands between check and write; without the number both are kept. |
| a save cannot change the status | `status: 'draft'` in a PUT leaves a published story live; a PUT with only a status changes nothing. |
| publish and status changes in between | A waiting save still goes through; `hasUnpublishedChanges` is right for a publish during a save, an unpublish during a save, a save during a publish and a save during a status change. |
| a stale publish is refused | 409, story and live copy unchanged, also when the save lands after the check. |
| a story from before contentVersion | Missing counts as 0 for save and publish; the 409 falls back to `updatedBy` / `updatedAt`. |
| filing images during a newer save | The newer content stays and gets the filed links; the older answer keeps its own number; no unused files or copies are left. |
| unknown routes and bad ids | 404 unknown route, 400 bad id, 404 unknown story. |
| intro footer settings | Default buttons; editors cannot save (403); bad link 422; unknown type 400; public read makes the logo link absolute; reset restores the brand name. |
| uploaded fonts | Admins only; content checked, not just the name; built-in names refused (409); same weight twice refused; replace a weight; usage count; public links absolute; delete one file and the family; files removed. |

The tests run in order and share state (the token, the story, the image), so run the whole
file. The tests with two people make and delete their own stories. `justBefore` there runs
something right before the next call of a model method, to test what lands between a check and
a write.

## Not covered by tests

Check these by hand after a change in their area:

- Everything in the browser: the builder (dragging, focal points, timeline, intro and
  thumbnail crops), autosave,
  the preview, and the public site. Use `npm run dev` and a real story.
- How motion feels (smoothness, speed), on a laptop trackpad, a mouse wheel and a phone.
- S3 storage (tests use GridFS), also filing images there while someone else saves. Use `npm --prefix server run images:check` against a test
  bucket.
- The image scripts (`images:to-s3`, `images:sizes`): run with `--dry-run` first.
- The production build: `npm run build`, then `npm start`, then open `/admin/` and
  `/client/stories`.

## Adding tests

- Engine maths: add a `test(...)` in `web/test/engine.test.js`, or a new
  `web/test/<area>.test.js`; rules (limits, defaults, publish checks, footer, fonts, rich
  text) in `shared/test/rules.test.js`, or a new `shared/test/<area>.test.js`. Every
  `*.test.js` in those two folders runs.
- API behaviour: add a `test(...)` to `server/test/api.test.js`, using the `api()` and
  `upload()` helpers there. Keep the order in mind: later tests rely on earlier ones.
- There are no front-end component tests and no browser tests set up.

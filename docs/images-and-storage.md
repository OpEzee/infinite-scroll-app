# Images and storage

How uploaded images and fonts are checked, resized, stored, filed into folders, linked from
stories and cleaned up. Read this before touching uploads, `imageService.js`,
`imageStore.js`, `fileStorage.js`, `relinkImages`, or the image scripts. Image record
fields are in [data-model.md](data-model.md#images); how the player picks a size is in
[animation-engine.md](animation-engine.md).

## Where files live

| What | Where | Served from |
|---|---|---|
| Images, S3 configured | S3 bucket, keys under `S3_ROOT_FOLDER` (default `infinite-scroll-app`) | The bucket's public URL, or `S3_PUBLIC_URL` (e.g. CloudFront) |
| Images, no S3 | MongoDB GridFS bucket `images` (`images.files` / `images.chunks`), same keys | This server, `GET /uploads/<key>` |
| Fonts (always) | GridFS bucket `fonts`, paths `fonts/<fontId>/<key>-<random>.<ext>` | This server, `GET /uploads/fonts/…` |

`imageStore.js` picks the store:

- S3 is used when `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID` and
  `AWS_SECRET_ACCESS_KEY` are all set. `IMAGE_STORAGE=gridfs` forces GridFS anyway.
- `currentStore()` is where new files go. `storeOf(image)` is where an existing record's
  files are (`image.storage`; records from before S3 have none and mean GridFS).
- Both stores have the same calls: `put`, `copy`, `read`, `exists`, `remove`, `url`.
- S3 objects are written with `Cache-Control: public, max-age=31536000, immutable`; keys
  never repeat, so files are never overwritten.

GridFS details (`fileStorage.js`):

- `putFile` deletes any older file with the same path first.
- Reads go through a small in-memory cache (`FILE_CACHE_MB`, default 48 MB; files over a
  quarter of that are not cached) and at most `FILE_READS_PARALLEL` (default 4) reads at
  once. Two requests for the same file share one read.
- `GET /uploads/*path` (CORS open to any origin) sends the file with a one-year immutable
  cache header and an ETag, answers 304 when it matches, and refuses `.` or `..` in paths.
- GridFS links are stored relative (`/uploads/…`). The public endpoints turn them into
  absolute links with `absolutizeUrls`, using `PUBLIC_URL` or the address the request came
  to, so another domain can use them.

## Folder layout

`<root>` is `S3_ROOT_FOLDER` (default `infinite-scroll-app`), used in GridFS too.

```
<root>/pending-uploads/                  uploaded before the story was saved
<root>/stories/<title-slug>-<id6>/       one folder per story
<root>/settings/footer-logo/             the footer logo
<root>-originals/…                       the untouched upload, same sub-folders
```

- File names: `<name-slug>-<imageId>-full.webp`, `-thumb.webp`, `-w960.webp`, `-w1920.webp`,
  `-w5120.webp`, and `-original.<jpg|png|webp>` in the originals folder.
- A story's folder name (`storyFolderName`: title slug, at most 50 characters, plus the
  first 6 characters of the id) is saved in `story.folder` on first use and kept when the
  story is renamed.

## Upload (`POST /api/uploads/images`, `processAndStoreImage`)

1. multer keeps the files (field `images`) in memory: at most `MAX_UPLOAD_MB` (default 15)
   each and 20 per request, processed one after another. The admin checks type and size
   first, but the server decides.
2. sharp decodes it. Not an image → 400. Only JPEG, PNG and WebP. Over 120 megapixels → 400.
3. Where it goes: `scope=footer` → settings folder (owner `settings`); `storyId` of an
   existing story → that story's folder (owner = story id); otherwise `pending-uploads`
   (owner `null`).
4. EXIF rotation is applied, then WebP files are made:

   | File | Long side at most | Quality | Made when |
   |---|---|---|---|
   | full (`url`) | 3840 | 84 | always |
   | thumb (`thumbUrl`) | 640 | 72 | always |
   | w960 | 960 | 80 | the upload's long side is over 1056 |
   | w1920 | 1920 | 82 | over 2112 |
   | w5120 | 5120 | 84 | over 4224 |

   Images are never enlarged. The footer logo gets only full and thumb. Extra sizes are made
   one at a time to keep memory down.
5. The original bytes are stored as they came.
6. An `images` record is created and returned (with `id`, `url`, `thumbUrl`, `width`,
   `height`, `variants`).

`imageSizesFor(ids)` builds a story's `imageSizes` map (`{ imageId: [{ w, h, url }…] }`,
smallest first, the full file included) for the player. Images without extra sizes are left
out and the player uses `imageUrl`.

## Filing images into the story folder (`fileStoryImages`)

Runs after every create, content save and duplicate (`fileImages` in `storyService.js`), for
every image in the working copy and the published snapshot:

- Already in this story's folder and in the current store → nothing to do.
- Not filed yet and no other story uses it (a pending upload, or an old GridFS image) →
  **moved**: files copied to the story folder, the record updated (same id), old files
  deleted.
- Belongs to another story (e.g. after Duplicate) → **copied**: a new record with a new id
  and its own files, so each story owns its images.
- Record or full/thumb file missing → listed as missing and skipped. Missing extra sizes
  or originals are just left out.

Both the working copy and the snapshot are then rewritten with `relinkImages`, and their
`imageIds` updated. The working copy is written only if its `contentVersion` is still the one
that was read. If someone saved meanwhile (copying can take seconds with S3), filing starts
again from the newer content, reuses the files it already copied and removes those the newer
content does not use. Old files of moved images are deleted only after the links are written.
Filing, clean-up, publish, status changes and delete of one story never overlap (`inOrder`).
If filing fails, the save still succeeds and filing runs again next
save.

The save response includes `imageChanges` (`{ oldId: { imageId, url, thumbUrl } }`). The
admin applies it to its own copy with `relinkImages` (`shared/rules/defaults.js`), without
marking the story dirty, so the next save does not send old ids back. `relinkImages` updates
the cover, thumbnail, intro image and each scene's `imageId`, `imageUrl` and `thumbUrl`.

`fileFooterLogo` does the same for the footer logo when the footer is saved: it is moved to
`settings/footer-logo`.

## Clean-up

| When | What happens |
|---|---|
| Story saved and an image no longer used | `cleanupImages(removed)` runs in the background, after the save is accepted and its images are filed. |
| Story deleted | `cleanupImages` for every image of the working copy and snapshot. |
| Footer logo replaced | The old logo is cleaned up. |
| `DELETE /api/uploads/:id` (the builder removes an image) | Refused with 409 if any story, snapshot or the footer uses it. |
| Every 6 hours (first run 1 minute after start) | `cleanupPendingUploads`: uploads in `pending-uploads` with no owner, older than 24 hours. |

`cleanupImages` only deletes an image when `isImageReferenced` finds no use in `stories`,
`publishedStories` (`imageIds`) or the footer logo. It deletes every file (full, thumb,
sizes, original) and then the record. Failures are logged, not thrown.

## Fonts

- `POST /api/fonts` (admins): multer in memory, at most 10 MB a file and 20 files.
  WOFF2, WOFF, TTF and OTF only.
- Files go to GridFS `fonts/<fontId>/…` whatever the image store. Replacing a weight
  deletes the old file. Deleting a family deletes all its files.
- The format is checked by file name in multer and by the file's first bytes
  (`sniffFontFormat` in `shared/rules/fonts.js`).
- Both sites get the list (`GET /api/public/fonts` on the public site) and add
  `@font-face` rules with `initCustomFonts` (`web/src/shared/ui/customFonts.js`).

## Scripts (`server/`)

| Command | What it does |
|---|---|
| `npm run images:check` | Writes, reads and deletes a small file in the bucket, and checks its public link (HTTP 200 needed). |
| `npm run images:to-s3 -- --dry-run` | Lists what would move to S3; changes nothing. |
| `npm run images:to-s3` | Files every story's images into S3 (`fileStoryImages` with `keepOld`, so GridFS copies stay), moves the footer logo, then checks every S3 link opens. Safe to run again. |
| `npm run images:to-s3 -- --cleanup-gridfs` | Deletes GridFS image files no record points at (fonts untouched). Add `--dry-run` to count only. |
| `npm run images:sizes -- --dry-run` / `npm run images:sizes` | Adds w960 and w1920 to old images that have no extra sizes, made from the full file (no w5120, the original was not kept then). Safe to run again. |

All of them need `server/.env`. The S3 ones stop with a message when S3 is not configured.

## Rules when changing this

- Never write to a store directly from a route; go through `imageService.js`.
- Any new place in a story that uses an image must be added to `collectImageIds` and
  `relinkImages` (`shared/rules/defaults.js`); anywhere outside stories must be added to
  `isImageReferenced`. Otherwise clean-up will delete the image.
- New size widths: update `VARIANT_SIZES`, `VARIANT_QUALITY`, and the size choice in
  `web/src/shared/engine/imageSizes.js`; old images need a script like `image-sizes.js`.

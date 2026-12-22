# Data model

Every MongoDB collection and field, the shape of a story, and the rules between the draft and
the published copy. Read this before changing a model, a zod schema, a factory in
`shared/rules/defaults.js`, or anything that reads story fields.

Sources of truth, which must stay in step:

| What | File |
|---|---|
| Mongoose models (collections, top-level fields) | `server/src/models/index.js` |
| What the API accepts (limits, enums) | `server/src/validation/schemas.js` |
| Default values of new objects | `shared/rules/defaults.js`, `shared/rules/constants.js` |
| What must be true to publish | `shared/rules/validate.js` |
| Derived fields and status rules | `server/src/services/storyService.js` |

## General rules

- Ids are 20-character strings of letters and digits from `newId()`
  (`server/src/utils/serialize.js`), not ObjectIds. They are in URLs, so they must stay
  strings.
- Ids inside a story (scenes, steps, text boxes) come from `uid(prefix)` in the browser:
  `scene_…`, `step_…`, `txt_…` (prefix plus 12 characters).
- API responses go through `plain()`: `_id` becomes `id`, dates become ISO strings.
- Models use `versionKey: false` and `minimize: false`.
- `coverImage`, `intro` and `scenes` are `Mixed` in Mongoose: their shape is checked by zod
  on the way in, not by Mongoose.
- The whole story (scenes, steps, text) is one document: one write per save, one read per
  view.

## Collections

| Collection | Model | What it holds |
|---|---|---|
| `admins` | `Admin` | Dashboard accounts. |
| `stories` | `Story` | Working copies, edited in the builder. |
| `publishedStories` | `PublishedStory` | Snapshots readers see. `_id` equals the story's id. Written only by Publish. |
| `images` | `Image` | One record per uploaded image (the files are in S3 or GridFS). |
| `settings` | `Setting` | Site settings, one document per key. Only `footer` exists. |
| `fonts` | `Font` | Uploaded font families and their files. |
| `images.files`, `images.chunks` | GridFS | Image files when S3 is not set up. |
| `fonts.files`, `fonts.chunks` | GridFS | Font files (always). |

### admins

| Field | Notes |
|---|---|
| `name` | Required, at most 80 characters. |
| `email` | Required, unique, stored in lower case. |
| `passwordHash` | bcrypt, 12 rounds. |
| `role` | `admin` or `editor`. Default `admin`. |
| `createdAt`, `updatedAt`, `lastLoginAt` | Dates. |

### stories (working copy)

| Field | Notes |
|---|---|
| `title` | Required by the API, at most 160 characters. |
| `description` | At most 2000. |
| `author` | Shown on the cover as "By …"; at most 120. A new story gets the creator's name. |
| `aboutAuthor` | "About the author" after the story; at most 5000. A new story gets `DEFAULT_ABOUT_AUTHOR`. |
| `bibliography` | "Bibliography" after the story; at most 20000. A new story gets `DEFAULT_BIBLIOGRAPHY`. |
| `category` | Free text, at most 60. The public site builds its filter from these. |
| `status` | `draft`, `active` or `inactive`. Default `draft`. |
| `coverImage` | Image reference (below) or `null`. |
| `intro` | Intro object (below). |
| `scenes` | Array of scenes (below), at most 60. |
| `thumbnail` | Derived: the cover, else the first scene's image. |
| `imageIds` | Derived: every image id used by cover, intro and scenes (`collectImageIds`). Indexed. |
| `imageCount`, `sceneCount`, `titleLower` | Derived. |
| `folder` | Image folder name, `<slug of title>-<first 6 characters of id, lower case>`. Set when the story is created and kept when it is renamed. |
| `isPublished`, `publishedAt`, `publishedVersion` | Set by Publish. |
| `hasUnpublishedChanges` | True when a published story's content was saved after the last Publish. |
| `contentVersion` | Number, 0 on a new story or a copy, up by 1 with every content save. Publish, status changes and image filing do not raise it. Missing on stories from before CR5, which counts as 0. |
| `contentUpdatedAt`, `contentUpdatedBy` | When and by whom the content was last saved. Missing or `null` on stories last saved before CR5: use `updatedAt`, `updatedBy`. |
| `createdAt`, `updatedAt`, `createdBy`, `updatedBy` | `updatedAt` is indexed. `updatedAt` and `updatedBy` also change on publish and status changes. |

Derived fields are recomputed on every content save (`derived()` in `storyService.js`), and
scene `order` is renumbered 0, 1, 2… in sorted order.

### publishedStories (snapshot)

Copy of the story at the moment of Publish: `storyId`, `title`, `description`, `author`,
`aboutAuthor`, `bibliography`, `category`, `coverImage` (the story's `thumbnail`), `intro`,
`scenes`, `imageIds`, `sceneCount`, `titleLower`, `status` (`active` or `inactive`),
`publishedAt`, `updatedAt`, `version` (counts up from 1).

### images

| Field | Notes |
|---|---|
| `url`, `thumbUrl` | Public URLs of the full WebP (long side at most 3840 px) and the thumbnail (at most 640 px). |
| `fullPath`, `thumbPath` | Storage keys of those files. |
| `width`, `height`, `size` | Of the full file. |
| `originalName`, `originalSize`, `mimeType` | `mimeType` is `image/webp`. |
| `variants` | Extra sizes: `[{ box, w, h, path, url, size }]`, boxes 960, 1920 and 5120 px, each made only when the upload is larger. Missing on older images until `npm run images:sizes` adds 960 and 1920. |
| `originalPath`, `originalType` | The uploaded file as received, kept to re-process later. Never shown to readers. |
| `storage` | `s3` or `gridfs`. |
| `owner` | Story id whose folder holds the files, `settings` for the footer logo, `null` while still in `pending-uploads`. Indexed. |
| `uploadedBy`, `createdAt` | |

Folders, sizes and cleanup: [images-and-storage.md](images-and-storage.md).

### settings

`{ _id: key, value, updatedAt, updatedBy }`. The one key in use is `footer`; its `value` is
the intro footer:

| Field | Notes |
|---|---|
| `brandName` | Default "Museum of Art & Photography"; at most 80. |
| `showBrandName`, `showLogo` | Default `true`. |
| `logo` | `null` (built-in MAP logo) or `{ imageId, url }` of an uploaded image. |
| `buttons` | At most 12 of `{ type, enabled, mode, url }`. Types: `like`, `copyLink`, `cite`, `share`, `facebook`, `x`, `whatsapp`, `linkedin`, `instagram`, `youtube`, `website`, `email`. Modes: `action`, `share` or `link`, as allowed per type in `FOOTER_BUTTON_TYPES` (`shared/rules/footer.js`). |

A missing or partial value is filled in from `DEFAULT_FOOTER` by `normalizeFooter`.

### fonts

| Field | Notes |
|---|---|
| `family` | Font family name, at most 60. Cannot be a built-in font name. |
| `familyLower` | Unique. |
| `files` | `[{ key, weight, style, format, path, url, size, originalName }]`. `key` is like `700-italic`; `format` is `woff2`, `woff`, `ttf` or `otf`; `path` is `fonts/<font id>/<key>-<random>.<format>` in the GridFS bucket `fonts`. |
| `createdAt`, `updatedAt`, `createdBy` | |

## Story content

Positions, focal points and sizes are fractions (0 to 1) so a story looks the same on any
screen. Text sizes (`fontSize`, `padding`, `borderRadius`, `borderWidth`, shadow) are in
design units of a 1920 × 1080 reference stage, scaled by `stageUnit()`.

### Image reference (`coverImage`)

`{ imageId, url, thumbUrl, width, height, credit, crop }`. `credit` is the cover's image credit
(at most 1000). `crop` is the thumbnail crop for story cards: `{ x, y, w, h }`, fractions of
the image (top-left corner and size), always the cards' 4:3 shape (`coverCropBox` in
`web/src/shared/engine/coverCrop.js`). Missing = the centre of the image. A new cover has none. It is
copied into `thumbnail` and the published `coverImage`, so every card gets it.

### Intro

| Field | Notes |
|---|---|
| `imageId`, `imageUrl`, `thumbUrl`, `imageWidth`, `imageHeight` | Chosen background, or all `null` for "Automatic" (the cover, else scene 1). |
| `overlayColor`, `overlayOpacity` | Default `#000000` and 0.35. |
| `exitType` | `slideOver` (default: scene 1 slides over the intro) or `fade`. |
| `textElements` | Intro text boxes, at most 30. Timing is in seconds. |
| `showFooter` | Show the logo and social buttons. Unset means only the cover (or Automatic) background shows them. |
| `crop` | `{ x, y, w, h, aspect }`: the part of the image to show, in fractions of the image, and the stage shape it was made at. Unset means the whole image covers the screen. An older shape `{ x, y, zoom }` is still read. |
| `layouts` | The text, overlay, footer choice and crop kept for the other backgrounds, keyed by image id or `auto`; at most 60. Swapped in and out by `switchIntroImage`. |

### Scene

| Field | Notes |
|---|---|
| `sceneId`, `imageId`, `imageUrl`, `thumbUrl`, `imageWidth`, `imageHeight` | The scene's picture. |
| `order` | Position in the story. |
| `title` | Optional label for the editor; at most 200. |
| `imageCredit` | Shown behind the (i) icon; at most 1000. |
| `scrollLength` | Screen heights of scrolling for the steps, 1 to 12; more is slower. New scenes get 5. Shown in the editor as "Zoom speed". |
| `fit` | `cover` (default, fills the screen) or `contain` (whole image). |
| `openWithFullImage` | Unset or `true`: the scene opens on the whole image and zooms into step 1. `false`: it opens already framed like step 1. |
| `overlayColor`, `overlayOpacity` | Darkening for this scene; default opacity 0 (off). |
| `transition` | `{ type, duration }` to the next scene. Types `slideOver` (default), `crossfade`, `fadeBlack`, `slideUp`, `zoomThrough`; duration 0.2 to 2 screen heights, default 1. |
| `animationSteps` | Steps, at most 30. A new scene has two: at 0 and at 1. |

### Animation step

| Field | Notes |
|---|---|
| `stepId` | |
| `progress` | Where in the scene's scroll the step is reached, 0 to 1. Two steps of one scene cannot share a value. |
| `zoomLevel` | 1 to 3. |
| `focalPoint` | `{ x, y }`: the point of the image, and `{ targetPositionX, targetPositionY }`: where on screen it goes. All 0 to 1; default centre. |
| `transitionSettings` | `{ easing, duration, blur }` for the camera move into this step. Default `sine.inOut`, 1 (the whole gap), blur 0 px (up to 30). |
| `textElements` | Text boxes revealed at this step, at most 20. Timing is in fractions of the scene's scroll. |

### Text element

Only `id` and `content` are required; other fields fall back to `createTextElement`.

| Group | Fields (defaults) |
|---|---|
| Text | `content` (at most 2000; supports `*italic*` and `[words](url)`), `fontFamily` (`Inter Variable`), `fontSize` (56), `fontWeight` (600), `fontStyle`, `textDecoration`, `letterSpacing` (em), `lineHeight` (1.2), `textAlignment` (`left`), `textTransform`, `color` (`#ffffff`) |
| Box | `backgroundType` (`none`, `solid`, `gradient`), `backgroundColor`, `backgroundOpacity`, `backgroundGradient { from, to, angle }`, `borderColor`, `borderWidth`, `borderRadius`, `padding`, `shadow { enabled, color, blur, x, y }` (on by default) |
| Place | `positionX` (0.08), `positionY` (0.62), both -1 to 2; `width` (0.5), `height` (0 = auto); `rotation`; `zIndex`; `opacity` |
| Motion | `animationType` (`slideUp`, `slideDown`, `slideLeft`, `slideRight`, `fadeIn`, `scaleIn`), `animationDuration`, `animationDelay`, `easing` (`power3.out`), `persist` (stay on screen until the scene ends) |

Intro text from `createIntroText` uses seconds: duration 1.1, delay 0.2. Scene text uses
fractions of the scroll: duration 0.1, delay 0.

## Draft, publish and status

| Action | Endpoint | Effect |
|---|---|---|
| Create | `POST /api/stories` | New working copy, status `draft`. Asking for `active` gives 409. |
| Save | `PUT /api/stories/:id` | Updates the working copy, raises `contentVersion` and files its images. Sets `hasUnpublishedChanges` if the story is published. Images no longer used are cleaned up. A `status` in the body is ignored; with no content field nothing changes. |
| Publish | `POST /api/stories/:id/publish` (admin) | Runs `validateForPublish`; 422 with the list if it fails. Sets status `active`, `isPublished`, `publishedVersion + 1`, writes the snapshot, then clears `hasUnpublishedChanges`. |
| Status `active` | `PATCH /api/stories/:id/status` | Only if published (409 otherwise). Also updates the snapshot's status. |
| Status `inactive` | same | Snapshot kept, hidden from readers. |
| Status `draft` | same | Deletes the snapshot: the story is unpublished. |
| Duplicate | `POST /api/stories/:id/duplicate` | New draft "<title> (Copy)" with the same content. |
| Delete | `DELETE /api/stories/:id` (admin) | Deletes both copies and cleans up their images. |

Readers see a story only when its snapshot exists and its status is `active`.

### Two people on one story (CR5)

- Save and Publish take the `contentVersion` the page started from. If the story has moved on
  they are refused with 409 `story_changed` ([api.md](api.md#a-story-that-changed-meanwhile))
  and nothing is touched: not the story, the snapshot or any image. Until CR5.3 the number is
  optional; without it a save goes on top of whatever is there.
- The check and the write are one database step: the number is in the update's filter
  (`atVersion`). A save also has `isPublished` in its filter, so `hasUnpublishedChanges` is
  right when someone publishes or unpublishes at the same moment.
- Publish marks the story first, with `hasUnpublishedChanges` on, then writes the snapshot,
  then clears the flag only if `contentVersion` is still the published one. A save that lands
  in between leaves it on.
- A status change writes only the status and publish fields.
- Filing images writes the links only into the content it read; after a newer save it starts
  again from that one, reusing the files it already copied.
- Publish, status changes, filing, clean-up and delete of one story run one after another
  (`inOrder`). This queue is in the server's memory, so it assumes one server process; the
  `contentVersion` checks do not.

`validateForPublish` requires: a title; a cover image (CR2; a draft may have none, so the
admin `thumbnail` can still fall back to scene 1, but a published story always has its own
cover); at least one scene; every intro text box not empty;
every scene with an image and its size; every scene with at least one step; every step with
progress 0 to 1 not shared with another step of the scene, zoom 1 to 3, focal values 0 to 1,
and no empty text box. The builder shows the same list and blocks Publish while it is not
empty.

## Response extras

`GET /api/stories/:id` and `GET /api/public/stories/:id` add `imageSizes`:
`{ [imageId]: [{ w, h, url }, …] }`, smallest first, the full file included, for images that
have variants. The player picks a size from it ([animation-engine.md](animation-engine.md)).
Saves and creates also return `imageChanges` for `relinkImages`
([images-and-storage.md](images-and-storage.md)).

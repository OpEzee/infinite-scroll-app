# Conventions

How code in this repository is written, taken from the code as it is, and which doc to update
after a change. Read this before writing or reviewing code. Commit messages follow
[commit.md](commit.md); plans follow [planning.md](planning.md).

## Language and files

- Plain JavaScript everywhere, ES modules (`"type": "module"`); no TypeScript.
- React files end in `.jsx`; everything else `.js` (`.mjs` only for `scripts/dev-web.mjs`).
- Relative imports always include the file extension (`'./camera.js'`). Front-ends import
  `shared/` through the `@shared` alias; server code imports it by relative path
  (`'../../../shared/engine/defaults.js'`).
- No linter, formatter or `.editorconfig`. Match what the code does:
  - 2-space indent, single quotes, semicolons, trailing commas in multi-line lists.
  - Long lines are common (Tailwind classes, JSX props); no fixed width.
  - Short helper arrows are often kept on one line.

## Naming

| Kind | Pattern | Examples |
|---|---|---|
| React component file | PascalCase, one main component | `StoryPlayer.jsx`, `StepTimeline.jsx` |
| Page | `<Name>Page.jsx`, `export default function` | `StoriesPage.jsx` |
| Hook | `use<Name>.js` | `useStoryEditor.js`, `useUploadQueue.js` |
| Server route file | `<area>.routes.js`, `export default router` | `story.routes.js` |
| Server service | `<area>Service.js`, named exports | `storyService.js` |
| Constants | `UPPER_SNAKE_CASE` | `ZOOM_MAX`, `FOOTER_MAX_BUTTONS` |
| Browser storage keys | `sf_` prefix | `sf_token`, `sf_prefs`, `sf_liked_stories` |
| Player CSS classes | `sp-` prefix (`shared/react/player.css`) | `sp-footer`, `sp-credit` |

## Comments

- `/** … */` above exported functions and non-obvious constants, saying what it does and
  why, in plain sentences. Units are named (`px`, `0–1`, `s`).
- Short `//` comments explain a choice where the code alone would not
  (`// req.query is a getter in Express 5, so…`).
- Don't leave commented-out code.

## Server

- Layers: route → `validate(schema, source)` → service → Mongoose model.
  - Routes stay thin: they read `req.valid.body`, `req.valid.query` or
    `req.valid.params`, call one service, and send JSON.
  - Business rules live in services.
- Validation: zod schemas in `server/src/validation/schemas.js`. Never trust `req.body`
  directly. Limits come from `shared/engine/constants.js` so the admin and server agree.
- Errors: `throw ApiError.badRequest(...)`, `.notFound`, `.conflict`, `.unprocessable`
  and so on (`server/src/utils/errors.js`). Express 5 passes async errors to
  `errorHandler`, so routes do not need try/catch. Messages are full sentences ending in
  a full stop, written for the editor reading them.
- Auth: `requireAuth`, then `requireRole('admin', 'editor')` on the router, and
  `requireRole('admin')` on admin-only routes.
- Responses: wrap single objects (`{ story }`, `{ footer }`, `{ images }`). `plain()`
  turns `_id` into `id` and dates into ISO strings. New ids come from `newId()` and dates
  from `now()` (`server/src/utils/serialize.js`).
- Reads mostly use `.lean()`; updates mostly use `updateOne` with `$set`.
- Image and font files only through `imageService.js` / `fontService.js`
  ([images-and-storage.md](images-and-storage.md)).
- Never log secrets or the MongoDB URI.

## Shared

- `shared/engine/`: pure functions, no React, no DOM. The one exception is
  `screenInfo()` in `imageSizes.js`, which reads the window and returns 1920×1080 when
  there is none. The server imports this folder, so it must run in Node.
- `shared/react/`: everything a reader sees. The admin preview and the public site render
  through the same components, so a change here changes both.
- The factories in `defaults.js` (`createEmptyStory`, `createIntro`, `createScene`,
  `createStep`, `createTextElement`, `createIntroText`) are the one place that sets default
  values. Do not repeat defaults in components.
- Add a test in `shared/test/engine.test.js` for new engine maths.

## Admin

- Story changes only through `update(recipe)` from `useStoryEditor` (immer).
- UI: `components/ui/` (`Button`, `Fields`, `Misc`, `Modal`), `cx()` for class names,
  Tailwind classes inline, theme colours `ink-*` and `accent-*` from
  `admin/src/index.css`.
- Feedback: `useToast()` for results; `ConfirmDialog` before deleting a story, scene,
  image or font.
- API calls only through `admin/src/lib/api.js`; show errors with `errorMessage(err,
  fallback)`.
- Every control gets an `aria-label` or a visible label; keyboard shortcuts are listed in
  the button's `title`.

## Client

- API calls only through `client/src/api.js`. Keep the site read-only: it uses only
  `/api/public/*`.

## Writing text in the UI

- Short, plain sentences. Labels in sentence case ("Save draft", "Scene settings").
- Explain what will happen in confirm dialogs ("Their text will show in Inter instead…").

## Which doc to update

Update the doc in the same commit as the code change.

| You changed | Update |
|---|---|
| A folder or file added, moved, removed or renamed | [folder-structure.md](folder-structure.md) |
| A model, field, limit, default, or story content shape | [data-model.md](data-model.md) |
| An endpoint, its input, output, role or error | [api.md](api.md) |
| Camera, layout, text timing, easing, image size choice, or the player | [animation-engine.md](animation-engine.md) |
| Admin pages, builder tools, saving, publishing, Settings | [admin-editor.md](admin-editor.md) |
| Stories list, story page, cover header or footer, sharing, credits, afterword | [public-site.md](public-site.md) |
| Uploads, sizes, storage, folders, clean-up, image scripts | [images-and-storage.md](images-and-storage.md) |
| Setup, scripts, ports, environment variables | [development.md](development.md) |
| Hosting, `render.yaml`, headers, CORS, embedding | [deployment.md](deployment.md) |
| Tests | [testing.md](testing.md) |
| How the parts fit together | [architecture.md](architecture.md) |
| A known problem found or fixed | [known-issues.md](known-issues.md) |
| A client feedback point done | [client-feedback-2026-11-23.md](client-feedback-2026-11-23.md) |
| A new doc | The index in `CLAUDE.md` |

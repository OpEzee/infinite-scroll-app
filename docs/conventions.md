# Conventions

How code in this repository is written, taken from the code as it is, and which doc to update
after a change. Read this before writing or reviewing code. Commit messages follow
[commit.md](commit.md); plans follow [planning.md](planning.md).

## Language and files

- Plain JavaScript everywhere, ES modules (`"type": "module"`); no TypeScript.
- React files end in `.jsx`; everything else `.js` (`.mjs` only for `scripts/dev-web.mjs`).
- Relative imports always include the file extension (`'./camera.js'`). React code in
  `web/src` imports shared code through the aliases `@ui` (`web/src/shared/ui`), `@engine`
  (`web/src/shared/engine`) and `@rules` (the root `shared/rules`). Files inside
  `web/src/shared/` use relative imports only. Server code imports the rules by relative
  path (`'../../../shared/rules/defaults.js'`).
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
| Player CSS classes | `sp-` prefix (`web/src/shared/ui/player.css`) | `sp-footer`, `sp-credit` |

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
  directly. Limits come from `shared/rules/constants.js` so the admin and server agree.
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

- `shared/rules/`: limits, defaults, publish checks, footer, fonts and rich text, used by
  the server, admin and client. Pure functions, no React, no DOM, no npm packages, and no
  imports from outside the folder. It is the only shared code the server imports, so it
  must run in Node.
- `web/src/shared/engine/`: the animation maths (camera, layout, text, easing, image sizes,
  cover crop), used by the admin and client. Pure functions, no React, no DOM. The one
  exception is `screenInfo()` in `imageSizes.js`, which reads the window and returns
  1920×1080 when there is none. It is browser code, but Node runs it too (tests, the demo
  framing script), so it uses relative imports only and reaches the rules by relative path
  (`'../../../../shared/rules/constants.js'`).
- `web/src/shared/ui/`: everything a reader sees. The admin preview and the public site
  render through the same components, so a change here changes both.
- The factories in `shared/rules/defaults.js` (`createEmptyStory`, `createIntro`, `createScene`,
  `createStep`, `createTextElement`, `createIntroText`) are the one place that sets default
  values. Do not repeat defaults in components.
- Add a test in `web/test/engine.test.js` for new engine maths, and in
  `shared/test/rules.test.js` for new rules.

## Admin

- Story changes only through `update(recipe)` from `useStoryEditor` (immer).
- UI: `components/ui/` (`Button`, `Fields`, `Misc`, `Modal`), `cx()` for class names,
  Tailwind classes inline, theme colours `ink-*` and `accent-*` from
  `web/src/admin/index.css`.
- Feedback: `useToast()` for results; `ConfirmDialog` before deleting a story, scene,
  image or font.
- Required fields: `<Field required>` (or `<RequiredMark />` after a section heading) adds
  the red star; screen readers hear "required". Never type `*` into a label. A starred field
  must really block what it is needed for (CR2).
- The admin is designed for laptops and PCs (plan decision D12); hover can be relied on.
- A disabled control never reacts: write hover effects as `enabled:hover:…` (and press
  effects as `enabled:active:…`), because CSS `:hover` also matches disabled buttons. `Button`
  does this; `aria-disabled` on a `Button` gives the disabled look without hover or press but
  keeps it hoverable and focusable (used by the Publish button's problem list).
- API calls only through `web/src/admin/lib/api.js`; show errors with `errorMessage(err,
  fallback)`.
- Every control gets an `aria-label` or a visible label; keyboard shortcuts are listed in
  the button's `title`.

## Client

- API calls only through `web/src/client/api.js`. Keep the site read-only: it uses only
  `/api/public/*`.

## Writing text in the UI

- Short, plain sentences. Labels in sentence case ("Save draft", "Scene settings").
- Explain what will happen in confirm dialogs ("Their text will show in Inter instead…").

## Which doc to update

Update the doc in the same commit as the code change. The table of which doc covers which
folder is "Before and after changing code" in `CLAUDE.md`.

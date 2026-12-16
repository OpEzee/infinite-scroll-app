# Public site

What readers see (`web/src/client/` and the reader-facing parts of `web/src/shared/ui/`): the stories
list, the story page, the cover header and footer, sharing, image credits and the
afterword. Read this before changing anything readers see. The scroll animation itself is
in [animation-engine.md](animation-engine.md).

## Pages (`web/src/client/`)

Served at `/client/`; `/` on the production server redirects to `/client/stories`.

| Path | Page | What it does |
|---|---|---|
| `/client/stories` | `pages/StoriesPage.jsx` | Every active story as a card. |
| `/client/stories/:id` | `pages/StoryPage.jsx` | One story in `StoryPlayer`. |
| anything else | | Redirects to `/client/stories`. |

`web/src/client/main.jsx` starts loading the uploaded fonts (`initCustomFonts`) before the first
page draws. `web/src/client/api.js` is the only API client: the four public endpoints, a 15 s
timeout, and small in-memory caches for the list, each story and the footer.

### Stories list

- Sticky header: the logo (uploaded in admin Settings, else `web/src/client/public/brand-logo.png`)
  and Impart search and menu icons that open imp-art.org in a new tab.
- Category buttons ("All stories" plus each category in use), filtered in the browser.
  There is no search box, although the API supports `search`.
- Cards: cover thumbnail, category, title, description (two lines), "N scenes", "Explore".
  The card is always 4:3 and shows the cover's thumbnail crop (`coverImage.crop`, chosen in
  builder step 1), else the centre of the image (`CoverImage` in `web/src/shared/ui`). When the crop
  is narrower than 80% of the image the full file is loaded instead of the 640 px thumbnail, so
  it stays sharp. The hover zoom grows from the card's centre.
  Hovering or focusing a card prefetches the story and its first images.
- Always fetches a fresh list on open, so newly activated stories appear; opens at the top.
- Loading skeletons, an error screen with "Try again", and empty states.
- Footer: logo and "© <year> Museum of Art & Photography".
- Page title: "Stories · Museum of Art & Photography".

### Story page

- Loads the story and the footer settings, sets the page title to "<title> · <brand>".
- Bottom-left buttons: "Back to stories" and full screen (when the browser allows it).
  They and the cursor fade after 2.2 s without mouse, key or touch input; on the cover the
  cursor stays.
- Esc goes back to the list (when not in full screen).
- 404 shows "This story is no longer available"; other errors show the message and a back
  button.
- The share link is `VITE_SHARE_URL` with `{id}` replaced, else
  `<this site>/client/stories/<id>`.

## The cover (intro screen)

Drawn by `StoryPlayer` with `IntroBackdrop`, the intro text, `IntroHeader` and `IntroFooter`.

### Header (`web/src/shared/ui/IntroHeader.jsx`)

Logo on the left (the uploaded Settings logo, else the Impart logo) linking to
imp-art.org; search (`https://imp-art.org/?s=`) and menu icons on the right. The addresses
are in `IMPART_HEADER`. The header fades out as soon as scrolling starts.

### Footer (`web/src/shared/ui/IntroFooter.jsx`)

Shown when `introShowsFooter(story)` is true: by default only when the intro uses the cover
(or Automatic); each background can turn it on or off in the builder.

From top to bottom: "By <author>" if set, the action buttons as plain icons, the social
buttons in circles, a status line ("Link copied"…), the logo and the brand name. Buttons,
logo and name come from the footer settings ([data-model.md](data-model.md#settings));
without settings `DEFAULT_FOOTER` is used.

| Button | Mode | What it does |
|---|---|---|
| Like | action | Toggles a like for this story, kept only in this browser (`localStorage` `sf_liked_stories`). No server count. |
| Copy link | action | Copies the share link; the icon shows a tick for a moment. |
| Cite | action | Copies a citation: "<Title>. <Brand>. <link> (accessed <date>)." (`storyCitation` in `shared/rules/footer.js`). |
| Share | action | The device's share menu, or copies the link where there is none. |
| Facebook, X, WhatsApp, LinkedIn, Email | share | Opens that site's share window with the story link and "<title> — <brand>" (Email opens `mailto:`). |
| Facebook, X, WhatsApp, LinkedIn, Instagram, YouTube, Website, Email | link | Opens the URL set in Settings (Email: `mailto:`). A link button with no URL is hidden. |

`DEFAULT_SHARE_URL` (`https://map-india.org/`) is used when no share URL is given (the admin
preview without `VITE_SHARE_URL`). `resolveShareUrl(template, id)` fills in `{id}`.

## Image credits (`web/src/shared/ui/ImageCredit.jsx`)

A small (i) icon at the bottom right of a picture. Hover or keyboard focus shows the credit;
a tap toggles it on touch screens. No credit, no icon. Credits support `*italic*` and links.

Which credit shows (`shared/rules/defaults.js`):

- A scene shows its own `imageCredit`, else the credit given to the same picture elsewhere
  (`sceneImageCredit`).
- The cover shows the credit of the picture the intro uses (`introImageCredit`): the
  cover's `coverImage.credit`, or a scene's credit for that image.

## End card and afterword

- The end card ("The end", the title, **Replay story**, **Back to stories**, and "About the
  author · Bibliography" when there is an afterword) fades in at the end of the scroll.
- `StoryAfterword` (`web/src/shared/ui/StoryAfterword.jsx`) is a normal page section below the
  story. "About the author" (a blank line starts a paragraph) and "Bibliography" (one source
  per line) open and close with + and −, one at a time. Empty sections are hidden; if both
  are empty, the whole section is. Text supports italics and links.
- Its footer: the logo (uploaded or Impart) linking to imp-art.org, and "© <year> Impart.
  All rights reserved."

## Look and feel

- Dark theme. Player styles are in `web/src/shared/ui/player.css` (classes start with `sp-`);
  the site's Tailwind theme is `web/src/client/index.css`.
- Fonts are bundled (`web/src/client/fonts.js`, the same list as the admin); uploaded fonts come
  from `/api/public/fonts` and only download when a story uses them.
- Brand texts in code: `BRAND_NAME` / `DEFAULT_BRAND_NAME` "Museum of Art & Photography"
  (`shared/rules/footer.js`), `IMPART_HEADER` (`web/src/shared/ui/IntroHeader.jsx`), and the
  title and description in `web/src/client/index.html`.

## Embedding

The site is not ready to embed in another site's page: helmet's defaults send
`X-Frame-Options: SAMEORIGIN` and the Content Security Policy keeps `frame-ancestors 'self'`
(`server/src/app.js` only overrides the image, media, font and connect rules), so browsers
refuse to show it in an `<iframe>` on another domain. See [deployment.md](deployment.md) and
[client-feedback-2026-11-23.md](client-feedback-2026-11-23.md) (point 8).

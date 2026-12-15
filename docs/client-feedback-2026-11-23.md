# Client feedback, 23 Nov 2026

The client's "Design and UX Feedback_Nov 23" (a PDF from the Impart / MAP team, kept outside
this repository) asked for 12 changes or answers. This file lists each point, what the code
does now, and what is left. Statuses were checked against the code and in the browser in
Dec 2026. Read this before working on any of these points, and update the status in the same
commit as the fix.

| # | Point | Status |
|---|---|---|
| 1 | Choose the part of the cover image shown (intro screen and story cards) | Done (cards added by CR1) |
| 2 | Scroll speed and zoom/text sync | Done in code; needs the client's sign-off |
| 3 | Image credits with an (i) icon | Done |
| 4 | Lato font | Done |
| 5 | Italics | Done |
| 6 | Hyperlinks in story text | Done |
| 7 | Impart header, title order, share icons | Partly done |
| 8 | Embedding in the Impart website | Not done |
| 9 | Image resolution, file size, page load (questions) | Done in code; written answer still to send |
| 10 | Broken story links after upload | Done |
| 11 | Step navigation: hidden "New step" button | Not done |
| 12 | About the author and bibliography at the end | Done |

## 1. Cover image crop

**Asked:** the cover was auto-cropped to the centre, cutting off tall or unusual images; they
want to pick the part shown.

**Now:** Introduction step → Crop image: a free crop box on the whole picture with handles,
wheel zoom and arrow keys, Desktop and Phone previews, "Fit to screen shape" and "Reset
crop". Each background keeps its own crop (`intro.crops`). Readers see exactly the box; spare
room is filled with a blurred copy. See [admin-editor.md](admin-editor.md#step-2-introduction-stepintrojsx).

Story cards (public list, admin list, dashboard) first kept showing the centre of the image;
the Dec 2026 check missed this. Since [CR1](plan/cr01-thumbnail-crop.md): builder step 1 →
Crop thumbnail, a pop-up (also opens by itself after a new cover is chosen) with a frame the
shape of the story card on the cover, saved as `coverImage.crop`. See
[admin-editor.md](admin-editor.md#step-1-information-stepinfojsx).

## 2. Scroll speed and sync

**Asked:** scrolling felt uneven (smooth in places, stop-start in others), too fast, and zoom
and text were out of step.

**Now:**

- Zoom speed per scene (Slow to Fast), with "Use this speed for all scenes".
- Every wheel notch moves the camera (`MOVE_RESPONSE` 0.35).
- Steps without text no longer hold the camera still (merged camera stops).
- Focal points near the edge move from the first scroll (`reachable`).
- Lenis smoothing is tuned (lerp 0.06, wheel 0.7, touch 1.1).
- Text reveals are tied to their step's scroll position.

Details in [animation-engine.md](animation-engine.md).

**Left:** the client has to confirm it now feels right. This is a matter of feel; tests
cannot settle it.

## 3. Image credits

**Asked:** a credit field per image, and an (i) icon at the bottom right that shows the
credit on hover.

**Now:** a credit field per scene and for the cover; an (i) icon on the intro stage edits
the intro picture's credit. Readers get the (i) icon with a hover box (tap on touch
screens); credits allow italics and links. See [public-site.md](public-site.md#image-credits-sharedreactimagecreditjsx).

## 4. Lato

**Now:** "Lato (Impart)" is in the font list, bundled in both apps with its weights and
italics.

## 5. Italics

**Now:** `*words*` mark italics in text boxes, credits, about the author and bibliography.
The Italic button or Ctrl+I adds them. There is also a whole-box italic toggle.

## 6. Hyperlinks

**Now:** `[words](https://…)` links in the same places, added with the Link button or
Ctrl+K. Only safe addresses are kept. Links open in a new tab for readers.

## 7. Impart header and title formatting

**Asked:**

- The Impart header on the cover (logo left; menu and search right), hidden on scroll.
- Title slide order: "LOOK A LITTLE CLOSER", title, subtitle. Remove "3 Paintings · 3 scenes".
- Footer icons as on Impart pages: Cite, Copy link and Share, with the social sites (Facebook,
  WhatsApp, X) shown only after Share is clicked.

**Done:**

- The header (`IntroHeader`): logo left, search and menu right, linking to imp-art.org;
  fades out on scroll.
- Byline "By <author>", Cite, Copy link and Share icons, and round social icons (`IntroFooter`).
- The footer is editable in Settings.

**Left:**

- The social icons are always shown, as a second row. They do not appear only after
  Share is clicked.
- There is no built-in "LOOK A LITTLE CLOSER" kicker or title template. Editors add text
  boxes by hand.
- In the stories checked in Dec 2026, three still had a leftover "· 3 scenes" style text
  box, and the "Miniature Worlds" cover had no title. This is story content, fixed in
  the builder, not in code.

## 8. Embedding into the Impart website

**Asked:** how to embed or integrate the stories, and what the Impart team must do.

**Now:** not possible. The server sends `X-Frame-Options: SAMEORIGIN` and
`frame-ancestors 'self'`, so the story pages cannot be shown in an `<iframe>` on imp-art.org.
No answer has been written for the client.

**Options to decide with the client:** allow framing of `/client/` pages from imp-art.org
(see [deployment.md](deployment.md#embedding-the-public-site-in-another-site)); or link out
to the story pages; or host them under an Impart domain. Each needs a decision and a written
explanation for their team.

## 9. Image resolution, file size and page load

**Asked:** does the platform optimise images, how does it balance quality and load time, and
what are the limits?

**Facts for the answer** ([images-and-storage.md](images-and-storage.md)):

- Uploads: JPEG, PNG or WebP, at most 15 MB each and 120 megapixels.
- Every upload is converted to WebP:
  - full size at most 3840 px on the long side
  - a 640 px thumbnail
  - 960, 1920 and 5120 px versions when the upload is big enough
  - the original is kept, but readers never download it
- The player picks the smallest file that stays sharp for the reader's screen at the
  scene's deepest zoom (phones never get more than 3840).
- Only the current scene and its neighbours load (one before, two ahead). The first scene
  is preloaded with a 12 s limit.
- The largest file readers can get is 5120 px, made only from uploads over about 4200 px
  on the long side. So scenes that zoom in a lot should use uploads at least that big.

**Left:** write and send this answer to the client.

## 10. Broken story links

**Asked:** stories that once worked later showed broken images, both published and draft.

**Now:** images are no longer kept on the server's own disk. They are stored in MongoDB
(GridFS) or S3, each story's images are filed into its own folder, and links are corrected
on every save. The git history shows the earlier set-ups kept files on disk with fall-backs
for missing files (commit "Always fall back to Firestore for /uploads files missing on
disk"). A host's disk can be wiped on restart, which matches the symptom. Images lost
before the change cannot come back and must be uploaded again; `npm run images:to-s3`
reports them as missing.

## 11. Step navigation

**Asked:** a horizontal scroll bar above the playhead area, because the "New step" button
disappears once a scene has many steps.

**Now:** the row of step chips scrolls sideways, but the "+ Step" button sits at the end of
that same row (`StepTimeline.jsx`). With many steps it is off-screen until the row is
scrolled to the end. Not fixed.

**Fix idea:** move "+ Step" out of the scrolling row (keep it always visible) and make the
row's scroll bar visible.

## 12. About the author and bibliography

**Now:** Information step → "After the story": About the author and Bibliography fields.
Readers get a section after the story with two sections that open and close (+ / −), and the
end card links to them. Empty sections are hidden. See
[public-site.md](public-site.md#end-card-and-afterword).

**Note:** new stories start with a default author biography and bibliography
(`storyService.js`), which editors must replace. See [known-issues.md](known-issues.md).

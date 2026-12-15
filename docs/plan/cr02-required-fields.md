# CR2. Required fields

Back to the [plan](plan.md#change-requests).

**Asked:** 2026-12-15, by the owner.
**Status:** `completed`

## Why

Required fields are not clear and not enforced:

- Only "Story title *" and "Story images *" have a star, and it is white. Other required
  fields (login, Settings) have none.
- The cover image is optional; without one the cards use scene 1.
- **Continue** in step 1 is always clickable and checks only when clicked. The step 2 and 3
  buttons in the top bar skip the check once the story is saved.
- **Update story / Publish story** is clickable with problems left; it then shows a pop-up
  list. It does not check the cover.

If a required field can be skipped, the star means nothing.

## Agreed design

- **Red star.** Every required field has a red `*` (screen readers hear "required"). Nothing
  else gets a star. Required: story title, cover image, story images; on the login page email
  and password; in Settings the name and the three password fields.
- **Cover image is required** to publish or update a story. It is part of the shared publish
  check, so the server refuses too.
- **Step 1 is locked until done.** Continue is disabled until the story has a title, a cover
  and at least one story image; beside it one line says what is still needed, e.g. "Still
  needed: cover image". The step 2 and 3 buttons in the top bar are disabled the same way.
- **Save draft** still works with only a title, so unfinished work is never lost (D11).
- **Update story / Publish story** (D10):
  - While anything is missing the button is muted and shows a styled count badge (amber, round,
    bold number) where the rocket is: **(2) Update story**. Clicking it does nothing.
  - Hovering it (or reaching it with Tab) shows the list under it: "Fix these before
    updating" (or "publishing") and one line per problem. The mouse leaves, the list goes.
  - When something is fixed the number pops once and goes down. At zero the rocket comes back,
    once, with the same pop, and the button turns purple. No continuous toggling.
  - The pop-up list that opens today on click is no longer needed and is removed.
- The admin panel is for laptops and PCs (D12), so hover is a fine way to show the list.

## Tasks

| No. | Task | Status | Notes |
|---|---|---|---|
| CR2.1 | Red required star: one shared mark, used on every required field | `completed` | `RequiredMark` and `Field required` in `Fields.jsx`. Also on the font name (Settings → Fonts), which the upload needs. Checked in the browser: step 1 (cover, title, images) and Settings (name, three passwords) show a red star. The login page uses the same `Field`; not opened, to avoid signing out. |
| CR2.2 | Cover image required in the publish check (admin and server), with tests | `completed` | One line in `shared/engine/validate.js` ("Add a cover image.", path `coverImage`), so the builder and the server agree. Engine test and API test (422 listing only `coverImage`) added; `npm test` 36 + 12 pass. All 11 stories had a cover when this was made, so no live story is blocked. |
| CR2.3 | Step 1 lock: Continue and the step 2 and 3 buttons disabled until title, cover and images are there; "Still needed" line | `completed` | In `StoryBuilderPage.jsx`. A link to step 2 or 3 of an incomplete story now opens step 1. Removed two texts that the required cover made untrue ("No cover — first scene is used" and the note about scene 1's credit). Checked in the browser: a new story lists all three and updates as the title is typed; a copy of "testing" without a cover went from `?step=3` to step 1 with "Still needed: cover image"; "The Weaver's Afternoon" opens step 3 normally. |
| CR2.4 | Update / Publish story button: muted with count badge, hover list, pop on change, rocket at zero | `completed` | New `PublishButton.jsx`; `anim-badge` in `admin/src/index.css` (off with reduced motion). The old click pop-up is removed; a server refusal now shows its problems in a toast. Checked on the copy of "testing": 1 to fix (cover) with the hover list; picking a cover brought the rocket back, purple, with steps 2 and 3 open; removing the cover and clearing the title gave 2 with a pop and both lines; a click while muted sent no request; a fresh load does not animate. |
| CR2.5 | Browser check on a test copy, docs, commit | `completed` | Each task was checked in the browser and committed with its docs (CR2.1 to CR2.4). Final run: `npm test` 36 engine and 12 API tests pass; admin build passes. The test copy "testing (Copy)" was deleted (11 stories again); "testing" itself was not changed (last update 2026-12-14). Not checked: the login page (would mean signing out) and the hover list by keyboard (Tab), which uses the same CSS as hover. |
| CR2.6 | Disabled buttons must not react to hover or clicks | `completed` | Owner's review: disabled buttons still changed on hover and pressed down, because CSS `:hover` also matches disabled buttons, and the muted Publish button's own override lost to the shared style's CSS order. `Button` now applies hover and press only when enabled (`enabled:`), and `aria-disabled` gives the disabled look with no hover or press; the same fix on the step buttons, zoom and layer buttons, footer toggles, story card menu and inputs. Checked: disabled Continue and step buttons do not change on hover; Save draft still does; the muted Publish button stays the same on hover, has no press, and still shows its list. Admin build passes. Test copy deleted. |

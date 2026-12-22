# CR5. Safe when two people use the admin

Back to the [plan](plan.md#change-requests).

**Asked:** 2026-12-22, by the owner.
**Status:** `paused` on 2026-12-22, to continue on another computer; see [Left to do](#left-to-do)

## Why

Found on 2026-12-22 by reading the code (not yet reproduced live):

| No. | Gap | Cause |
|---|---|---|
| 1 | A live story can disappear from the website by accident | Every save from the builder, autosave included, sends the story's status. A page opened while the story was a draft sends "draft" back after someone else has published it, and the server then deletes the published copy (`updateStory`). |
| 2 | Two people, or two tabs, overwrite each other's work | A save sends the whole story and the server accepts it without checking that it was based on the latest version. |
| 3 | In one browser, a sign-in with "remember me" takes over the other tabs | `tokenStore.get` reads the remembered sign-in before the tab's own, so a tab can show one person's name and act as another. |
| 4 | Changing a password leaves other devices signed in | A token stays valid until it expires (12 hours, or 30 days with "remember me", by default). |

## Design

### 1. Saving never changes the status

- The builder's save no longer sends the status, and `PUT /api/stories/:id` ignores it, so a
  page left open from before cannot do harm either.
- The Status list in step 1 changes the status directly, through the existing
  `PATCH /api/stories/:id/status`. For a story that is live, Draft or Inactive first asks:
  "This takes the story off the website."
- A story that has not been created yet keeps its chosen status for the first save, as now.
- After each save the page shows the story's true status, as now.

### 2. No silent overwriting

- Each story gets a number, `contentVersion`, that goes up with every content save. The
  builder sends the number it started from. If the story has moved on, the server refuses the
  save (409) and says who saved it and when. The check and the write are one database step.
- Publishing and status changes do not raise the number, so they never cause a warning for
  someone who is editing. Publish sends the number too: nobody publishes changes they have
  not seen.
- The published copy is touched, and unused images are deleted, only after the save is accepted.
- The step that files images after a save writes the story again; it uses the same check, so it
  cannot put older content back.
- Stories without the number count as 0. No data script is needed.
- When a save is refused, autosave stops and the builder says: "<Name> saved this story at
  10:42. Your latest changes are not saved." (or "You saved this story in another tab or
  device"). Two choices:
  - **Save mine as a copy:** a new draft with your version; the other version stays as it is.
  - **Load the latest:** your unsaved changes are dropped.
- There is no "overwrite anyway" button.

### 3. Each tab keeps its own sign-in

- A tab uses its own sign-in first. The remembered one is used only by a tab that has none,
  and the tab then keeps it. Two people can work side by side in one browser.
- Signing out also signs out the other tabs of the same account in that browser, and removes
  the remembered sign-in only if it belongs to that account.

### 4. A password change signs out everywhere else

- Each account gets a number, `sessionVersion`, that is written into its tokens. A password
  change raises it, and tokens with an older number are refused.
- The device where the password was changed gets a new token and stays signed in, for as long
  as the old one would have lasted. Other tabs in the same browser may need to sign in again.
- Accounts and tokens without the number count as 0, so nobody is signed out when this goes live.

## Not included

- A Users page, and whether editors may take a story off the site (D17).
- Editing one story together at the same time, as in Google Docs.
- Signing out after a time without activity.

## Tasks

Starts after CR4 is closed: CR4 is changing the same builder files, and its checks use the same
running API.

| No. | Task | Who | Status | Notes |
|---|---|---|---|---|
| CR5.1 | Builder: Status list uses the status endpoint, with the question for a live story; saves stop sending the status | ui | `completed` | Gap 1 reproduced first: autosave in a tab opened before publishing took the story off the website (public page 200, then 404). Now it stays live and that tab shows Active. Checked on test stories, deleted afterwards: cancel and confirm for Draft and Inactive, back to Active, a change while an edit waits and while a save runs (both arrive, one after the other), a failed change, new stories saved as Draft and as Inactive. |
| CR5.2 | Server: `PUT` ignores the status; `contentVersion` check on save, publish and image filing; 409 with name and time | server | `completed` | Until CR5.3 a save without the number is still accepted. The 409 and which answers a page may take the number from: [api.md](../api.md#a-story-that-changed-meanwhile). Added beyond the design: publish, status changes, image filing, clean-up and delete of one story wait for each other (`inOrder`), because the published copy and the image files cannot be covered by one database write. 8 new API tests, each protection also checked by removing it and seeing a test fail. Checked through the running API on a copy of "testing", deleted afterwards: save, stale save, status in a save on a live story, publish, stale publish, status change. Not checked: S3, and two different accounts outside the tests (CR5.6). |
| CR5.3 | Builder: send the number; the message with its two choices; autosave stops. Then the server requires the number | ui, server | `paused` | Check that a copy keeps all its images, also one the other person removed from the story. If it cannot, say which picture is missing. **Builder part done** (`5d50e5d`; code read by the manager, not tried in the browser by them). The server half is not begun. A copy keeps every picture that still exists; one the other person removed is deleted on their save unless the live copy or another story uses it, and the message then names it. Checked with two tabs on copies of "testing", deleted afterwards: stale autosave, manual save and publish; both choices, also when they fail; a copy with a removed picture, and one that the live copy still used; a running upload; several saves and a publish in one tab, with typing in between, and a status change elsewhere, without a warning. Another name, no name and an older date with a faked answer. Not checked: S3 (this server has no bucket set) and two real accounts (CR5.6). |
| CR5.4 | Server: `sessionVersion` in tokens; a password change returns a new token | server | `not-started` | API test: the old token is refused, the new one works, a token without the number works. |
| CR5.5 | Admin: each tab keeps its own sign-in, sign-out across tabs, keep the new token after a password change | ui | `not-started` | |
| CR5.6 | Full check with two sign-ins: the four gaps as described above, normal editing, publish, duplicate; `npm test`, build, docs | ui, manager | `not-started` | On a test story and test accounts, deleted afterwards. The owner agrees to the test accounts first. |

## Left to do

Every caller must send the number before the server requires it. In `web/` there is one save and
one publish call, both in `useStoryEditor.js`, and both send it.

### CR5.3, server half

- `PUT /api/stories/:id` and `POST /api/stories/:id/publish` require `contentVersion`
  (`updateStorySchema` and `publishSchema` in `validation/schemas.js`; `updateStory` and
  `tryPublish` in `storyService.js`). Without it: 400, and nothing changes.
- A builder tab opened before this update gets that 400, so its message must say what to do, e.g.
  "This page is out of date. Copy any text you have not saved, then reload the page."
- `server/scripts/demo/seed-demo.js` publishes without a body: send the number there too. Look for
  other callers in `server/`, `scripts/` and the tests.
- One new API test for the missing number on both endpoints. `api.md`, `data-model.md` and
  `testing.md` still say the number is optional.

### CR5.4, server

- `sessionVersion` on the account, written into its tokens (`signToken`); `requireAuth` refuses a
  token with another number. Missing counts as 0 on both sides.
- `changePassword` raises it in the same database write as the new password hash. The route
  returns `{ token }`, which ends when the old token would have ended, not later.
- A refused token: 401 with a clear message, e.g. "Your password was changed. Please sign in again."
- `create-admin.js` and the start-up admin only create accounts and never change a password, so
  they need nothing. A role or profile change must not sign anyone out.
- API tests: old token refused, new one works, remaining time kept, account and token without the
  number work, a wrong current password changes nothing, a second account is not affected.
- Remove "Sessions are not cut off when a password changes" from `known-issues.md`.
- Until CR5.5 the admin does not keep the new token, so whoever changes their password there has
  to sign in again.

### CR5.5, admin

- `tokenStore` (`web/src/admin/lib/api.js`): the tab's own token (`sessionStorage`) comes first.
  The remembered one (`localStorage`) is used only by a tab that has none, which then keeps it.
- Today `clear()` removes both and runs on every sign-in, sign-out and 401. It may remove the
  remembered token only when that belongs to the same account; otherwise one person's expired tab
  signs out the other.
- Signing out also signs out the other tabs of the same account in that browser
  (`AuthContext.jsx`).
- After a password change (`SettingsPage.jsx`) keep the new token where the old one was.
- Check with one account in two tabs first; two accounts come in CR5.6.

### CR5.6, full check

- Ask the owner for two test accounts, one admin and one editor; delete them afterwards.
- The four gaps from the table above, on a duplicate story: an old tab cannot unpublish; the
  message names the other person; both choices work; two people side by side in one browser; a
  password change signs out the other device and not this one.
- Normal work without warnings: editing, uploads, publish, status, duplicate.
- `npm test`, both builds, docs. The API has to run the new server code first (ask before
  restarting it).

Docs to update: `data-model.md`, `api.md`, `admin-editor.md`, `testing.md`, `known-issues.md`.

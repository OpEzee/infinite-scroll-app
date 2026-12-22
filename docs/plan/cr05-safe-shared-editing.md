# CR5. Safe when two people use the admin

Back to the [plan](plan.md#change-requests).

**Asked:** 2026-12-22, by the owner.
**Status:** `ongoing`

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
| CR5.3 | Builder: send the number; the message with its two choices; autosave stops. Then the server requires the number | ui, server | `started` | Check that a copy keeps all its images, also one the other person removed from the story. If it cannot, say which picture is missing. **Builder part done**, the server still has to require the number. A copy keeps every picture that still exists; one the other person removed is deleted on their save unless the live copy or another story uses it, and the message then names it. Checked with two tabs on copies of "testing", deleted afterwards: stale autosave, manual save and publish; both choices, also when they fail; a copy with a removed picture, and one that the live copy still used; a running upload; several saves and a publish in one tab, with typing in between, and a status change elsewhere, without a warning. Another name, no name and an older date with a faked answer. Not checked: S3 (this server has no bucket set) and two real accounts (CR5.6). |
| CR5.4 | Server: `sessionVersion` in tokens; a password change returns a new token | server | `not-started` | API test: the old token is refused, the new one works, a token without the number works. |
| CR5.5 | Admin: each tab keeps its own sign-in, sign-out across tabs, keep the new token after a password change | ui | `not-started` | |
| CR5.6 | Full check with two sign-ins: the four gaps as described above, normal editing, publish, duplicate; `npm test`, build, docs | ui, manager | `not-started` | On a test story and test accounts, deleted afterwards. The owner agrees to the test accounts first. |

Docs to update: `data-model.md`, `api.md`, `admin-editor.md`, `testing.md`, `known-issues.md`.

# Git Commit Rules

Follow these rules for every commit you create in this repository.

## 1. Authorship (mandatory)

- Commits must appear to be written entirely by the repository owner.
- **Never** add a `Co-Authored-By:` trailer (e.g. `Co-Authored-By: Claude ...`).
- **Never** add "Generated with Claude Code", robot emojis, links to claude.ai, or any other AI attribution, in commit messages or in PR titles/descriptions.
- **Never** change `git config user.name` / `user.email` or pass `--author`. Use the existing git identity as-is.

## 2. General style

- Write in the **imperative mood**: "Add login page", not "Added login page" or "Adds login page".
- Headings: start with a capital letter, no trailing period, **max ~50 characters**.
- Body lines: wrap at **72 characters**.
- Leave **one blank line** between the heading and the body.
- Explain **what** changed and **why**; the diff already shows *how*.
- Do not mention file-by-file trivia (formatting, imports) unless it is the point of the commit.

## 3. Single change → single-heading format

Use when the commit covers one logical change.

```
<Heading>

- <related detail>
- <related detail>
```

**Example**

```
Add password reset via email

- Generate a one-time token valid for 30 minutes
- Send reset link using the existing mail service
- Invalidate token after successful reset
```

## 4. Multiple changes → multi-heading format

Use when one commit contains several distinct changes.

1. Start with a **summary heading** that names the common theme (e.g. "Update user features", "Improve checkout flow").
2. Then **list every sub-heading** so the scope is visible at a glance.
3. Then, for **each sub-heading**, add a section with its related details.

```
<Summary heading>

Changes:
- <Sub-heading 1>
- <Sub-heading 2>
- <Sub-heading 3>

<Sub-heading 1>
- <detail>
- <detail>

<Sub-heading 2>
- <detail>

<Sub-heading 3>
- <detail>
```

**Example**

```
Update user account features

Changes:
- Add profile picture upload
- Fix email validation
- Improve settings page layout

Add profile picture upload
- Accept JPG and PNG up to 2 MB
- Resize images to 256x256 before saving

Fix email validation
- Reject addresses with trailing dots
- Show inline error instead of alert

Improve settings page layout
- Group options into Account and Privacy sections
- Make layout responsive on mobile
```

## 5. When to split instead

Prefer separate commits when changes are unrelated (e.g. a bug fix and a new feature). Use the multi-heading format only when the changes genuinely belong together or the user asks for a single commit.

## 6. Before committing

- Show the proposed commit message and wait for approval unless told to commit directly.
- Do not commit secrets, `.env` files, or build artifacts.
- Do not push unless explicitly asked.

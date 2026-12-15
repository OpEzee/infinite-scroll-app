# Planning Rules

How work is planned, tracked and changed in this repository. Every piece of work exists in the
plan before it is done, and the plan always says where things truly stand.

## 1. Principles

- **Plan first.** Work only on items that exist in the plan. Nothing is built that is not there.
- **Ask, then add, then do.** New work is described to the owner first. Only after the owner
  agrees is it added to the plan, and only then is it done.
- **The plan is never behind or ahead of reality.** The owner reads it to know where things
  stand, so every status is updated the moment it changes.
- **One item at a time**, in plan order unless the owner says otherwise.
- **Commit as you go.** Each finished, checked item is committed before the next one starts,
  with its status change in the same commit.
- **Ask, do not guess.** Anything the requirements leave open becomes a decision for the
  owner, recorded in the plan.

## 2. Folder layout

```
docs/
└── plan/
    ├── plan.md                         the main plan
    ├── cr01-<what-it-does>.md          one file per change request that needs one
    ├── cr02-<what-it-does>.md
    └── ...
```

- `plan.md` holds the original plan, the decisions, and the list of change requests.
- Each change request with more than one task, or a decision of its own, gets its own file.
- File names say what the change does: `cr04-page-flip.md`, `cr06-cover-turn.md`. The number
  keeps them in the order they were asked for.
- The main plan links to every change request file, and every change request file links back.

## 3. Numbering and statuses

**Numbering**

| Kind | Format | Example |
|---|---|---|
| Phase | `N` | `5` |
| Sub-plan | `N.N` | `5.2` |
| Task | `N.N.N` | `5.2.3` |
| Change request | `CRn` | `CR4` |
| Change request task | `CRn.n` | `CR4.2` |
| Decision | `Dn` | `D12` |

**Statuses**, always written in backticks:

| Status | Meaning |
|---|---|
| `not-started` | Nothing done yet. |
| `started` | A task being worked on now. |
| `ongoing` | A phase, sub-plan or change request with some tasks done or started and some left. |
| `paused` | Begun, then put on hold. The reason is in the Notes column. |
| `completed` | Finished and checked. |

**Rules for keeping it true**

- A task moves to `started` when work begins and to `completed` only after it is checked.
- A parent is `completed` only when all its children are.
- A `paused` item always says why, and what it waits for.
- A change request's status is kept in both places, its own file and its row in the main plan,
  and both are updated in the same commit.
- The status change is committed together with the work it describes.

## 4. Where work goes

| Kind of work | Where it goes |
|---|---|
| Part of the original scope | A phase, sub-plan or task in `plan.md`. |
| A fault found while doing a planned item | That item's Notes. It is part of finishing the item. |
| A change or correction the owner asks for after review | A row in the **Change requests** table of `plan.md`. If it has more than one task or needs a decision, also its own `crNN-<what-it-does>.md` file. |
| An open question the requirements do not answer | A row in the **Decisions** table, asked to the owner. |
| Something waiting on the owner or a third party | A row in the **Waiting on** table, pointing at the item it unblocks. |

Never add a correction as a new item inside an unrelated phase (for example under "Verification
and release"). A correction is a change request.

## 5. Workflow

1. **Propose.** Describe the work to the owner: what changes, where, and the tasks. For anything
   visual or behavioural that is hard to describe, show a sketch or storyboard.
2. **Write the plan.** Add the change request row (and file) with status `not-started`, marked
   *waiting for approval*. Nothing is built yet.
3. **Approval.** When the owner approves, set the change request to `ongoing`, record any
   decisions it settles, and commit the plan on its own.
4. **Work task by task.** Set the task to `started`, build it, check it, set it to `completed`
   with a note of what was checked, and commit the work and the status together.
5. **Pause honestly.** If a task cannot be finished here (it needs real devices, an answer, a
   file from someone else), set it to `paused`, say what it waits for, and add it to the
   matching waiting item.
6. **Adjust.** If the result does not satisfy the owner, update the plan first, then the work.

## 6. `plan.md` template

```markdown
# Plan

The main plan for <project>. Development follows this file and the change requests linked from
it, and every item's status is kept true as work happens.

Changes and corrections the owner asks for after review are change requests: each is listed in
[Change requests](#change-requests) below, with its own file in this folder when it needs one.

**Last updated:** <YYYY-MM-DD>
**Now:** <the item being worked on, or what is waiting and why>

## How to read this

Numbering: `1` is a phase, `1.1` a sub-plan, `1.1.1` a task. Change requests are numbered
`CR1`, `CR2`…, and their tasks `CR1.1`, `CR1.2`….

| Status | Meaning |
|---|---|
| `not-started` | Nothing done yet. |
| `started` | A task that is being worked on now. |
| `ongoing` | A phase or sub-plan with some tasks done or started and some left. |
| `paused` | Begun, then put on hold. The reason is in the Notes column. |
| `completed` | Finished and checked. |

Rules for keeping it true:

- A task moves to `started` when work begins and to `completed` only after it is checked.
- A parent is `completed` only when all its children are.
- The status change is committed together with the work it describes.
- New work is first proposed to the owner. Only after the owner agrees is it added here, and
  only then is it done.

Where work goes:

| Kind of work | Where it goes |
|---|---|
| A fault found while doing a planned item | That item's notes here. |
| A change or correction the owner asks for | A row in [Change requests](#change-requests); its own file `crNN-<what-it-does>.md` if it has more than one task or needs a decision. |

## Overview

| No. | Phase | Status |
|---|---|---|
| 0 | <Phase name> | `not-started` |
| 1 | <Phase name> | `not-started` |

## Change requests

| No. | Change request | File | Asked | Status |
|---|---|---|---|---|
| CR1 | <What it does> | [cr01-<name>.md](cr01-<name>.md) | <YYYY-MM-DD> | `not-started` |

## Decisions

| No. | Question | Answer | Status |
|---|---|---|---|
| D1 | <What the requirements leave open> | <The owner's answer> | `decided` |

## Waiting on the owner or others

| Item | Affects |
|---|---|
| <What is missing> | <Item number> |

## 0. <Phase name> — `not-started`

| No. | Item | Status | Notes |
|---|---|---|---|
| 0.1 | <Sub-plan> | `not-started` | |
| 0.1.1 | <Task> | `not-started` | |
```

## 7. Change request template (`crNN-<what-it-does>.md`)

```markdown
# CR<n> <What it does>

A change request in the [main plan](plan.md#change-requests). Statuses and rules as in the
main plan's [How to read this](plan.md#how-to-read-this).

**Asked:** <YYYY-MM-DD>, by the owner.
**Status:** `not-started`, waiting for the owner's approval of this plan.

## What the owner asked

<The request in plain words, close to how the owner said it. Numbered if it has several parts.>

## What happens today

<What was found, with its cause, so the change is understood before it is made.>

## What will change

<How it will look or behave afterwards. What stays unchanged. Any consequence the owner should
know about.>

## Decisions

<Questions this change raises and the owner's answers, recorded also as Dn in plan.md.>

## Tasks

| No. | Item | Status | Notes |
|---|---|---|---|
| CR<n>.1 | <Task> | `not-started` | |
| CR<n>.2 | <Task> | `not-started` | |
| CR<n>.3 | Check it: <what will be checked> | `not-started` | |
```

When approved, the status line becomes:
`**Status:** `ongoing`. Approved by the owner on <YYYY-MM-DD>.`

## 8. Notes column

A `completed` item's Notes say **what was checked and how**, not only that it is done:

> Checked with real mouse and touch input: the page is held part-turned while dragged, falls
> back if let go early, completes past half way.

A `paused` item's Notes say **what it waits for**:

> Paused: real phones (iOS Safari, Android Chrome), which this machine does not have.

## 9. Commits and the plan

Commits follow `docs/commit.md`. In addition:

- Commit each finished, checked item before starting the next.
- The item's status change goes in the **same commit** as the work. For a change request,
  update its own file and its row in `plan.md` in that commit.
- Approving a plan (a new change request, a new decision) is committed on its own, before work
  starts.
- End the commit body with the plan number:

  ```
  Plan: 5.3
  Plan: CR4.2
  Plan: CR4.5, CR4        (the last task, completing its parent)
  ```

## 10. Rules for the AI assistant

Add this to the project's `CLAUDE.md` (or the assistant's instructions):

```markdown
## Planning

At the start of every session read `docs/plan/plan.md` down to the first phase section (Now,
Overview, Change requests, Decisions, Waiting on), and the files of change requests that are not
completed. Do not read the phase sections below that, or the files of completed change requests,
unless the task needs them. Before working in the area of a completed change request, read its file too. If the
owner says "full context", read the whole plan and every change request.

1. Work only on items that exist in `docs/plan/plan.md` or in a change request linked from it.
   If something new is needed, describe it to the owner and ask first. Only after the owner
   agrees, add it to the plan, and only then do it.
   - A fault found while doing a planned item belongs to that item's notes.
   - A change or correction the owner asks for is a change request: a row in the main plan's
     "Change requests" table and, if it has more than one task or needs a decision, its own
     file `docs/plan/crNN-<what-it-does>.md`, linked from that row and linking back.
2. Keep the status true. Set an item to `started` when work begins and to `completed` only
   when it is finished and checked. Update parents too, and a change request's row together
   with its own file.
3. One plan item at a time, in plan order unless the owner says otherwise.
4. Commit each finished, checked item before starting the next, following `docs/commit.md`.
   Never push unless asked.
5. Ask, do not guess. Open questions go in the "Decisions" table.
6. When the owner asks for a plan, write it and wait for approval. Do not start the work.
```

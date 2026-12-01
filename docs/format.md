# The `.board.md` format

This is the normative, human-readable reference for the Boardy board format (version 1). Where this page and the change spec disagree, the spec wins; report the disagreement rather than guessing. Diagnostic codes are listed in [diagnostics.md](diagnostics.md).

Keywords MUST, SHOULD and MAY are used in their usual sense.

## 1. File identification and versioning

- A board is a UTF-8 markdown file whose name ends in `.board.md`.
- It MUST start with YAML frontmatter, delimited by `---` lines, that contains `boardy: <major version>`.
- The only supported major version is `1`. Any other value is `BD002 unsupported-version` and yields no tasks.
- A file with no frontmatter, or whose opening `---` is never closed, is `BD001 missing-frontmatter` at line 1 and yields no tasks.
- Line endings may be LF or CRLF. A missing final newline is allowed.

```markdown
---

boardy: 1
title: Plan
---
```

## 2. Frontmatter

| Key         | Required | Type     | Default                 | Meaning                                                                                |
| ----------- | -------- | -------- | ----------------------- | -------------------------------------------------------------------------------------- |
| `boardy`    | yes      | integer  | none                    | Major format version. Must be `1`.                                                     |
| `title`     | yes      | string   | none                    | Board title.                                                                           |
| `columns`   | no       | list     | default set (section 3) | Ordered columns with semantic kinds.                                                   |
| `agents`    | no       | map      | empty                   | Agent registry (section 4).                                                            |
| `lease`     | no       | duration | `30m`                   | Default lease duration, e.g. `30m`, `2h`. Invalid values are `BD043 invalid-duration`. |
| `id_prefix` | no       | string   | `T`                     | Prefix for generated task ids (section 6).                                             |

Rules:

- Unknown keys are preserved byte-for-byte and reported as `BD101 unknown-key` (warning).
- Keys prefixed `x-` are extension keys. They are preserved and never warned about, e.g. `x-orchestrator: claude`.
- A malformed frontmatter YAML document is `BD003 invalid-frontmatter`. The tasks in the body are still parsed.

## 3. Columns and kinds

`columns` is an ordered list of entries `{ id, kind, name?, wip? }`:

- `id` MUST match `[a-z][a-z0-9-]*` and be unique. Otherwise `BD011 invalid-column-id` or `BD012 duplicate-column-id`. An invalid-id column is ignored.
- `kind` MUST be one of `backlog`, `ready`, `active`, `review`, `done`, `cancelled`. Otherwise `BD010 invalid-column-kind`.
- `name` is an optional display label.
- `wip` is an optional positive integer work-in-progress limit. Exceeding it is `BD111 wip-exceeded` (warning).

Kinds drive derived state (section 9): `done` and `cancelled` mean finished; `ready` and `backlog` mean the task can be picked up; `active` means work is in progress and a task there SHOULD have an agent (`BD112`).

When `columns` is omitted, the default set is used:

| Column id   | Kind        |
| ----------- | ----------- |
| `backlog`   | `backlog`   |
| `ready`     | `ready`     |
| `doing`     | `active`    |
| `review`    | `review`    |
| `done`      | `done`      |
| `cancelled` | `cancelled` |

Custom example:

```yaml
columns:
  - { id: todo, kind: backlog, name: To Do }
  - { id: wip, kind: active, wip: 2 }
  - { id: shipped, kind: done }
```

A task's `status` MUST be a column id on this board, not a kind name.

## 4. Agent registry

`agents` is an optional map from agent id to `{ model?, role?, name?, tokens? }`.

- Agent ids MUST match `[a-z0-9][a-z0-9_-]*`. Otherwise `BD013 invalid-agent-id`.
- `tokens` is an optional count of tokens the agent has spent: a non-negative whole number no larger than 9007199254740991. Anything else, including negatives, fractions and quoted numbers, is `BD044 invalid-token-count` (error). A missing `tokens` means no usage is recorded. The board never sets it for you; the orchestrator records it with `boardy agent usage`.
- When the registry is non-empty, any task `agent` not in it is `BD110 unknown-agent` (warning).

```yaml
agents:
  backend-1: { model: sonnet, role: backend, name: Backend One, tokens: 1834221 }
  reviewer: { model: opus, role: review }
```

### Editing the registry

The CLI (`boardy agent add|remove`, and the core `setAgent`/`removeAgent` mutations) edits the registry with these guarantees:

- **Only the `agents` lines change.** Every other frontmatter line, every task line and every comment outside the map stays byte-identical. The frontmatter is not re-serialised.
- **Supported forms.** The `agents` value may be:
  - a block map with flow values, such as `backend-1: { model: sonnet }` under `agents:`;
  - a block map with block values, such as `backend-1:` followed by indented `model:` lines;
  - a single-line flow map, such as `agents: { backend-1: { model: sonnet } }`.

  A flow-style map that spans several lines is refused.
- **Anchors and aliases are refused.** An `&anchor` or `*alias` anywhere in `agents` fails the edit with `unsupported-yaml`, and the board is unchanged.
- **Ids are validated first.** An id that does not match `[a-z0-9][a-z0-9_-]*` fails with `invalid-agent-id` before anything is read or written.
- **Re-parse check.** After the edit the frontmatter is parsed again and the result must match the intended registry. If it does not, the edit is rejected with `unsupported-yaml` and nothing is written.
- **New entries** are written as one line in the form `<id>: { model: …, role: …, name: …, tokens: … }`, with the fields in that order and empty fields omitted. An existing entry is replaced in full, not merged, with one exception: `tokens` is preserved. An update that does not pass a token count keeps the stored value, so re-registering an agent never resets its usage.
- **Missing registry.** If the frontmatter has no `agents` key, an `agents:` block with the new entry is inserted before the closing `---`.

Edits never touch task `agent` values. Removing an agent that a task still references leaves that task's `agent` in place, and [BD110](diagnostics.md#bd110-unknown-agent) reports it.

## 5. Task headings and ids

- A task starts with a level-3 heading: `### <ID> <title>`.
- `<ID>` MUST match `[A-Za-z][A-Za-z0-9]*-[0-9]+` and MUST be unique on the board. A repeated id is `BD030 duplicate-id`, reported on the second occurrence.
- A task extends until the next level-2 or level-3 heading, or the end of the file.
- Level-1 and level-2 headings carry no task meaning. They are preserved as text. A `## Sprint 1` heading does not put tasks into a sprint.
- A level-3 heading without an id, such as `### Notes`, is `BD102 heading-not-task` (warning). It is kept as body text of the preceding section.
- Fenced code blocks (``` or ~~~) are opaque. A `### T-1` line inside a fence is not a heading.

```markdown
### T-003 Implement JWT refresh

status: doing
```

## 6. ID generation

Adding a task without an explicit id uses `id_prefix` plus one more than the highest existing numeric suffix for that prefix.

- The new task is appended at the end of the file.
- Zero-padding is preserved: if the highest existing id is zero-padded, the new id keeps that digit width. `T-012` becomes `T-013`.
- An unpadded id is never padded: `T-9` becomes `T-10`.
- A new id never shrinks the width of an existing one.

## 7. Field block

The lines directly after a task heading, up to the first blank line, form the field block. Each line is `key: value`.

- Keys MUST match `[a-z][a-z0-9_-]*`. Keys are case-sensitive: `Status:` is `BD042 malformed-field` with a "did you mean `status`?" hint.
- A malformed field line is `BD042 malformed-field`.
- Unknown keys are preserved and not warned about.

Recognised fields:

| Field      | Required | Value                                                                                                                              |
| ---------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `status`   | yes      | A column id on this board. Missing is `BD020 missing-status` at the heading. Unknown is `BD021 unknown-status`, listing valid ids. |
| `agent`    | no       | An agent id.                                                                                                                       |
| `lease`    | no       | ISO-8601 UTC timestamp, e.g. `2026-11-30T21:34:00Z`. Malformed is `BD040 invalid-timestamp`.                                       |
| `depends`  | no       | Comma-separated task ids, e.g. `T-001, T-002`. Split and trimmed.                                                                  |
| `group`    | no       | Free-text group label, e.g. `auth`.                                                                                                |
| `priority` | no       | One of `low`, `medium`, `high`, `urgent`. Otherwise `BD041 invalid-priority`.                                                      |
| `tags`     | no       | Comma-separated labels. Split and trimmed.                                                                                         |
| `created`  | no       | ISO-8601 UTC timestamp. `BD040` if malformed.                                                                                      |
| `updated`  | no       | ISO-8601 UTC timestamp. `BD040` if malformed.                                                                                      |

A `lease` without an `agent` is `BD113 orphan-lease` (warning). An `active` task without an `agent` is `BD112 active-unassigned` (warning).

## 8. Body, Acceptance and Log

After the field block, the body is free markdown. Two sections are interpreted:

**Acceptance** begins at a line that is exactly `Acceptance:`. It is a checklist of items:

```markdown
Acceptance:

- [ ] Replay detection
- [x] Rotation implemented
```

Progress is the count of `[x]` items out of all items.

**Log** begins at a line that is exactly `Log:`. Each entry has the form:

```markdown
Log:

- 2026-11-30T21:04:00Z backend-1: claimed
```

The timestamp is ISO-8601 UTC and the agent id is followed by a colon. A malformed entry, such as `- yesterday: did stuff`, is `BD103 malformed-log-entry` (warning) and its line is preserved.

Each section ends at the first line that is not a list item or a continuation of one. Other body text is free-form.

## 9. Dependencies

- `depends` lists the ids of tasks that must finish first.
- A task is unblocked only when every dependency is in a column of kind `done`.
- A dependency on a task in a `cancelled` column is NOT satisfied. The dependent task is blocked.
- A dependency on a nonexistent id is `BD031 unknown-dependency`.
- A cycle, including a self-dependency, is `BD032 dependency-cycle`, with the cycle path in the message.
- A dependency on a cancelled task is also reported as `BD114 cancelled-dependency` (warning).

## 10. Derived states

Every tool computes the same derived state for each task at a given time `now`. `now` is always injected; nothing reads a global clock. The first matching rule wins:

| Precedence | Condition                                            | Derived state |
| ---------- | ---------------------------------------------------- | ------------- |
| 1          | Column kind is `done` or `cancelled`                 | `done`        |
| 2          | Task has an `agent` and a `lease` earlier than `now` | `stale`       |
| 3          | Task has an `agent`                                  | `claimed`     |
| 4          | Any `depends` entry is unsatisfied                   | `blocked`     |
| 5          | Column kind is `backlog` or `ready`                  | `ready`       |
| 6          | None of the above                                    | `idle`        |

Notes:

- A claimed task with a missing or unparseable `lease` is `claimed`, never `stale`.
- A task whose `status` is unknown has no column kind. It cannot be `done` or `ready`, but the claim and dependency rules still apply.

## 11. Round-trip and minimal-diff guarantees

- **Lossless round-trip.** Parsing and then serializing an unmodified document reproduces it byte-for-byte. This covers unknown keys, comments, blank lines, trailing whitespace, LF or CRLF line endings, and a missing final newline.
- **Minimal diffs.** Mutations change only the lines they semantically affect. A status change touches exactly one line. Appending a log entry adds a `Log:` section and entry only to that task. Adding a task appends it at end of file. All other lines are preserved byte-for-byte.

Agents and tools SHOULD edit with these mutations, or by hand with the same discipline, so that reviews show one-line changes.

## 12. Diagnostics

Every problem is reported with a stable code, a severity, and a 1-based line and column. Codes BD001–BD099 are errors. Codes BD100–BD199 are warnings. Validation does not stop at the first error: one bad task never hides the others. See [diagnostics.md](diagnostics.md) for every code, its meaning, an example and the fix.

## 13. Transition log vocabulary and history

Some Log messages record state transitions. Tools read them to reconstruct a board's history, which the graph replay uses. The vocabulary is fixed. The CLI writes these messages, and hand-written lines use the same text.

The transition messages are exactly:

| Log message                        | Meaning                                         |
| ---------------------------------- | ----------------------------------------------- |
| `added by <agent>`                 | The task was created by `<agent>`.              |
| `claimed`                          | `<agent>` claimed the task.                     |
| `claimed (reclaimed from <agent>)` | `<agent>` took over a claim from another agent. |
| `sent to review`                   | The task moved to a review column.              |
| `done`                             | The task was completed.                         |
| `moved to <column-id>`             | The task moved to the named column.             |
| `released`                         | The claim was released.                         |

Rules:

- Matching is exact and case-sensitive. `Done` and `done.` are not transitions.
- The `<agent>` and `<column-id>` placeholders are single tokens with no spaces.
- Any other Log message is narration, such as `heartbeat`, `red: tests fail` or `checked acceptance item 2`. Narration never changes reconstructed state.
- A hand-written line in one of the forms above, such as `- 2026-11-30T21:10:00Z a: claimed`, counts as a transition. It is not distinguished from a line the CLI wrote.

Events are ordered as follows:

1. By timestamp.
2. Within equal timestamps, dependency-first: a task's events come after those of the tasks it depends on. Dependency edges that are part of a cycle are ignored.
3. Then by Log line order within the task.
4. Then by file order of the tasks.

A task with no transition events has **unknown history**. This is the case for a task with no Log section, or one whose Log holds only narration. Replay treats every task with unknown history as done from the start, and labels it "finished before history began". Such a task is not "not started". A task with at least one transition event always has known history.

## Agent cheat-sheet

Use this block when editing a board by hand. Follow it exactly.

```text
BOARD FILE
  Starts with frontmatter. Required keys: boardy: 1 and title: <text>.
  Optional: columns, agents, lease (default 30m), id_prefix (default T).
  Keys are lowercase. Unknown keys are preserved. Use x-<name> for extension keys.

TASK
  ### <ID> <title>           ID = letters-digits, e.g. T-013. Unique on the board.
  status: <column-id>        REQUIRED. A column id from the board, lowercase.
  agent: <agent-id>
  lease: <ISO-8601 UTC>      e.g. 2026-11-30T21:34:00Z
  depends: T-001, T-002      comma-separated ids
  group: <label>
  priority: low|medium|high|urgent
  tags: api, security        comma-separated
  created: <ISO-8601 UTC>
  updated: <ISO-8601 UTC>
  (field block = lines right after the heading, ending at the first blank line)

  <blank line>
  Free-form body text.

  Acceptance:
  - [ ] item not yet done
  - [x] item done

  Log:
  - <ISO-8601 UTC> <agent-id>: <message>

SECTIONS
  ## <anything>               does NOT change tasks. Tasks continue until next ## or ###.

NEW TASK
  Use the next id: highest existing number for the prefix + 1, same digit width.
  Append it at the end of the file.

COMMON MISTAKES
  WRONG: Status: Doing         RIGHT: status: doing     (keys are lowercase)
  WRONG: status: Doing         RIGHT: status: doing     (value is a column id, lowercase)
  WRONG: status: in progress   RIGHT: a real column id, e.g. status: doing
  WRONG: status: active        RIGHT: a column id; "active" is a kind, not an id
  WRONG: blank line inside the field block  -> later fields become body text
  WRONG: depends: T-1 when T-1 does not exist  -> BD031
  WRONG: reusing an id         -> BD030. Pick the next free id.
  WRONG: ### Notes or ### Sprint 1 used as a task  -> BD102. Use ## for sections.
  WRONG: lease: tomorrow, lease: 2026-11-30 21:34  -> BD040. Use 2026-11-30T21:34:00Z.
  WRONG: priority: p1          RIGHT: low, medium, high or urgent
  WRONG: - [X] item            RIGHT: - [x] item
  WRONG: Log line without ISO timestamp -> BD103
  WRONG: agent: Backend 1      RIGHT: agent: backend-1 (must be in agents, if agents is set)
  WRONG: changing other tasks' lines when only one status changes
                               RIGHT: change only that task's status line

BEFORE FINISHING
  Re-check that every status is a column id, every depends id exists,
  and every timestamp ends in Z. Run the validator and fix every error.
```

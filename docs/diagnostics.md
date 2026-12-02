# Diagnostics

Every problem Boardy reports has a stable code (`BDnnn`), a kebab-case name, a severity and a
source position. Codes BD001-BD099 are errors and BD100-BD199 are warnings. Codes are never
reused for a different meaning.

Each example is a complete `.board.md` document that triggers the code it is listed under.
Diagnostics are reported at the line and column shown in the message.

<a id="bd001"></a>

## BD001 missing-frontmatter

**Severity:** error

**Meaning:** The document does not start with a frontmatter block. A board must begin with a
`---` line, YAML containing `boardy: 1`, and a closing `---` line. No tasks are read from a
document that fails this check.

**Example:**

```markdown
# Plan

### T-001 First

status: ready
```

**Fix:** Add the frontmatter block as the first lines of the file:

```markdown
---

boardy: 1
title: Plan
---
```

<a id="bd002"></a>

## BD002 unsupported-version

**Severity:** error

**Meaning:** The `boardy` key names a format version this tool does not support, or the key is
missing. The only supported major version is 1. No tasks are read from such a document.

**Example:**

```markdown
---

boardy: 2
title: Plan
---
```

**Fix:** Set `boardy: 1`. If the file was written for a newer format, upgrade the tooling
instead of editing the version by hand.

<a id="bd003"></a>

## BD003 invalid-frontmatter

**Severity:** error

**Meaning:** The frontmatter is not valid YAML, is not a mapping, or has a `columns` value that
is not a list.

**Example:**

```markdown
---

boardy: 1
title: [Plan
---
```

**Fix:** Correct the YAML at the reported line. Quote strings that contain `[`, `]`, `:` or
`#`, and make `columns` a list of entries.

<a id="bd010"></a>

## BD010 invalid-column-kind

**Severity:** error

**Meaning:** A column entry declares a `kind` that is not one of the six fixed kinds. The column
is dropped from the model.

**Example:**

```markdown
---

boardy: 1
title: Plan
columns:

- { id: todo, kind: later }

---
```

**Fix:** Use one of `backlog`, `ready`, `active`, `review`, `done` or `cancelled`.

<a id="bd011"></a>

## BD011 invalid-column-id

**Severity:** error

**Meaning:** A column `id` does not match `[a-z][a-z0-9-]*`, or the entry has no `id`. The
column is dropped from the model.

**Example:**

```markdown
---

boardy: 1
title: Plan
columns:

- { id: Todo, kind: backlog }

---
```

**Fix:** Use a lowercase id that starts with a letter, such as `todo`.

<a id="bd012"></a>

## BD012 duplicate-column-id

**Severity:** error

**Meaning:** Two column entries share the same `id`. The second is dropped from the model.

**Example:**

```markdown
---

boardy: 1
title: Plan
columns:

- { id: todo, kind: backlog }
- { id: todo, kind: ready }

---
```

**Fix:** Give each column a unique id, or remove the duplicate entry.

<a id="bd013"></a>

## BD013 invalid-agent-id

**Severity:** error

**Meaning:** A key in the `agents` registry does not match `[a-z0-9][a-z0-9_-]*`.

**Example:**

```markdown
---

boardy: 1
title: Plan
agents:
Backend_1:
role: backend
---
```

**Fix:** Rename the agent to lowercase letters, digits, `-` or `_`, such as `backend-1`, and
update every task `agent` value that refers to it.

<a id="bd020"></a>

## BD020 missing-status

**Severity:** error

**Meaning:** A task has no `status` field. The task is still parsed, but it has no column.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-001 First

priority: high
```

**Fix:** Add a `status: <column id>` line to the task's field block, such as `status: ready`.

<a id="bd021"></a>

## BD021 unknown-status

**Severity:** error

**Meaning:** A task's `status` is not the id of any column. The message lists the valid ids.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-001 First

status: stuck
```

**Fix:** Use one of the listed column ids, such as `ready`, or add the column to `columns`.

<a id="bd030"></a>

## BD030 duplicate-id

**Severity:** error

**Meaning:** Two task headings use the same task ID. The message names the line of the first
definition. Dependencies resolve to the first task with that ID.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-004 First

status: ready

### T-004 Again

status: ready
```

**Fix:** Give the second task a new ID, and update any `depends` entries that should point to it.

<a id="bd031"></a>

## BD031 unknown-dependency

**Severity:** error

**Meaning:** A `depends` entry names a task ID that does not exist in the board.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-002 Second

status: ready
depends: T-099
```

**Fix:** Correct the ID to an existing task, or remove the entry.

<a id="bd032"></a>

## BD032 dependency-cycle

**Severity:** error

**Meaning:** Tasks depend on each other in a loop. A task that depends on itself is also a
cycle. The message shows the path, such as `T-001 → T-002 → T-001`.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-001 First

status: ready
depends: T-002

### T-002 Second

status: ready
depends: T-001
```

**Fix:** Remove one of the `depends` entries that closes the loop.

<a id="bd040"></a>

## BD040 invalid-timestamp

**Severity:** error

**Meaning:** A `lease`, `created` or `updated` value is not a real ISO-8601 UTC instant.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-001 First

status: doing
agent: backend-1
lease: tomorrow
```

**Fix:** Write the timestamp in UTC, such as `2026-11-30T21:04:00Z`.

<a id="bd041"></a>

## BD041 invalid-priority

**Severity:** error

**Meaning:** A task's `priority` is not one of the four allowed values.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-001 First

status: ready
priority: p1
```

**Fix:** Use `low`, `medium`, `high` or `urgent`.

<a id="bd042"></a>

## BD042 malformed-field

**Severity:** error

**Meaning:** A line in a task's field block is not `key: value`. The usual causes are a missing
colon, or a key that is not lowercase. When the text is close to a known key, the message
suggests it.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-001 First

status ready
```

**Fix:** Write the line as `key: value` with a lowercase key, such as `status: ready`. Text that
is not a field belongs in the body, after a blank line.

<a id="bd043"></a>

## BD043 invalid-duration

**Severity:** error

**Meaning:** The frontmatter `lease` value is not a positive whole number followed by `m` or
`h`. A bare number is not accepted.

**Example:**

```markdown
---

boardy: 1
title: Plan
lease: 30
---
```

**Fix:** Add a unit, such as `lease: 30m` or `lease: 2h`.

<a id="bd101"></a>

## BD101 unknown-key

**Severity:** warning

**Meaning:** The frontmatter has a key that Boardy does not define. The key is kept, but it is
reported so that typos are noticed.

**Example:**

```markdown
---

boardy: 1
title: Plan
owner: ana
---
```

**Fix:** Rename the key with an `x-` prefix, such as `x-owner`, to mark it as an extension. The
prefix keeps the key without a warning.

<a id="bd102"></a>

## BD102 heading-not-task

**Severity:** warning

**Meaning:** A level-3 heading has no task ID, so it is not a task. Its content is not part of
the board model.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### Notes

Some notes.
```

**Fix:** Give the heading a task ID, as in `### T-001 Notes`, or use a level-2 heading (`##`)
for a section.

<a id="bd103"></a>

## BD103 malformed-log-entry

**Severity:** warning

**Meaning:** An item in a task's `Log:` list does not match `- <timestamp> <agent>: <message>`.
The line stays in the document but is not read as a log entry.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-001 First

status: doing
agent: backend-1

Log:

- started work
```

**Fix:** Write the entry as `- <ISO-8601 UTC timestamp> <agent-id>: <message>`, such as
`- 2026-11-30T21:04:00Z backend-1: claimed`.

<a id="bd110"></a>

## BD110 unknown-agent

**Severity:** warning

**Meaning:** A task's `agent` is not in the `agents` registry. The check only runs when the
registry is not empty.

**Example:**

```markdown
---

boardy: 1
title: Plan
agents:
backend-1:
role: backend
---

### T-001 First

status: ready
agent: ana
```

**Fix:** Add the agent to the `agents` registry, or correct the `agent` value to a registered
id.

<a id="bd111"></a>

## BD111 wip-exceeded

**Severity:** warning

**Meaning:** A column has more tasks than its `wip` limit. The warning is reported on the
column's definition line.

**Example:**

```markdown
---

boardy: 1
title: Plan
columns:

- { id: todo, kind: backlog }
- { id: doing, kind: active, wip: 1 }
- { id: done, kind: done }

---

### T-001 First

status: doing
agent: backend-1

### T-002 Second

status: doing
agent: backend-1
```

**Fix:** Move a task out of the column, or raise its `wip` limit.

<a id="bd112"></a>

## BD112 active-unassigned

**Severity:** warning

**Meaning:** A task is in a column of kind `active` but has no `agent`, so nobody is working on
it.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-001 First

status: doing
```

**Fix:** Add an `agent` field naming who is working on the task, or move the task to a column
that is not `active`.

<a id="bd113"></a>

## BD113 orphan-lease

**Severity:** warning

**Meaning:** A task has a `lease` but no `agent`. A lease only means something when an agent
holds it.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-001 First

status: ready
lease: 2026-11-30T21:04:00Z
```

**Fix:** Add the `agent` that holds the lease, or remove the `lease` field.

<a id="bd114"></a>

## BD114 cancelled-dependency

**Severity:** warning

**Meaning:** A task depends on a task whose column is of kind `cancelled`. The dependency can
never be satisfied.

**Example:**

```markdown
---

boardy: 1
title: Plan
---

### T-001 First

status: cancelled

### T-002 Second

status: ready
depends: T-001
```

**Fix:** Remove the dependency, or replace the cancelled task with one that will be completed.

<a id="bd044"></a>

## BD044 invalid-token-count

**Severity:** error

**Meaning:** An agent registry entry has a `tokens` value that is not a non-negative whole
number no larger than 9007199254740991. Negative numbers, fractions, text and quoted numbers
are all rejected. The error is reported at the agent's entry line.

**Example:**

```markdown
---

boardy: 1
title: Plan
agents: { haiku-1: { tokens: -5 } }
---
```

**Fix:** Write the count as a whole number, such as `tokens: 1834221`, or remove the key.

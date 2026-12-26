---
name: finish-change
description: The last look at a change before calling it done. Use when code is written and before saying it works, committing, or handing it over for review, and when asked to review a diff.
---

# Finish a change

## 1. Read the whole diff

`git status` and `git diff`, new files included. Take out:

- what was not asked for, and formatting of lines you did not change;
- debug logs, dead code, exports and texts nobody uses any more;
- `any`, `as` and `!` that only silence the compiler;
- a helper with one caller, or one that repeats something that exists:
  search once more, now that you know what it does.

## 2. Check the other half

A change is often in two places. Did the second one move too?

| Changed | Also |
|---|---|
| A route | Its row in the API table of `README.md`, its test |
| What a route answers | The types in `ui/admin/src/lib/types.ts` or in the hook that reads it <!-- if admin --> |
| What a route answers | `src/services/api.ts` of the app. Versions already installed still call it: add fields, do not rename or remove them <!-- if server fullApp --> |
| A text | The same key in every language: {{LOCALE_LIST}} <!-- if !mcpOnly --> |
| A variable of `.env` | `.env.sample`, and the schema that reads it |
| A port, a host, a process | The `production` skill <!-- if deploy --> |
| What the app does | The store listings and [STORE.md](../../../STORE.md) <!-- if storeKit --> |
| Something a person would notice | A line under `[Unreleased]` in `CHANGELOG.md` |

Then look where a search does not reach: a stored value, a column, the
JSON another program reads, a package that behaves otherwise in this
version, code that runs later. Most changes are safe because of one
fact. Name it, and prove it by running the real code, not by
explaining. When you could not, the reply says that it is not proven.

## 3. Run the checks

The commands under "Before finishing" in
[AGENTS.md](../../../AGENTS.md), in each package you touched. Never
turn a rule or a test off to get through: fix what it found.

## 4. See it work

Types and lint say that it compiles, not that it works. Do what a
person would do: make the request, open the page, tap the screen, call
the tool. Try the empty, the wrong and the forbidden case too.

## 5. Say what is true

The reply says what changed, what you ran and what came out. What you
did not run or could not see, say it in those words. Commit when asked,
as "Commits and releases" in `AGENTS.md` says.

# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

Rules for coding agents and people. How it works, its commands, its
API and how to change it is in [README.md](./README.md), and the rules
of each kind of work are in its [skill](#skills). `CLAUDE.md` only
imports this file.

A local web app in one npm package. One person uses it, on their own
computer, so there is no login and there are no accounts. Don't add
them unless asked. What protects the data is that every process listens
only on `127.0.0.1`: never open one to the network.

## Three rules before any other

- **No comments in code.** Lint refuses them. What a line cannot say
  goes in a name or in the commit body.
- **No em dash, no en dash,** in code, texts or docs, and no hyphen
  joining two parts of a sentence. Lint refuses the two characters
  (`local/no-dashes`): write a comma, a colon or a new sentence.
- **Markdown is `README.md`, `CHANGELOG.md`, `ROADMAP.md`,
  `AGENTS.md`, `CLAUDE.md` and the `SKILL.md` of each skill.**
  Never create another, and never write documentation unless the owner
  asks: say it in the reply or in the commit.

## Skills

What only some tasks need is in `.agents/skills/<name>/SKILL.md`. Open
the ones of your task before the first edit, and no other: they are
rules, as these are.

| Before you | Read |
|---|---|
| Write a function, a component, a file, or refactor | [simple-code](./.agents/skills/simple-code/SKILL.md) |
| Change the server, the database, a page or the command | [local-web-feature](./.agents/skills/local-web-feature/SKILL.md) |
| Change `server/apps/mcp/` | [mcp-tool](./.agents/skills/mcp-tool/SKILL.md) <!-- if mcp --> |
| Change `server/apps/worker/` | [worker-task](./.agents/skills/worker-task/SKILL.md) <!-- if worker --> |
| Look for a bug | [fix-bug](./.agents/skills/fix-bug/SKILL.md) |
| Say that it is done, or commit | [finish-change](./.agents/skills/finish-change/SKILL.md) |
| Release a version | [release-version](./.agents/skills/release-version/SKILL.md) |
| Write down a rule or a skill | [keep-a-lesson](./.agents/skills/keep-a-lesson/SKILL.md) |

## Before finishing

```bash
npm run typecheck && npm run lint && npm test
```

`npm test` needs PostgreSQL, and uses `{{DB_NAME}}_test`. That is why
`npm publish` runs only `typecheck` and `lint` (`prepublishOnly`) and
the build (`prepare`, which `npm install` runs too).

## Style

- 4 spaces, semicolons, LF, single quotes, no trailing commas.
- 80 columns (100 in `web/`). Break a long condition before the
  operator.
- Always braces on `if`, `else`, `for` and `while`.
- Less code. Reuse what exists before writing a helper; add an
  abstraction when there is a second use, not before.
- Strict TypeScript. No `any`: use `unknown` and narrow it. `interface`
  for objects, explicit return types on exported functions.
- Data from outside goes through zod before use.
- Never ignore an error: log it with
  `logger.error('[area] what failed', err)` (`#core/logger.js`) or do not catch it.
- Files are kebab-case, variables camelCase, database columns
  snake_case, migrations number first (`0002-companies.sql`).

## Structure

1. One folder per feature. A resource has the same name in
   `shared/`, `server/core/models/`, `server/apps/api/routes/`,
   `web/src/hooks/` and `web/src/pages/`; a piece with more than that
   is an app, `server/apps/<piece>/`, and `web/src/<piece>/` (its page, its hook, its texts).
2. Imports have borders, and lint keeps them: the
   `no-restricted-imports` entries of `eslint.config.js`.
3. The code says what it does. A name, a smaller function or a
   type, never a comment.
4. `server/` (with `cli.ts`) and `web/` never import each other, not
   even a type. What both need lives in `shared/`, which imports
   neither, so it holds only types and constants.
5. A file's name carries its constraints.

| Name or folder | What it tells |
|---|---|
| `*.test.ts` | runs in `node:test`, never ships |
| `migrations/` | ran somewhere already: never edited, only added |
| `server/` | imports with `#core/`, `#shared/` (`server/apps/shared/`), `#api/`, `#root/` (`server/`) and `#contract/` (`shared/`), ending in `.js`, never `../../` |
| `server/core/` | never imports `server/apps/` |
| `server/apps/<name>/` | never imports another app: what two need lives in `server/apps/shared/` or in `server/core/` |
| `server/core/models/` | the only place with queries |
| `web/` | imports with `@/` (`web/src/`) and `@shared/`, never `../../` |
| `extras.ts` | written by `umpordez add`: left as it is, with the `...extras()` that ends each language file |
| `web/src/components/ui/` | shadcn/ui as it came: not restyled, not linted for format |

## Commits and releases

The first line is short and lowercase: the area, a colon, what changed.
Then a blank line, and a body in plain sentences that tells it well:
what was wrong or wanted, what changed, what was left out. The story
goes in the body, never in a longer first line.

```
items: a name is trimmed before it is saved

A name pasted with a space at the end was saved with it, and the
search by name missed the item. The model now trims it on create and
on update. Names already saved are not touched.
```

Every change a person would notice is a line under `[Unreleased]` in
`CHANGELOG.md`. The section of a version is also what
`umpordez release github` publishes as its release on GitHub.

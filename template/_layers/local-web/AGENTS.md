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
| Write or change any code | [code-style](./.agents/skills/code-style/SKILL.md) |
| Write a new function or component, simplify or refactor | [simple-code](./.agents/skills/simple-code/SKILL.md) |
| Create or move a file, or meet an import that lint refuses | [project-structure](./.agents/skills/project-structure/SKILL.md) |
| Change the server, the database, a page or the command | [local-web-feature](./.agents/skills/local-web-feature/SKILL.md) |
| Change `server/apps/mcp/` | [mcp-tool](./.agents/skills/mcp-tool/SKILL.md) <!-- if mcp --> |
| Change `server/apps/worker/` | [worker-task](./.agents/skills/worker-task/SKILL.md) <!-- if worker --> |
| Write, change or delete a test | [write-test](./.agents/skills/write-test/SKILL.md) |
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

## Code

- Lint holds the format: `npm run lint -- --fix`. The rest is the
  `code-style` skill: early returns, flat functions, clear names.
- Reuse before writing, and no more than was asked. What the files next
  to yours do is the pattern.
- Never ignore an error: log it or do not catch it.
  Log with `logger.error('[area] what failed', err)`, of `#core/logger.js`.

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

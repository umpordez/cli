# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

Rules for coding agents and people. How it works and how to run it is
in [README.md](./README.md), and the rules of each piece are in its
[skill](#skills). `CLAUDE.md` only imports this file.

## Three rules before any other

- **No comments in code.** Lint refuses them. What a line cannot say
  goes in a name or in the commit body.
- **No em dash, no en dash,** in code, texts or docs, and no hyphen
  joining two parts of a sentence. Lint refuses the two characters
  (`local/no-dashes`): write a comma, a colon or a new sentence.
- **Markdown is `README.md`, `CHANGELOG.md`, `ROADMAP.md`,
  `STORE.md`, <!-- if storeKit -->
  `AGENTS.md`, `CLAUDE.md` and the `SKILL.md` of each skill.**
  Never create another, and never write documentation unless the owner
  asks: say it in the reply or in the commit.

## Where things are

| Path | What it is |
|---|---|
| `server/apps/api/` | API used by the app and the admin, port {{API_PORT}} <!-- if server --> |
| `server/apps/site-api/` | Public API, no login, port {{SITE_API_PORT}} <!-- if server --> |
| `server/apps/mcp/` | MCP server for AI apps, one token per person, port {{MCP_PORT}} <!-- if mcpServer server --> |
| `server/core/` | Models, database, email, S3: all the business logic <!-- if server --> |
| `ui/admin/` | Admin webapp (React), port {{ADMIN_UI_PORT}} <!-- if admin --> |
| `ui/site/` | Public site (Express + EJS), port {{SITE_PORT}} <!-- if site --> |
| `server/apps/mcp/` | MCP server for AI apps: stdio, and HTTP on port {{MCP_PORT}} <!-- if mcpServer !server --> |
| `server/core/` | What the apps of the server share: the log, the `.env`, the data the tools read <!-- if mcpServer !server --> |
| `mobile/{{PROJECT_SLUG}}/` | Mobile app (Expo) <!-- if mobile --> |
| `scripts/` | A folder per subject: `app/` runs it and moves the version <!-- if mobile --> |
| `misc/`, `scripts/deploy/` | Production: nginx, systemd, the two commands <!-- if deploy --> |

`./install.sh` brings the dependencies and the `.env` files,
`./seed.sh` creates the database, migrates and seeds the first admin, <!-- if server -->
and `./dev.sh` starts everything.

## Skills

What only some tasks need is in `.agents/skills/<name>/SKILL.md`. Open
the ones of your task before the first edit, and no other: they are
rules, as these are.

| Before you | Read |
|---|---|
| Write or change any code | [code-style](./.agents/skills/code-style/SKILL.md) |
| Write a new function or component, simplify or refactor | [simple-code](./.agents/skills/simple-code/SKILL.md) |
| Create or move a file, or meet an import that lint refuses | [project-structure](./.agents/skills/project-structure/SKILL.md) |
| Change `server/` | [server-feature](./.agents/skills/server-feature/SKILL.md) <!-- if server --> |
| Change `server/apps/mcp/` | [mcp-tool](./.agents/skills/mcp-tool/SKILL.md) <!-- if mcpServer --> |
| Change `ui/admin/` | [admin-page](./.agents/skills/admin-page/SKILL.md) <!-- if admin --> |
| Change `ui/site/` | [site-page](./.agents/skills/site-page/SKILL.md) <!-- if site --> |
| Change `mobile/` | [mobile-screen](./.agents/skills/mobile-screen/SKILL.md) <!-- if mobile --> |
| Create or change the first run of the app: onboarding, first login or permission | [onboarding](./.agents/skills/onboarding/SKILL.md) <!-- if mobile --> |
| Sync data between devices and the server, or write offline | [sync-data](./.agents/skills/sync-data/SKILL.md) <!-- if sync --> |
| Change `misc/`, a port, a host or a deploy | [production](./.agents/skills/production/SKILL.md) <!-- if deploy --> |
| Write, change or delete a test | [write-test](./.agents/skills/write-test/SKILL.md) |
| Look for a bug | [fix-bug](./.agents/skills/fix-bug/SKILL.md) |
| Say that it is done, or commit | [finish-change](./.agents/skills/finish-change/SKILL.md) |
| Release a version | [release-version](./.agents/skills/release-version/SKILL.md) |
| Write down a rule or a skill | [keep-a-lesson](./.agents/skills/keep-a-lesson/SKILL.md) |

## Before finishing

Run in each package you touched:

| Package | Check |
|---|---|
| `server/` | `npx tsc --noEmit && npm run lint && npm test` <!-- if server --> |
| `ui/admin/` | `npm run lint && npm run build` <!-- if admin --> |
| `ui/site/` | `npx tsc --noEmit && npm run lint` <!-- if site --> |
| `mobile/{{PROJECT_SLUG}}/` | `npm run typecheck && npm run lint && npm test` <!-- if mobile --> |
| `server/` | `npm run typecheck && npm run lint && npm test` <!-- if mcpServer !server --> |

## Code

- Lint holds the format: `npm run lint -- --fix`. The rest is the
  `code-style` skill: early returns, flat functions, clear names.
- Reuse before writing, and no more than was asked. What the files next
  to yours do is the pattern.
- Never ignore an error: log it or do not catch it.
  In the server, log with `logger.error('{area} what failed', err)`. <!-- if server -->
  Log with `console.error('[area] what failed', err)`. <!-- if !server !mcpOnly -->
  Log with `logger.error('[area] what failed', err)`. <!-- if mcpOnly -->
- Code, logs and what a model reads are in English. <!-- if mcpOnly -->

<!-- if !mcpOnly -->
Code and logs are in English. Everything a person reads goes through
`t()` and exists in every file of `i18n/locales/`: {{LOCALE_LIST}}.
A new text is one key, added to every language. To add a language:
`umpordez add <code>`.

<!-- end -->

## Commits and releases

The first line is short and lowercase: the area, a colon, what changed.
Then a blank line, and a body in plain sentences: what was wrong or
wanted, what changed, what was left out. The story goes in the body,
never in a longer first line.

```
login: the code expires in ten minutes

It was valid for a day, so a code read over a shoulder still worked
that night. It now expires ten minutes after it is sent, and asking
for a new one cancels the old. Codes already sent keep their day.
```

Every change a person would notice is a line under `[Unreleased]` in
`CHANGELOG.md`. The section of a version is also what
`umpordez release github` publishes as its release on GitHub.

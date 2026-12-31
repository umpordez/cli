# Contributing

Thank you for the help. A fix of one line is as welcome as a new piece.

## Before you write code

- **A bug:** open an
  [issue](https://github.com/umpordez/cli/issues/new/choose) with the
  command you ran and what came out, or send the fix right away.
- **Something new:** open an issue first and say what you want to build.
  Every option here has to work with all the others, so some good ideas
  stay out, and it is better to know before the work.

## Run it

It needs Node.js 22.22+, 24.15+ or 26+. There is no build step.

```bash
git clone https://github.com/umpordez/cli.git
cd cli
npm install
npm test
```

Your copy makes a project like the published one does:

```bash
node cli.mjs create --preset web --name "Test" --out /tmp/test --yes
```

## Find your way

| You want to change | It is in |
|---|---|
| What a project has: a screen, a route, a script, a text | `template/`, which is real code |
| Something only some projects have | `template/_layers/` and `core/layers.mjs` |
| A command or a flag | `commands/`, one file each |
| How the files are written and updated | `core/` |
| An icon, a logo, a skin | `brand/` |

[AGENTS.md](./AGENTS.md) is the map, for people too: how a project is
made, and a guide for each kind of change. Open the one of yours before
you start. Most take you to the file to copy.

## How the code looks

Lint holds the format of what is generated. The rest, in short:

- **Return early.** The wrong cases leave at the top, and the real work
  is at the end, not indented.
- **No function inside another.** When they share variables, they are
  methods of a class. When several things are alike, they extend one
  base.
- **No comments.** A better name says it, or the body of the commit.
- **Write it once.** Look for what is already there before a new
  function or a new dependency.
- **Every text a person reads is in every language** of
  `i18n/locales/`.

The whole of it, with examples, is in
[code-style](./template/.agents/skills/code-style/SKILL.md) and
[simple-code](./template/.agents/skills/simple-code/SKILL.md). They ship
with every project, so what you write here is what people start from.

## Before the pull request

1. `npm test` passes. It makes a project of each preset and reads it,
   but does not compile it.
2. You changed `template/`? Make a project that has your change, and
   check it there. In `server/`, for example:

   ```bash
   npm install && npx tsc --noEmit && npm run lint && npm test
   ```

3. A bug fix has a test that failed before it.
4. One subject for each pull request. The first line of a commit is
   short and lowercase: the area, a colon, what changed, as in
   `login: the code expires in ten minutes`.
5. The same checks run by themselves on the pull request, on Linux. A
   red one is yours to look at.
6. Say in the pull request what a person will notice, and how you
   checked it. Leave the version and `CHANGELOG.md` alone: they go in
   the release.

Code written with an AI is fine. You read it, you ran it, and you can
answer for it.

## Releases

For who maintains it. A release is one commit, `<version>: ...`, with
the version in `package.json` and `package-lock.json` and a section in
`CHANGELOG.md`. Once it is pushed, `node cli.mjs release github` tags it
and publishes that section on GitHub.

What you send is under the [MIT license](./LICENSE) of the project.

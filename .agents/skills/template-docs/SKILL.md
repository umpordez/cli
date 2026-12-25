---
name: template-docs
description: How the markdown of a generated project works, with its conditions and tests. Use before changing a README, an AGENTS.md, STORE.md or a skill inside template/.
---

# Change the docs and the skills of a project

## Change a doc

A project has six markdown files besides its skills,
all at the root of
`template/` (`PROJECT_DOCS` and `STORE_DOC` in
`template-variables.mjs`; local-web has its own `README.md` and
`AGENTS.md` in `_layers/local-web/`). One file serves every
combination of pieces through blocks; the flags are in `docFlags()`:

```md
<!-- if server !admin -->
Only for projects with a server and no admin webapp.
<!-- end -->
```

Blocks don't nest, and one line takes its condition at the end:

```md
| `ui/site/` | Public site <!-- if site --> |
the store listings in [STORE.md](./STORE.md), <!-- if storeKit -->
```

GitHub shows these files as they are, and a block between two rows of
a table cuts the table there. So a row, a list item or a line of a
paragraph that comes and goes carries its own condition (in a table,
inside the last cell), and a block holds whole paragraphs, whole
tables or a whole code fence, never part of one. `tests/docs.test.mjs`
reads the files as GitHub does, then renders every combination of
pieces and refuses a table without its header, a heading with nothing
under it, steps that skip a number and a sentence cut in the middle.
Another test checks that links and anchors resolve, that no absent
piece is mentioned and that no other markdown file exists.

## Change a skill

They are `template/.agents/skills/<name>/SKILL.md`,
or in the layer of a piece of local-web, with the same conditions as the
docs. `AGENTS.md` is loaded in every task and a skill only when its
description fits, so a rule that one kind of task needs goes in the
skill, once: `AGENTS.md` keeps the row that points to it, and the steps
and tables stay in `README.md`, linked by section. How to write one is
the `keep-a-lesson` skill. A skill of one piece is an entry in
`PIECE_SKILLS` (`layers.mjs`). `tests/skills.test.mjs` checks the
header, the size, that each has its row, and that every file and
function named is in the project. Claude Code reads only
`.claude/skills/`, so `linkSkills()` (`skills.mjs`) puts there one link
per skill, at create and at update, the project's own included. npm
packages carry no links and the manifest hashes files, so the links are
made outside `renderTemplate()` and are not in the manifest.

The skills of the CLI itself are in `.agents/skills/` of this repository,
with their links committed: a new one needs its link, made by hand, and
its row in `AGENTS.md`.

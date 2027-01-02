---
name: local-web-pieces
description: How the local-web preset is built, its server and its optional pieces. Use before changing template/_layers/local-web or adding a piece such as the worker or the MCP server to it.
---

# Change local-web

## Change the server of local-web

It has the shape of the big one:
`server/core/` and `server/apps/{api,mcp,worker,shared}`. The log, the
redaction, the request line, the root, the version and the state folder
are the files of `template/server/`, `SHARED_CORE` in `layers.mjs`, and
so are the questions and the colors of the terminal, `SHARED_CONSOLE`: a
change there reaches the three forms of server. What is its own is a
database that the command creates, migrations in plain SQL and no
login. `shared/` is what the server and the UI both need: `#shared/` in
the server, `@shared/` in the UI. `#apps-shared/` is
`server/apps/shared/`, as in every server. `cli.ts` imports by relative
path. A file that moves goes in `LOCAL_WEB_MOVED`
(`core/sync/moves.mjs`).

## Add an optional piece to local-web

Layers replace whole files, and
a block in code is for a line or two. So the base has three lists that
are empty (`server/apps/pieces.ts`, `web/src/pages/pieces.ts`,
`web/src/i18n/pieces.ts`) and the layer of the piece replaces only
those: everything else it brings is new files. What a piece can give
the command (a subcommand, routes, a line of `status` and of `doctor`)
is `Piece` in `server/apps/piece.ts`. A piece with `blocked` is an app of its
own: the plain command starts it next to the site, each a process in the
same terminal (`server/launch.ts`), unless `blocked` says why not. `local-web-worker` is the example:
the `worker` detail, `--worker` at create, `umpordez add worker`.
`local-web-mcp` is the other one: its command has a flag of its own,
a help of its own and runs without opening the database (`flags`,
`help`, `skipsSetup`), and it brings a second command, `tunnel`, whose flags
take a value (`values`). The three lists and `.env.sample` of a project with
both are in `local-web-worker-mcp`, and a test keeps them the sum of
the two: a third piece needs a better way than one layer per pair.

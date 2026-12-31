---
name: mcp-server
description: How one MCP server ships in its two forms, with and without the APIs. Use before changing template/server/apps/mcp, its runtime, its layers or its tunnel.
---

# Change the MCP server

It is always an app of the server,
`template/server/apps/mcp/`, over `core/`: what another app would need
too goes in `core/`, once. What differs is what is around it
(`components.mcp`, `hasMcpServer()`, `hasMcpApp()`; the flag
`mcpServer`, with `server` or `!server`, in the docs, the scripts and
the code; `mcpOnly` when the project is nothing else):

- With the APIs it is next to `apps/api` and `apps/site-api`, over the
  same Context and models, with personal tokens and HTTP only. What
  exists only for it is the list `MCP_APP` in `layers.mjs` (the model,
  the migration, the routes, the console task, the page of the admin,
  the tests): the `server-without-mcp` layer excludes it, and a new file
  of the app that lives outside `apps/mcp` and `tests/mcp` is a new line
  there. The `server-mcp` layer adds the scripts, the alias and the SDK.
  Its lines in shared files are `//: if mcpServer server` blocks.
- Without them (`--preset mcp`, or next to a site or a local app) the
  `server-mcp-only` layer takes the APIs and the database away and keeps
  the files of `MCP_ONLY_KEEPS`: the log, the `.env` and the runtime, the
  same ones. The layer brings the command (`apps/mcp/app.ts`: stdio and
  HTTP), a token or OAuth with `jose`, the example tools and a
  `package.json` that can be published. There `#core/` is `core/` for
  `tsx` and `tsc` (`paths`) and `dist/core/` once built (`imports`).

Its documentation is the `MCP server` section of the template's
`README.md`, and its rules are the `mcp-tool` skill: one of each, for
the two forms.
The protocol is the official SDK, used as little as possible;
`apps/mcp/runtime/` (`MCP_RUNTIME` in `layers.mjs`) is what puts it to
use. It exists once: the two forms ship it, and `local-web-mcp` reuses
it at the same path, with the SDK in the version of the
`package.json` of `server-mcp-only`. So it imports only its own files,
packages, `#core/logger.js`, the two `#core/base-*logger.js` of the
log, and what asks and
paints in the terminal (`#root/console/ask.js` and `style.js`,
`SHARED_CONSOLE`), takes no placeholder, and passes the lint configs. A
change there needs the tests of three generated projects (`--preset
mcp`, `web --mcp` and `local-web --mcp`). In production both forms are
one more unit and one more host of the deploy kit, out of
`builds/server`; `umpordez build` copies what the `files` of a
`package.json` lists, when it has them. The suite installs nothing, so
after a change: generate, then
`npm i && npx tsc --noEmit && npm run lint && npm test` in `server/`.
The tests of the APIs need a migrated database.

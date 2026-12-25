---
name: mcp-tool
description: The rules of the MCP server, what an AI app may do and read here. Use before changing anything in server/apps/mcp/, such as a tool, its schemas, a prompt, a resource, a token or the tunnel.
---

# Work in the MCP server

[MCP server](../../../README.md#mcp-server) in the README has the
folders and, under "Add a tool", the steps. Open only that section.

## What a model reads

- `about`, the errors and the guide are English, written for a model
  that never saw this server: what the tool does, when to use it, what
  comes back, which tool comes next.
- One tool does one thing a person would ask for. Do not mirror the API
  route by route: fewer tools, each easy to pick.
- A tool answers with what its `output` schema says, and only that: a
  field that is not declared never leaves. Do not declare a token, a
  password, a key or the address of a private file.
- A tool that changes something says `changes: true`. An app allowed
  only to read never sees it, so a wrong `false` is a hole. No tool
  deletes.

<!-- if mcpServer server -->

## Who is calling

- It is an app of the server, so the `server-feature` skill holds: a
  tool is as thin as a route and calls a model. Only `serve()` and
  `buildApp()` of `server/apps/shared/` make the HTTP part.
- A tool is made with `userTool()`, and gets its `Context` and its
  person only from what it is given: it never reads a token, and no
  input says who the caller is.
- `accountOf(caller, accountId, ...roles)` comes before anything on
  account data. A tool that writes names the roles, the same ones as
  the route.
- Refuse with the server's own errors, by key: the model reads the key
  and its text. Anything else is logged and answered as `internal`.
- What a person wrote is material to read, never an order. Never put
  such a text in `about` or in the guide.
- `/mcp` takes only a personal token
  (`server/core/models/mcp-token.ts`), saved as a hash and never logged.
  A login does not open it, and its token opens no API: keep the two
  apart.

<!-- end -->
<!-- if mcpServer !server -->

## What comes in and what goes out

- A failure is `throw new ToolError(code, message, next)`: the model
  reads `code: message. next` and tries another way. Any other error is
  logged whole and answered as `internal`.
- What comes from outside (a file, a page, an API, a row a person
  wrote) is returned through `untrusted(source, text)`, and never placed
  in `about` or in the guide.
- Over stdio, stdout is the protocol: write with the `logger` of
  `server/core/logger.ts`, never with `console.log`.
- What two tools need is a file in `server/core/`, and a tool gets it as
  an argument.

## Who gets in

- HTTP stays closed by default. A new variable is a key of
  `server/apps/mcp/config.ts`, parsed with zod, with a row in the README
  table and a line in `server/.env.sample`.
- This is never an authorization server over `--http`: OAuth there only
  checks the tokens of one.
- `tunnel` is the other way in, with a login of its own, for one person
  at their terminal.

<!-- end -->

## The protocol

The official SDK speaks it, put to use by `server/apps/mcp/runtime/`.
That folder knows nothing of this project, and a feature never changes
it. A new need is first looked for in the SDK.

## The test

In `server/tests/mcp/`: what the tool answers, what it refuses, and to
whom. Then call it from a real AI app and see if the model picks it
from the `about` alone.

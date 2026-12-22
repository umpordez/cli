# {{PROJECT_NAME}}: MCP server

What AI apps (Claude, ChatGPT, Cursor…) can do with {{PROJECT_NAME}},
over the [Model Context Protocol](https://modelcontextprotocol.io). One
registry, two transports: stdio, for an app that runs the command
`{{PROJECT_SLUG}}-mcp`, and Streamable HTTP at `/mcp`.

```
src/main.ts               the command: flags, .env, which transport
src/app.ts                the server: name, version, the registry
src/registry.ts           every tool, resource and prompt, one line each
src/config.ts             the environment, parsed with zod
src/http-server.ts        node:http over protocol/http.ts, from the config
src/errors.ts             ToolError and the one line a model reads
src/untrusted.ts          marks a text that came from outside
src/logger.ts             stderr only, secrets redacted
src/protocol/             MCP itself: JSON-RPC, stdio, HTTP. No dependency
src/services/             what tools read from: files, an API, a database
src/tools/<name>/         tool.ts (schema + handler) and tool.test.ts
src/tools/kit.ts          the only thing a tool imports from outside
src/tools/testing.ts      helpers of the tool tests
src/resources/, prompts/  one file each
tests/                    an MCP client over stdio and HTTP, the HTTP rules
notes/                    the example data of the example tools
```

## Commands

```bash
npm run dev          # HTTP on 127.0.0.1:{{MCP_PORT}}, restarts on change
npm run build        # dist/, what the command runs
npm start            # stdio, as an AI app starts it
npm run start:http   # HTTP, built
npm run typecheck && npm run lint && npm test
```

## Add a tool

1. Copy a folder of `src/tools/`. `count_words` is pure, `find_notes`
   reads through a service, `read_note` also fails with a `ToolError`
   and marks what it read with `untrusted()`.
2. In `tool.ts`: `name` (snake_case), `about` (for a model that never
   saw this server: what it does, when to use it, what comes back, what
   comes next), `input` and `output` as zod schemas, `run`. `changes:
   true` on a tool that writes: clients are told it is not read-only,
   and changes run one after the other.
3. Add it to `tools` in `src/registry.ts`. That is the one line.
4. `tool.test.ts` next to it. `tests/e2e.test.ts` then checks it as
   an MCP client sees it: a name, both schemas, a description.

A tool gets what it needs as arguments of its factory
(`findNotes(notes)`), built once in `makeRegistry()`. What two tools
need is a service in `src/services/`, exported as a type from
`src/tools/kit.ts`. A resource is a file in `src/resources/` and a
prompt one in `src/prompts/`, each with its line in the registry. The
three examples and `notes/` are there to be deleted.
<!-- if mcpApi -->

## The project's data

`mcp/` is a package of its own and never imports `server/`: a tool
reaches the data through the API, as the apps do. `src/services/api.ts`
calls the public API (`server/apps/site-api/`), and `api_status` is the
example. So a tool over a table is an endpoint there first, with its
row in `docs/api.md`, then `api.get('/site/…')` parsed with zod here.
What a person wrote in a row comes back through `untrusted()`.
<!-- end -->

## Rules

- A tool answers with what its `output` schema says, and only that:
  the result is parsed with it, so a field that is not declared never
  leaves. Clients get it as `structuredContent` and as text.
- A failure is `throw new ToolError(code, message, next)`: the model
  reads `code: message. next` and tries another way. Any other error
  is logged whole and answered as `internal`, with no message and no
  stack.
- What comes from outside (a file, a page, an API, a row a person
  wrote) is returned through `untrusted(source, text)`, and never
  placed in `about` or in the guide.
- No tool deletes, and none returns a token, a password or a key. A
  tool that changes something says so with `changes: true`.
- stdout is the protocol on stdio: write with the logger, never
  `console.log`.
- `src/protocol/` imports nothing of this server and has no
  dependency but zod. `umpordez update` keeps it current.
- Lint keeps the borders: a tool imports `../kit.js` and its own
  files, never another tool; services, resources and prompts never
  import the registry or a transport; nothing climbs two folders.
- No comments in the code: names say it, the commit tells why.

## HTTP

Safe with nothing set: it listens on 127.0.0.1, refuses a `Host` that
is not this computer (DNS rebinding) and an `Origin` of another site,
reads only `application/json` up to 1 MB, sends no CORS header, and
`GET /health` says `{ ok, app }` and nothing else.

| Variable | Default | What it does |
|---|---|---|
| `{{ENV_PREFIX}}_MCP_HOST` | `127.0.0.1` | Where it listens. Anything else needs the token, or it does not start |
| `{{ENV_PREFIX}}_MCP_PORT` | `{{MCP_PORT}}` | The port |
| `{{ENV_PREFIX}}_MCP_TOKEN` | none | 32+ characters (`openssl rand -hex 32`). With it, `/mcp` needs `Authorization: Bearer <token>`, compared in constant time |
| `{{ENV_PREFIX}}_MCP_ALLOWED_HOSTS` | none | Host names it also answers on, with commas: the domain a proxy serves it under |
| `{{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS` | none | Browser origins that may call it, with commas. Only these get CORS headers |
| `{{ENV_PREFIX}}_MCP_MAX_BODY_KB` | `1024` | The longest request |
| `{{ENV_PREFIX}}_MCP_NOTES_DIR` | `notes` | The folder of the example tools |
| `{{ENV_PREFIX}}_MCP_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`, on stderr |
<!-- if mcpApi -->
| `{{ENV_PREFIX}}_MCP_API_URL` | `http://localhost:{{SITE_API_PORT}}` | The public API of the project, which `src/services/api.ts` calls |
<!-- end -->

They are read from the environment, then from `.env` next to
`package.json`. To serve other machines, keep it on 127.0.0.1 behind a
proxy that does TLS, set the token and the proxy's domain in
`ALLOWED_HOSTS`. Each request is answered with JSON and nothing is kept
between two of them: there is no stream and no session to end.

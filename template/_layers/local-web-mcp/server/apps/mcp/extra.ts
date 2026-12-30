import path from 'node:path';
import { statusLine } from '#root/console/status.js';
import { count } from '#root/console/format.js';
import { bold } from '#root/console/style.js';
import type { Extra } from '#root/extra.js';
import dirname from '#root/dirname.js';
import { makeTools } from './tools.js';
import { startMcp } from './app.js';
import { mcpEnv, PORT_ENV } from './env.js';
import { isMcpUp } from './health.js';
import { mcpRoutes } from './routes.js';
import { keepStdoutForTheProtocol } from './runtime/stdio.js';

const { port } = mcpEnv;
const ADDRESS = `http://127.0.0.1:${port}/mcp`;

const CONFIG = `  { "mcpServers": {
      "{{PROJECT_SLUG}}": { "command": "{{PROJECT_SLUG}}", "args": ["mcp"] }
  } }`;

const help = (): string => `${bold('{{PROJECT_SLUG}} mcp')}
The AI app you already use works on your {{PROJECT_NAME}}: it finds
your items, adds and changes them. Any app that speaks MCP: Claude,
ChatGPT, Cursor, Gemini...

${bold('An app that runs a command')}: most of them. In its MCP settings
${CONFIG}
  No "{{PROJECT_SLUG}}" command, the one "npm link" gives? Then the
  command is "node", and the args are
  ["${path.join(dirname, 'bin/{{PROJECT_SLUG}}.cjs')}", "mcp"]
  Some have a command for it, like:
  claude mcp add {{PROJECT_SLUG}} -- {{PROJECT_SLUG}} mcp

${bold('An app that connects to an address')}
  {{PROJECT_SLUG}} mcp --http   and give it ${ADDRESS}
  Only this computer gets there. For ChatGPT and claude.ai in the
  browser: {{PROJECT_SLUG}} tunnel

${bold('Options')}
  --db <url>      PostgreSQL to use, as in "{{PROJECT_SLUG}} --help"
  --http          listen on port ${port}, or ${PORT_ENV}
  --read-only     only the tools that change nothing

It creates nothing: run "{{PROJECT_SLUG}}" once first. Nothing is
deleted through it.
`;

export const mcp: Extra = {
    name: 'mcp',
    about: 'for your AI app, over MCP. What to paste: mcp --help',
    flags: ['http', 'read-only'],
    help,
    looks: true,

    async run({ db }, { flags, explain }) {
        const tools = makeTools(db)
            .filter(({ changes }) => !flags['read-only'] || !changes);
        if (flags.http) {
            await startMcp({ tools, port, explain });
            console.log(`mcp on ${ADDRESS}`);
            return;
        }
        keepStdoutForTheProtocol();
        await startMcp({ tools, explain });
        await db.destroy();
    },

    routes: db => mcpRoutes(
        port, makeTools(db).map(({ name, changes }) => ({ name, changes }))
    ),

    async status(db) {
        const up = await isMcpUp(port);
        const tools = makeTools(db).length;
        return {
            json: { mcp: { port, up, tools } },
            lines: [statusLine('MCP', `${count(tools, 'tool')}, ${up
                ? `at ${ADDRESS}`
                : 'for your AI app: {{PROJECT_SLUG}} mcp --help'}`)]
        };
    },

    async check() {
        const name = 'MCP';
        return await isMcpUp(port)
            ? { name, state: 'ok', text: `answers at ${ADDRESS}` }
            : {
                name, state: 'off',
                text: 'your AI app starts it: {{PROJECT_SLUG}} mcp --help',
                fix: 'For one that connects to an address: '
                    + '{{PROJECT_SLUG}} mcp --http'
            };
    }
};

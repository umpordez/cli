import path from 'node:path';
import { statusLine } from '../console/status.js';
import { bold, count } from '../console/terminal.js';
import type { Extra } from '../extra.js';
import { ROOT } from '../root.js';
import { makeTools } from '../tools.js';
import { startMcp } from './app.js';
import { mcpEnv, PORT_ENV } from './env.js';
import { isMcpUp } from './http.js';
import { mcpRoutes } from './routes.js';

// What the command, the site, `status` and `doctor` get from MCP. The
// terminal speaks English: see "Rules" in AGENTS.md.

const { port } = mcpEnv;
const ADDRESS = `http://127.0.0.1:${port}/mcp`;

// As most AI apps keep it. The same is on the page of the web app.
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
  ["${path.join(ROOT, 'bin/{{PROJECT_SLUG}}.cjs')}", "mcp"]
  Some have a command for it, like:
  claude mcp add {{PROJECT_SLUG}} -- {{PROJECT_SLUG}} mcp

${bold('An app that connects to an address')}
  {{PROJECT_SLUG}} mcp --http   and give it ${ADDRESS}
  Only this computer gets there. An AI app that runs on someone else's
  servers needs a tunnel of your own to reach it.

${bold('Options')}
  --db <url>      PostgreSQL to use, as in "{{PROJECT_SLUG}} --help"
  --http          listen on port ${port}, or ${PORT_ENV}

It creates nothing: run "{{PROJECT_SLUG}}" once first. Nothing is
deleted through it.
`;

export const mcp: Extra = {
    name: 'mcp',
    about: 'for your AI app, over MCP. What to paste: mcp --help',
    flags: ['http'],
    help,
    // Who starts it is an AI app, with nobody at a terminal to ask or
    // to read. A server that did not start shows there as an error
    // nobody understands, and a tool that says what is wrong as what
    // it is: so it is up whatever the state of the database.
    looks: true,

    async run({ db }, { flags, explain }) {
        const tools = makeTools(db);
        if (flags.http) {
            await startMcp({ tools, port, explain });
            console.log(`mcp on ${ADDRESS}`);
            return;
        }
        // The AI app reads the output as the protocol, so what any
        // other code prints goes where the errors go.
        console.log = console.error;
        await startMcp({ tools, explain });
        // The AI app closed it.
        await db.destroy();
    },

    routes: db => mcpRoutes(
        port, makeTools(db).map(({ name, changes }) => ({ name, changes }))
    ),

    // Nothing to start with the site: an AI app runs the command
    // itself, and --http is for who wants it.
    async start() {},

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

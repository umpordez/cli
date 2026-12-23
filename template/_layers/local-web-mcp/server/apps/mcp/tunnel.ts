import { fileFor } from '#core/config.js';
import { whereIs } from '#root/console/checks.js';
import * as terminal from '#root/console/terminal.js';
import { isUpToDate } from '#core/db.js';
import type { Extra } from '#root/extra.js';
import { makeTools } from './tools.js';
import { partsOf } from './app.js';
import { mcpEnv, PORT_ENV } from './env.js';
import {
    forgetTunnel, runTunnel, tunnelHelp, type TunnelApp
} from './runtime/tunnel/command.js';

const app: TunnelApp = {
    name: '{{PROJECT_NAME}}',
    command: '{{PROJECT_SLUG}} tunnel',
    folder: fileFor('tunnel'),
    port: mcpEnv.port,
    portEnv: PORT_ENV,
    terminal
};

const TUNNEL_OPTIONS = `  --db <url>      PostgreSQL to use, the same the site uses
`;

export const tunnel: Extra = {
    name: 'tunnel',
    about: 'ChatGPT and claude.ai in the browser get here',
    flags: ['read-only', 'forget'],
    values: ['via', 'url'],
    help: () => tunnelHelp(app, TUNNEL_OPTIONS),
    looks: true,

    async run({ db, url }, { flags, values, explain }) {
        try {
            if (flags.forget) {
                forgetTunnel(app);
                return;
            }
            if (!await isUpToDate(db)) {
                throw Object.assign(new Error('behind'), { code: 'notSetUp' });
            }
            await runTunnel(app, {
                parts: partsOf(makeTools(db), explain),
                facts: { Database: whereIs(url) }
            }, {
                via: values.via, url: values.url,
                readOnly: !!flags['read-only']
            });
        } finally {
            await db.destroy();
        }
    }
};

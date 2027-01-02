import { fileFor } from '#core/config.js';
import { whereIs } from '#console/checks.js';
import { isUpToDate } from '#core/db.js';
import type { Piece } from '#apps/piece.js';
import { makeTools } from './tools.js';
import { mcpEnv, PORT_ENV } from './env.js';
import { defineMcp } from './registry.js';
import {
    forgetTunnel, runTunnel, tunnelHelp, type TunnelApp
} from './runtime/tunnel/command.js';

const app: TunnelApp = {
    name: '{{PROJECT_NAME}}',
    command: '{{PROJECT_SLUG}} tunnel',
    folder: fileFor('tunnel'),
    port: mcpEnv.port,
    portEnv: PORT_ENV
};

const DB_OPTION = `  --db <url>      PostgreSQL to use, the same the site uses
`;

export const tunnel: Piece = {
    name: 'tunnel',
    about: 'ChatGPT and claude.ai in the browser get here',
    flags: ['read-only', 'forget'],
    values: ['via', 'url'],
    help: () => tunnelHelp(app, DB_OPTION),
    skipsSetup: true,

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
                definition: defineMcp(makeTools(db), explain),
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

import '#core/env.js';

import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadConfig } from '#core/config.js';
import Context from '#core/context.js';
import { db } from '#core/db.js';
import logger from '#core/logger.js';
import { partsFor } from './registry.js';
import * as terminal from './runtime/terminal.js';
import {
    forgetTunnel, runTunnel, tunnelHelp, type TunnelApp
} from './runtime/tunnel/command.js';

const OPTIONS = `  --email <email>  who the AI app works as. Always needed
`;

const appFor = (userId: string, email: string): TunnelApp => ({
    name: '{{PROJECT_NAME}}',
    command: `npm run mcp:tunnel -- --email=${email}`,
    folder: path.join(
        process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'),
        '{{PROJECT_SLUG}}-mcp', 'tunnel', userId
    ),
    port: loadConfig().mcpTunnelPort,
    portEnv: 'MCP_TUNNEL_PORT',
    terminal,
    log: logger
});

async function main(): Promise<void> {
    const { values: flags } = parseArgs({
        options: {
            email: { type: 'string' },
            via: { type: 'string' },
            url: { type: 'string' },
            'read-only': { type: 'boolean', default: false },
            forget: { type: 'boolean', default: false },
            help: { type: 'boolean', short: 'h', default: false }
        }
    });
    if (flags.help) {
        console.log(tunnelHelp(appFor('', '<email>'), OPTIONS));
        return;
    }
    const { email } = flags;
    if (!email) {
        throw new Error('Say who the AI app works as: '
            + 'npm run mcp:tunnel -- --email=ana@example.com');
    }
    const user = await new Context().user.findByEmail(email);
    const who = async () => {
        const context = new Context();
        return { context, user: await context.user.findById(user.id) };
    };
    const app = appFor(user.id, user.email);
    if (flags.forget) {
        forgetTunnel(app);
        return;
    }
    await runTunnel(app, {
        parts: partsFor(who, true),
        facts: { Works: `as ${user.email}` }
    }, { via: flags.via, url: flags.url, readOnly: flags['read-only'] });
}

try {
    await main();
} catch (err) {
    logger.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
} finally {
    await db.knex.destroy();
}

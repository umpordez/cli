import '#core/env.js';

import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadConfig } from '#core/config.js';
import Context from '#core/context.js';
import { db } from '#core/db.js';
import logger from '#core/logger.js';
import { stateDir } from '#core/state-dir.js';
import { defineMcp } from './registry.js';
import {
    forgetTunnel, runTunnel, TUNNEL_FLAGS, tunnelHelp, type TunnelApp
} from './runtime/tunnel/command.js';

const EMAIL_OPTION = `  --email <email>  who the AI app works as. Always needed
`;

const appFor = (userId: string, email: string): TunnelApp => ({
    name: '{{PROJECT_NAME}}',
    command: `npm run mcp:tunnel -- --email=${email}`,
    folder: path.join(
        stateDir('{{PROJECT_SLUG}}-mcp'), 'tunnel', userId
    ),
    port: loadConfig().mcpTunnelPort,
    portEnv: 'MCP_TUNNEL_PORT'
});

async function callerFor(userId: string) {
    const context = new Context();
    return { context, user: await context.user.findById(userId) };
}

async function main(): Promise<void> {
    const { values: flags } = parseArgs({
        options: { ...TUNNEL_FLAGS, email: { type: 'string' } }
    });
    if (flags.help) {
        console.log(tunnelHelp(appFor('', '<email>'), EMAIL_OPTION));
        return;
    }
    const { email } = flags;
    if (!email) {
        throw new Error('Say who the AI app works as: '
            + 'npm run mcp:tunnel -- --email=ana@example.com');
    }
    const user = await new Context().user.findByEmail(email);
    const app = appFor(user.id, user.email);
    if (flags.forget) {
        forgetTunnel(app);
        return;
    }
    await runTunnel(app, {
        definition: defineMcp(() => callerFor(user.id), true),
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

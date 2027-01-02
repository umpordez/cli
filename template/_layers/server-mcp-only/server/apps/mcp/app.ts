import '#core/env.js';

import path from 'node:path';
import { parseArgs } from 'node:util';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { prettifyError, ZodError } from 'zod';
import logger from '#core/logger.js';
import { logOutgoing } from '#core/outgoing-log.js';
import { PACKAGE, VERSION } from '#core/package.js';
import { stateDir } from '#core/state-dir.js';
import dirname from '#core/dirname.js';
import { PORT_ENV, readConfig, type Config } from './config.js';
import { defineMcp, NAME } from './registry.js';
import { listen, makeHttpServer } from './runtime/http.js';
import { makeServer, onlyReads, type McpDefinition } from './runtime/server.js';
import { keepStdoutForTheProtocol } from './runtime/stdio.js';
import {
    forgetTunnel, runTunnel, TUNNEL_FLAGS, tunnelHelp, type TunnelApp
} from './runtime/tunnel/command.js';

const COMMAND = '{{PROJECT_SLUG}}-mcp';

const HELP = `${COMMAND} ${VERSION}
{{PROJECT_NAME}} for the AI app you use, over MCP.

  ${COMMAND}
      speaks MCP on stdin and stdout: an AI app runs it
  ${COMMAND} --http
      listens at /mcp, on {{ENV_PREFIX}}_MCP_HOST and
      {{ENV_PREFIX}}_MCP_PORT (127.0.0.1:{{MCP_PORT}})
  ${COMMAND} tunnel
      ChatGPT and claude.ai in the browser get here: tunnel --help
  ${COMMAND} --read-only
      with any of the three, only the tools that change nothing
  ${COMMAND} --help, --version

An app that runs a command, in its MCP settings:
  { "mcpServers": { "${NAME}": { "command": "${COMMAND}" } } }
With no "${COMMAND}" command (npm link gives it), the command is
"node" and the args are ["${path.join(dirname, `bin/${COMMAND}.cjs`)}"].

The variables are in .env.sample, next to package.json.
`;

const tunnelFor = ({ port }: Config): TunnelApp => ({
    name: '{{PROJECT_NAME}}',
    command: `${COMMAND} tunnel`,
    folder: path.join(stateDir(PACKAGE), 'tunnel'),
    port,
    portEnv: PORT_ENV
});

async function serveHttp(
    config: Config, definition: McpDefinition
): Promise<void> {
    const server = makeHttpServer(
        () => makeServer(definition), config.access
    );
    const port = await listen(
        server, config.host, config.port, PORT_ENV
    );
    const { auth, hosts, origins } = config.access;
    logger.info(`mcp on http://${config.host}:${port}/mcp`, {
        access: auth ? 'a bearer token' : 'this computer only',
        hosts,
        origins
    });
    for (const signal of ['SIGINT', 'SIGTERM'] as const) {
        process.once(signal, () => {
            logger.info(`${signal}: closing`);
            server.close();
            server.closeIdleConnections();
        });
    }
}

function readFlags(args: string[]) {
    return parseArgs({
        args,
        allowPositionals: true,
        options: {
            ...TUNNEL_FLAGS,
            http: { type: 'boolean', default: false },
            version: { type: 'boolean', short: 'v' }
        }
    });
}

async function main(args: string[]): Promise<void> {
    const { values: flags, positionals: [command, ...rest] } =
        readFlags(args);
    const isTunnel = command === 'tunnel';
    if ((command && !isTunnel) || rest.length) {
        throw new Error(`Unknown command. Try ${COMMAND} --help`);
    }
    if (!isTunnel && (flags.via || flags.url || flags.forget)) {
        throw new Error('--via, --url and --forget go with '
            + `"${COMMAND} tunnel"`);
    }
    if (flags.version) {
        process.stdout.write(`${VERSION}\n`);
        return;
    }
    if (flags.help && !isTunnel) {
        process.stdout.write(HELP);
        return;
    }
    const config = readConfig(process.env);
    const tunnel = tunnelFor(config);
    if (flags.help) {
        process.stdout.write(tunnelHelp(tunnel));
        return;
    }
    if (flags.forget) {
        forgetTunnel(tunnel);
        return;
    }
    const all = defineMcp(config);
    const readOnly = flags['read-only'];
    if (isTunnel) {
        await runTunnel(tunnel, { definition: all }, { ...flags, readOnly });
        return;
    }
    const definition = readOnly ? onlyReads(all) : all;
    logOutgoing();
    if (flags.http) {
        await serveHttp(config, definition);
        return;
    }
    keepStdoutForTheProtocol();
    logger.debug('mcp on stdio');
    serveStdio(() => makeServer(definition), {
        onerror: err => logger.warn(`mcp on stdio: ${err.message}`)
    });
}

function reasonOf(err: unknown): string {
    if (err instanceof ZodError) {
        return `The configuration is wrong:\n${prettifyError(err)}`;
    }
    return err instanceof Error ? err.message : String(err);
}

main(process.argv.slice(2)).catch((err: unknown) => {
    process.stderr.write(`${COMMAND}: ${reasonOf(err)}\n`);
    process.exitCode = 1;
});

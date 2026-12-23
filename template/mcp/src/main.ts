import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { prettifyError, ZodError } from 'zod';
import { PORT_ENV, readConfig, type Config } from './config.js';
import { listen, makeHttpServer } from './http.js';
import { makeLogger, type Logger } from './logger.js';
import { makeRegistry, NAME } from './registry.js';
import { ROOT, STATE, VERSION } from './root.js';
import { makeServer, type Parts } from './server.js';
import * as terminal from './terminal.js';
import {
    forgetTunnel, runTunnel, tunnelHelp, type TunnelApp
} from './tunnel/command.js';
import { onlyReads } from './tunnel/door.js';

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
"node" and the args are ["${path.join(ROOT, `bin/${COMMAND}.cjs`)}"].

The variables are in .env.sample, next to package.json.
`;

function loadEnvFile(): void {
    const file = path.join(ROOT, '.env');
    if (fs.existsSync(file)) {
        process.loadEnvFile(file);
    }
}

const tunnelFor = ({ port, logLevel }: Config): TunnelApp => ({
    name: '{{PROJECT_NAME}}',
    command: `${COMMAND} tunnel`,
    folder: path.join(STATE, 'tunnel'),
    port,
    portEnv: PORT_ENV,
    terminal,
    log: makeLogger(logLevel)
});

async function serveHttp(
    config: Config, parts: Parts, log: Logger
): Promise<void> {
    const server = makeHttpServer(
        () => makeServer(parts), { ...config.access, log }
    );
    const port = await listen(server, config.host, config.port);
    const { auth, hosts, origins } = config.access;
    log.info(`mcp on http://${config.host}:${port}/mcp`, {
        access: auth ? 'a bearer token' : 'this computer only',
        hosts,
        origins
    });
    for (const signal of ['SIGINT', 'SIGTERM'] as const) {
        process.once(signal, () => {
            log.info(`${signal}: closing`);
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
            http: { type: 'boolean', default: false },
            'read-only': { type: 'boolean', default: false },
            via: { type: 'string' },
            url: { type: 'string' },
            forget: { type: 'boolean', default: false },
            help: { type: 'boolean', short: 'h' },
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
    if (!isTunnel && (flags.via ?? flags.url ?? (flags.forget || undefined))) {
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
    loadEnvFile();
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
    const all = makeRegistry(config);
    const readOnly = flags['read-only'];
    if (isTunnel) {
        await runTunnel(tunnel, { parts: all }, { ...flags, readOnly });
        return;
    }
    const parts = readOnly ? onlyReads(all) : all;
    const log = makeLogger(config.logLevel);
    if (flags.http) {
        await serveHttp(config, parts, log);
        return;
    }
    console.log = console.error;
    log.debug('mcp on stdio');
    serveStdio(() => makeServer(parts), {
        onerror: err => log.warn(`mcp on stdio: ${err.message}`)
    });
}

main(process.argv.slice(2)).catch((err: unknown) => {
    const reason = err instanceof ZodError
        ? `The configuration is wrong:\n${prettifyError(err)}`
        : err instanceof Error ? err.message : String(err);
    process.stderr.write(`${COMMAND}: ${reason}\n`);
    process.exitCode = 1;
});

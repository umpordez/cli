import fs from 'node:fs';
import path from 'node:path';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { prettifyError, ZodError } from 'zod';
import { readConfig, type Config } from './config.js';
import { listen, makeHttpServer } from './http.js';
import { makeLogger, type Logger } from './logger.js';
import { makeRegistry, NAME } from './registry.js';
import { ROOT, VERSION } from './root.js';
import { makeServer } from './server.js';

const COMMAND = '{{PROJECT_SLUG}}-mcp';
const FLAGS = ['--http', '--help', '--version'];

const HELP = `${COMMAND} ${VERSION}
{{PROJECT_NAME}} for the AI app you use, over MCP.

  ${COMMAND}
      speaks MCP on stdin and stdout: an AI app runs it
  ${COMMAND} --http
      listens at /mcp, on {{ENV_PREFIX}}_MCP_HOST and
      {{ENV_PREFIX}}_MCP_PORT (127.0.0.1:{{MCP_PORT}})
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

async function serveHttp(config: Config, log: Logger): Promise<void> {
    const parts = makeRegistry(config);
    const server = makeHttpServer(() => makeServer(parts), config.access);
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

async function main(args: string[]): Promise<void> {
    const unknown = args.find(arg => !FLAGS.includes(arg));
    if (unknown) {
        throw new Error(`Unknown option ${unknown}. Try ${COMMAND} --help`);
    }
    if (args.includes('--help')) {
        process.stdout.write(HELP);
        return;
    }
    if (args.includes('--version')) {
        process.stdout.write(`${VERSION}\n`);
        return;
    }
    loadEnvFile();
    const config = readConfig(process.env);
    const log = makeLogger(config.logLevel);
    if (args.includes('--http')) {
        await serveHttp(config, log);
        return;
    }
    console.log = console.error;
    log.debug('mcp on stdio');
    const parts = makeRegistry(config);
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

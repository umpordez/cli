import fs from 'node:fs';
import path from 'node:path';
import { prettifyError, ZodError } from 'zod';
import { makeMcp, NAME } from './app.js';
import { readConfig, type Config } from './config.js';
import { listen, makeHttpServer } from './http-server.js';
import { makeLogger, type Logger } from './logger.js';
import { serveStdio } from './protocol/stdio.js';
import { ROOT, VERSION } from './root.js';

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
    const server = makeHttpServer(makeMcp(config), `${NAME}-mcp`, config);
    const port = await listen(server, config.host, config.port);
    log.info(`mcp on http://${config.host}:${port}/mcp`, {
        access: config.token ? 'bearer' : 'this computer only',
        hosts: config.allowedHosts,
        origins: config.allowedOrigins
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
    await serveStdio(makeMcp(config), process.stdin, process.stdout);
}

main(process.argv.slice(2)).catch((err: unknown) => {
    const reason = err instanceof ZodError
        ? `The configuration is wrong:\n${prettifyError(err)}`
        : err instanceof Error ? err.message : String(err);
    process.stderr.write(`${COMMAND}: ${reason}\n`);
    process.exitCode = 1;
});

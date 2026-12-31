import { once } from 'node:events';
import path from 'node:path';
import {
    ask, askSecret, canAsk, choose, confirm
} from '#root/console/ask.js';
import { bold, dim, mark } from '#root/console/style.js';
import { listen } from '../http.js';
import { onlyReads, type Parts } from '../server.js';
import { Grants } from './grants.js';
import { openTunnel, tunnelIn } from './openai.js';
import type { Share } from './oauth.js';
import { makeShareServer } from './share.js';
import {
    addressIn, arrives, RELAYS, relayArgs, serverArgs, SshTunnel,
    type Relay
} from './ssh.js';
import {
    appsFile, forgetWay, readWay, saveWay, type OpenAiWay, type Way
} from './way.js';

export const TUNNEL_FLAGS = {
    via: { type: 'string' },
    url: { type: 'string' },
    'read-only': { type: 'boolean', default: false },
    forget: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false }
} as const;

export interface TunnelApp {
    name: string;
    command: string;
    folder: string;
    port: number;
    portEnv: string;
}

export interface TunnelAsked {
    via?: string | undefined;
    url?: string | undefined;
    readOnly: boolean;
}

export interface TunnelServes {
    parts: Parts;
    facts?: Record<string, string>;
}

const EXAMPLE = 'https://mcp.example.com';

export function tunnelHelp(
    { name, command, port }: TunnelApp, options = ''
): string {
    return `${bold(command)}
ChatGPT and claude.ai in the browser run on the servers of someone else.
This gives them a way to ${name}. There is nothing to install, and
no port opens in your house.

  ${command}
      asks which way the first time, and keeps it

${bold('For ChatGPT, to use every day')}
  --via openai          the tunnel of OpenAI. No public address: OpenAI
                        lets in who can use the tunnel, so pick only a
                        workspace of yours. It asks for a tunnel and a
                        key the first time, and the id never changes

${bold('For any app, with a server of yours')}
  --via you@server --url ${EXAMPLE}
                        over the ssh you already have. The address never
                        changes. There, with Caddy, it takes only this:

                          mcp.example.com {
                              reverse_proxy 127.0.0.1:${port}
                          }

${bold('For any app, to try it now')}, over ssh, with no account
  --via pinggy          closes after 60 minutes
  --via localhost.run   slower, and the address changes on its own
                        A new address disconnects every app: add it again

${bold('With a tunnel you opened yourself')} (Cloudflare, Tailscale, ngrok)
  --url https://...     take it to http://127.0.0.1:${port}

All but the one of OpenAI have a public address, so there is always a
login: in the app pick OAuth, and type the code of this terminal in the
page that opens. The app only reads, unless you check the box to let it
change things.

${bold('Options')}
  --read-only     nobody gets to change anything, box or no box
  --forget        disconnect every app and forget the way out
${options}
What the app reads goes to whoever makes it. Pinggy, localhost.run and
the like can also read it as it passes, and the keys of the app too.
With OpenAI or a server of yours, nobody else.
`;
}

function outsideAddress(url: string): string {
    const address = URL.parse(url);
    if (address?.protocol !== 'https:' || address.username
        || !['/', '/mcp'].includes(address.pathname)
        || address.search || address.hash) {
        throw new Error(`--url is the address outside, like ${EXAMPLE}`);
    }
    return address.origin;
}

async function askForWay(
    { command }: TunnelApp
): Promise<Pick<TunnelAsked, 'via' | 'url'>> {
    if (!canAsk()) {
        throw new Error('Pick the way with --via. To see them: '
            + `${command} --help`);
    }
    const { via } = await choose('How do the AI apps get here?', [
        {
            via: 'openai', label: 'Only ChatGPT, over the tunnel of OpenAI',
            hint: 'no public address, asks for a key of OpenAI'
        },
        {
            via: 'server', label: 'Any app, over a server of yours',
            hint: 'with ssh and HTTPS, the address never changes'
        },
        {
            via: 'pinggy', label: 'Any app, to try it now, over Pinggy',
            hint: 'no account, 60 minutes, and Pinggy can read what passes'
        }
    ]);
    return via === 'server'
        ? {
            via: await ask('  The server, like you@server: '),
            url: await ask(`  Its address, like ${EXAMPLE}: `)
        }
        : { via };
}

export function wayFrom(
    { via, url }: Pick<TunnelAsked, 'via' | 'url'>
): Pick<Way, 'via' | 'url'> {
    if (via === undefined) {
        return { url: outsideAddress(url ?? '') };
    }
    if (via === 'openai' || Object.hasOwn(RELAYS, via)) {
        if (url) {
            throw new Error(`With --via ${via} there is no --url to give.`);
        }
        return { via };
    }
    if (!/^[^\s-]\S*$/.test(via)) {
        throw new Error('--via is openai, pinggy, localhost.run or '
            + 'you@server.');
    }
    if (!url) {
        throw new Error(`With --via ${via}, give also its address: `
            + `--url ${EXAMPLE}`);
    }
    return { via, url: outsideAddress(url) };
}

async function askForOpenAi(canWrite: boolean): Promise<OpenAiWay> {
    console.log(`
  ${bold('1')}  Create a tunnel, and pick your ChatGPT workspace in it:
     https://platform.openai.com/settings/organization/tunnels
  ${bold('2')}  Create a restricted key, only with Tunnels Read and Use:
     https://platform.openai.com/settings/organization/api-keys
`);
    if (!canAsk()) {
        throw new Error('Run it once in a terminal, to give it the two.');
    }
    const tunnel = tunnelIn(await ask('  Id of the tunnel: '));
    if (!tunnel) {
        throw new Error('That is not the id of a tunnel. It starts with '
            + '"tunnel_".');
    }
    const key = await askSecret('  Key: ');
    if (!/^[\x21-\x7e]+$/.test(key)) {
        throw new Error('That is not a key.');
    }
    const write = canWrite
        && await confirm('  Let ChatGPT change things too?');
    return { tunnel, key, write };
}

const factLines = (facts: Record<string, string>): string[] =>
    Object.entries(facts).map(([label, text]) =>
        `  ${bold(label.padEnd(8))}  ${text}`);

async function overOpenAi(
    app: TunnelApp, { parts, facts = {} }: TunnelServes, canWrite: boolean
): Promise<void> {
    const { folder } = app;
    const given = readWay(folder).openai ?? await askForOpenAi(canWrite);
    const write = given.write && canWrite;
    const stop = new AbortController();
    const { name, ended } = await openTunnel(
        write ? parts : onlyReads(parts), given, stop.signal
    );
    saveWay(folder, { via: 'openai', openai: given });
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
        process.once(signal, () => stop.abort());
    }
    console.log(['', `  ${mark('ok')} Connected to OpenAI, tunnel `
        + `${bold(name)}. ${write ? 'It reads and changes.'
            : 'It only reads.'}`,
    ...factLines(facts),
    '', '  Once, in https://chatgpt.com/plugins: +, Add custom MCP server,',
    `  Connection: ${bold('Tunnel')}, paste ${bold(given.tunnel)}`,
    `  Authentication: ${bold('No authentication')}`, '',
    dim('  Ctrl+C closes it.'), ''].join('\n'));
    await ended;
}

class AddressTunnel {
    private loginCode = '';
    private port = 0;
    private readonly share: Share;

    constructor(
        private readonly app: TunnelApp,
        private readonly served: TunnelServes,
        canWrite: boolean,
        private readonly way: Pick<Way, 'via' | 'url'>
    ) {
        this.share = {
            app: app.name, address: way.url ?? '', canWrite,
            grants: new Grants(
                appsFile(app.folder),
                (code, connected) => this.showNewCode(code, connected)
            )
        };
    }

    async run(): Promise<void> {
        const { folder, port, portEnv } = this.app;
        const server = makeShareServer(this.served.parts, this.share);
        this.port = await listen(server, '127.0.0.1', port, portEnv);
        saveWay(folder, { openai: readWay(folder).openai, ...this.way });
        this.open();
        await once(server, 'close');
    }

    private open(): void {
        const { via } = this.way;
        const relay = via ? RELAYS[via] : undefined;
        if (relay) {
            this.openOverRelay(relay);
            return;
        }
        if (via) {
            new SshTunnel(serverArgs(via, this.port)).keepOpen();
        }
        void this.showAddress(this.share.address);
    }

    private openOverRelay(relay: Relay): void {
        console.log(dim(`  Opening it with ssh, over ${this.way.via}. Whoever `
            + 'runs it can read what passes.'));
        const knownHosts = path.join(this.app.folder, 'known_hosts');
        new SshTunnel(
            relayArgs(relay, this.port, knownHosts),
            output => this.changeAddress(addressIn(output, relay))
        ).keepOpen();
    }

    private changeAddress(address: string | undefined): void {
        if (!address || address === this.share.address) {
            return;
        }
        if (this.share.address) {
            console.log(`  ${mark('warn')} The address changed. Add the `
                + 'new one in the AI app.');
        }
        this.share.address = address;
        this.share.grants.disconnectAll();
        void this.showAddress(address);
    }

    private showNewCode(code: string, connected?: string): void {
        this.loginCode = code;
        if (connected) {
            console.log(`  ${mark('ok')} ${connected} connected. The code `
                + `for another one: ${bold(code)}`);
        }
    }

    private async showAddress(address: string): Promise<void> {
        console.log(['', ...factLines({
            Address: `${address}/mcp`, Code: this.loginCode,
            ...this.served.facts
        }), '', '  In ChatGPT, https://chatgpt.com/plugins: +, Add custom '
            + 'MCP server,', '  paste the address, OAuth, and type the code.',
        '', dim('  Ctrl+C closes it. To disconnect every app: '
            + `${this.app.command} --forget`), ''].join('\n'));
        const problem = await arrives(address);
        if (address !== this.share.address) {
            return;
        }
        console.log(problem === undefined
            ? `  ${mark('ok')} It answers from outside.`
            : `  ${mark('warn')} ${address} does not get here: ${problem}. `
                + `See if it goes to 127.0.0.1:${this.port}.`);
    }
}

export function forgetTunnel({ folder }: TunnelApp): void {
    const { apps, hadKey } = forgetWay(folder);
    console.log(`Disconnected: ${apps}. To let an app in again, add it `
        + `again there.${hadKey ? ' The key of OpenAI is gone from here, '
            + 'delete it there too.' : ''}`);
}

export async function runTunnel(
    app: TunnelApp, serves: TunnelServes, asked: TunnelAsked
): Promise<void> {
    const saved = readWay(app.folder);
    const isNew = asked.via !== undefined || asked.url !== undefined;
    const isKept = saved.via !== undefined || saved.url !== undefined;
    const known = isNew ? asked : isKept && saved;
    const way = wayFrom(known || await askForWay(app));
    const canWrite = !asked.readOnly
        && serves.parts.tools.some(({ changes }) => changes);
    await (way.via === 'openai'
        ? overOpenAi(app, serves, canWrite)
        : new AddressTunnel(app, serves, canWrite, way).run());
}

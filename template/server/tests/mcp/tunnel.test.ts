import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { text as textOf } from 'node:stream/consumers';
import { mock, test, type TestContext } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import {
    Client, StreamableHTTPClientTransport
} from '@modelcontextprotocol/client';
import { z } from 'zod';
import { listen } from '#apps/mcp/runtime/http.js';
import { onlyReads, type McpDefinition } from '#apps/mcp/runtime/server.js';
import { tool } from '#apps/mcp/runtime/tool.js';
import { checkTunnel } from '#apps/mcp/runtime/tunnel/command.js';
import { Grants } from '#apps/mcp/runtime/tunnel/grants.js';
import {
    limitOf, openTunnel, tunnelIn, TunnelRefused
} from '#apps/mcp/runtime/tunnel/openai.js';
import { makeShareServer } from '#apps/mcp/runtime/tunnel/share.js';
import {
    addressIn, relayArgs, RELAYS, serverArgs
} from '#apps/mcp/runtime/tunnel/ssh.js';
import {
    appsFile, forgetSavedTunnel, readSavedTunnel, saveTunnel
} from '#apps/mcp/runtime/tunnel/saved-tunnel.js';

const ADDRESS = 'https://mcp.example.com';
const BACK = 'https://chatgpt.com/connector_platform_oauth_redirect';
const VERIFIER = 'v'.repeat(50);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

const named = (name: string, changes = false) => tool({
    name, about: name, changes, input: z.object({}), run: async () => name
});

const PARTS: McpDefinition = {
    name: 'test-mcp', version: '1.2.3', guide: 'Look first',
    tools: [named('look'), named('move', true)],
    explain: String
};

const tokens = z.object({
    access_token: z.string(), refresh_token: z.string(), scope: z.string()
});

function logged(t: TestContext): string[] {
    const lines: string[] = [];
    for (const method of ['log', 'warn', 'error'] as const) {
        t.mock.method(console, method, (line: string) => {
            lines.push(`${method} ${line}`);
        });
    }
    return lines;
}

async function shared(t: TestContext, canWrite = true) {
    const lines = logged(t);
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tunnel-'));
    const file = appsFile(folder);
    let code = '';
    const grants = new Grants(file, next => {
        code = next;
    });
    const server = makeShareServer(
        PARTS, { app: 'Test <App>', address: ADDRESS, grants, canWrite }
    );
    const url = `http://127.0.0.1:${await listen(server, '127.0.0.1', 0)}`;
    t.after(() => {
        server.close();
        server.closeAllConnections();
        fs.rmSync(folder, { recursive: true });
    });

    const disconnectAll = () => grants.disconnectAll();
    const register = (redirect = BACK, name = 'ChatGPT') =>
        fetch(`${url}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                client_name: name, redirect_uris: [redirect]
            })
        });
    const { client_id: client } = z.object({ client_id: z.string() })
        .parse(await (await register()).json());

    const question = (changes: Record<string, string> = {}) =>
        `${url}/authorize?${new URLSearchParams({
            response_type: 'code', client_id: client, redirect_uri: BACK,
            code_challenge: CHALLENGE, code_challenge_method: 'S256',
            resource: `${ADDRESS}/mcp`, state: 'a&b', ...changes
        })}`;
    const answer = (
        typed: string, write = false, origin = ADDRESS
    ) => fetch(question(), {
        method: 'POST', redirect: 'manual', headers: { Origin: origin },
        body: new URLSearchParams({
            code: typed, ...write ? { write: 'on' } : {}
        })
    });
    const token = (body: Record<string, string>) => fetch(`${url}/token`, {
        method: 'POST',
        body: new URLSearchParams({ client_id: client, ...body })
    });
    async function approve(write = false) {
        const back = new URL(
            (await answer(code, write)).headers.get('Location') ?? ''
        );
        return back.searchParams;
    }
    const exchange = (given: string, changes: Record<string, string> = {}) =>
        token({
            grant_type: 'authorization_code', code: given,
            redirect_uri: BACK, code_verifier: VERIFIER, ...changes
        });
    const connect = async (write = false) => tokens.parse(
        await (await exchange((await approve(write)).get('code') ?? ''))
            .json()
    );
    const renew = (refresh: string) =>
        token({ grant_type: 'refresh_token', refresh_token: refresh });
    const call = (bearer?: string) => fetch(`${url}/mcp`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream',
            ...bearer ? { Authorization: `Bearer ${bearer}` } : {}
        },
        body: JSON.stringify({
            jsonrpc: '2.0', id: 1, method: 'initialize', params: {
                protocolVersion: '2025-06-18', capabilities: {},
                clientInfo: { name: 'test', version: '1' }
            }
        })
    });
    async function names(bearer: string) {
        const app = new Client(
            { name: 'test', version: '1' },
            { versionNegotiation: { mode: 'auto' } }
        );
        await app.connect(new StreamableHTTPClientTransport(
            new URL(`${url}/mcp`),
            { requestInit: {
                headers: { Authorization: `Bearer ${bearer}` }
            } }
        ));
        const { tools } = await app.listTools();
        await app.close();
        return tools.map(({ name }) => name);
    }
    return {
        url, folder, file, register, question, answer, approve, exchange,
        connect, renew, call, names, disconnectAll, lines, code: () => code
    };
}

const statusFor = (url: string, headers: http.OutgoingHttpHeaders) =>
    new Promise<number | undefined>((resolve, reject) => {
        http.get(url, { headers }, res => {
            res.resume();
            resolve(res.statusCode);
        }).on('error', reject);
    });

test('tunnel: nothing without a token, and it says where to get one',
    async t => {
        const { url, call } = await shared(t);
        const refused = await call();
        assert.equal(refused.status, 401);
        assert.match(refused.headers.get('WWW-Authenticate') ?? '',
            /resource_metadata="https:\/\/mcp\.example\.com\/\.well-known/);
        assert.equal((await call('made-up')).status, 401);
        assert.equal((await fetch(`${url}/mcp`)).status, 401);
        assert.deepEqual(
            await (await fetch(`${url}/health`)).json(),
            { ok: true, app: 'test-mcp' }
        );

        const about = await (await fetch(
            `${url}/.well-known/oauth-protected-resource/mcp`
        )).json() as { resource: string; authorization_servers: string[] };
        assert.equal(about.resource, `${ADDRESS}/mcp`);
        assert.deepEqual(about.authorization_servers, [ADDRESS]);
        const login = await (await fetch(
            `${url}/.well-known/oauth-authorization-server`
        )).json() as {
            issuer: string; code_challenge_methods_supported: string[];
        };
        assert.equal(login.issuer, ADDRESS);
        assert.deepEqual(login.code_challenge_methods_supported, ['S256']);
    });

test('tunnel: answers to its own address and to no other', async t => {
    const { url } = await shared(t);
    const about = `${url}/.well-known/oauth-protected-resource`;
    const at = (Host: string) => statusFor(about, { Host });
    assert.equal(await at('mcp.example.com'), 200);
    assert.equal(await at('evil.example'), 403);
    assert.equal(
        await statusFor(about, { Origin: 'https://evil.example' }), 403
    );
});

test('tunnel: each request is a line, with nothing of the login', async t => {
    const { connect, code, lines } = await shared(t);
    const typed = code();
    const { access_token, refresh_token } = await connect();
    const isDone = () => lines.some(line => line.includes('/token : '));
    const until = Date.now() + 5000;
    while (!isDone() && Date.now() < until) {
        await sleep(5);
    }
    const all = lines.join('\n');
    assert.match(all, new RegExp('^log \\d{4}-[\\dT:.-]+Z ~ \\{\\w+\\} '
        + 'r=\\w{8} \\{tunnel\\} 127\\.0\\.0\\.1 POST /authorize '
        + ': http=303 \\d+ms$', 'm'));
    assert.match(all, /POST \/token : http=200 /);
    for (const secret of [
        '?', 'state', CHALLENGE, VERIFIER, typed, access_token, refresh_token
    ]) {
        assert.ok(!all.includes(secret), secret);
    }
});

test('tunnel: reads by default, changes only if the box is checked',
    async t => {
        const { connect, names } = await shared(t);
        const reads = await connect();
        assert.equal(reads.scope, 'read');
        assert.deepEqual(await names(reads.access_token), ['look']);
        const writes = await connect(true);
        assert.deepEqual(await names(writes.access_token),
            ['look', 'move']);
    });

test('tunnel --read-only: the box does not count', async t => {
    const { connect, names, question } = await shared(t, false);
    assert.doesNotMatch(
        await (await fetch(question())).text(), /type="checkbox"/
    );
    const { access_token } = await connect(true);
    assert.deepEqual(await names(access_token), ['look']);
});

test('tunnel: only with the code of the terminal, once', async t => {
    const { answer, code, approve, exchange } = await shared(t);
    const first = code();
    const wrong = await answer('AAAAA-AAAAA');
    assert.equal(wrong.status, 403);
    assert.equal(wrong.headers.get('Location'), null);
    assert.equal(
        (await answer(first, false, 'https://evil.example')).status, 403
    );

    const back = await approve();
    assert.equal(back.get('state'), 'a&b');
    assert.equal(back.get('iss'), ADDRESS);
    assert.notEqual(code(), first);
    assert.equal((await answer(first)).status, 403);

    const given = back.get('code') ?? '';
    assert.equal((await exchange(given)).status, 200);
    assert.equal((await exchange(given)).status, 400);
});

test('tunnel: the code of the app needs its verifier and its address',
    async t => {
        const { approve, exchange } = await shared(t);
        for (const changes of [
            { code_verifier: 'x'.repeat(50) },
            { redirect_uri: 'https://chatgpt.com/other' },
            { resource: 'https://other.example/mcp' }
        ]) {
            const given = (await approve()).get('code') ?? '';
            assert.equal((await exchange(given, changes)).status, 400);
        }
    });

test('tunnel: sends the person only to an app it knows', async t => {
    const { register, question } = await shared(t);
    for (const address of [
        'https://evil.example/', 'https://chatgpt.com.evil.example/',
        'https://chatgpt.com@evil.example/', 'http://chatgpt.com/',
        'javascript:alert(1)'
    ]) {
        assert.equal((await register(address)).status, 400, address);
    }
    assert.equal((await register('http://localhost:9/cb')).status, 201);
    assert.equal((await fetch(question({
        redirect_uri: 'https://chatgpt.com/other'
    }))).status, 400);
    assert.equal((await fetch(question({
        code_challenge_method: 'plain'
    }))).status, 400);
    assert.equal((await fetch(question({
        client_id: 'made.up'
    }))).status, 401);
});

test('tunnel: a login takes a small form, with each field once', async t => {
    const { url, question, code } = await shared(t);
    const post = (body: string, type: string, to = question()) =>
        fetch(to, { method: 'POST', body, headers: { 'Content-Type': type } });
    const form = 'application/x-www-form-urlencoded';
    assert.equal(
        (await post(`{"code":"${code()}"}`, 'application/json')).status, 415
    );
    assert.equal(
        (await post(`code=${'A'.repeat(20_000)}`, form)).status, 413
    );
    assert.equal((await post(`code=A&code=${code()}`, form)).status, 400);
    assert.equal((await fetch(`${question()}&state=other`)).status, 400);
    assert.equal(
        (await post('{', 'application/json', `${url}/register`)).status, 400
    );
});

test('tunnel: the way out is checked before anything opens', () => {
    assert.deepEqual(checkTunnel({ via: 'pinggy' }), { via: 'pinggy' });
    assert.deepEqual(
        checkTunnel({ via: 'me@server', url: `${ADDRESS}/mcp` }),
        { via: 'me@server', url: ADDRESS }
    );
    for (const wrong of [
        {}, { url: 'http://mcp.example.com' }, { url: `${ADDRESS}/other` },
        { via: '-oProxyCommand=x', url: ADDRESS }, { via: 'me@server' },
        { via: 'pinggy', url: ADDRESS }
    ]) {
        assert.throws(() => checkTunnel(wrong), JSON.stringify(wrong));
    }
});

test('tunnel: the name of an app is text, and the page runs no script',
    async t => {
        const { register, question } = await shared(t);
        const { client_id } = await (await register(
            BACK, '<script>alert(1)</script>'
        )).json() as { client_id: string };
        const page = await fetch(question({ client_id }));
        const html = await page.text();
        assert.doesNotMatch(html, /<script|<App>/);
        assert.match(html, /Test &lt;App&gt;/);
        const policy = page.headers.get('Content-Security-Policy') ?? '';
        assert.match(policy, /default-src 'none'/);
        assert.match(policy, /frame-ancestors 'none'/);
        assert.equal(page.headers.get('Referrer-Policy'), 'same-origin');
    });

test('tunnel: keys end, change, and an old one closes the door', async t => {
    const { connect, renew, call } = await shared(t);
    const first = await connect();
    assert.equal((await call(first.access_token)).status, 200);
    const second = tokens.parse(
        await (await renew(first.refresh_token)).json()
    );
    assert.equal((await call(first.access_token)).status, 401);
    assert.equal((await call(second.access_token)).status, 200);
    assert.equal((await renew(first.refresh_token)).status, 400);
    assert.equal((await call(second.access_token)).status, 200);

    const now = Date.now();
    const clock = mock.method(Date, 'now', () => now + 61 * 60_000);
    try {
        assert.equal((await call(second.access_token)).status, 401);
        assert.equal((await renew(first.refresh_token)).status, 400);
        assert.equal((await renew(second.refresh_token)).status, 400);
    } finally {
        clock.mock.restore();
    }
});

test('tunnel: what is kept opens nothing, and forget disconnects', async t => {
    const { connect, call, folder, file } = await shared(t);
    const { access_token, refresh_token } = await connect();
    const kept = fs.readFileSync(file, 'utf8');
    assert.ok(!kept.includes(access_token));
    assert.ok(!kept.includes(refresh_token));
    if (process.platform !== 'win32') {
        assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    }
    saveTunnel(folder, { via: 'openai', openai: {
        tunnel: 'tunnel_x', key: 'sk-test', write: false
    } });
    assert.equal(readSavedTunnel(folder).via, 'openai');
    assert.deepEqual(forgetSavedTunnel(folder), { apps: 1, hadKey: true });
    assert.deepEqual(readSavedTunnel(folder), {});
    assert.equal((await call(access_token)).status, 401);
});

test('tunnel: ssh listens on the server only for the server', () => {
    const args = serverArgs('me@server', 5860);
    assert.deepEqual(args.slice(-4),
        ['-R', '127.0.0.1:5860:127.0.0.1:5860', '--', 'me@server']);
    assert.ok(args.includes('ExitOnForwardFailure=yes'));
});

test('tunnel: a relay gets no key and no name, and its address is read',
    () => {
        const relay = RELAYS['localhost.run'];
        assert.ok(relay);
        const args = relayArgs(relay, 5860, '/a b/known_hosts');
        assert.ok(args.includes('PubkeyAuthentication=no'));
        assert.ok(args.includes('UserKnownHostsFile="/a b/known_hosts"'));
        assert.deepEqual(args.slice(-4),
            ['-R', '80:127.0.0.1:5860', '--', 'nokey@localhost.run']);
        assert.equal(addressIn('see https://admin.localhost.run/ '
            + '\u001b[1mhttps://67a0.app.lhr.life\u001b[0m', relay),
        'https://67a0.app.lhr.life');
        assert.equal(addressIn('https://a.lhr.life https://b.lhr.life',
            relay), 'https://b.lhr.life');
        assert.equal(addressIn('https://localhost.run/docs', relay),
            undefined);
    });

test('tunnel: the id and the time OpenAI gives', () => {
    const id = `tunnel_${'a1'.repeat(16)}`;
    assert.equal(tunnelIn(`https://x.example/${id}?a=1`), id);
    assert.equal(tunnelIn('tunnel_short'), undefined);
    assert.equal(limitOf('30s'), 30_000);
    assert.equal(limitOf('4500ms'), 4500);
    assert.equal(limitOf('0s'), 0);
    for (const odd of ['1m30s', '-1s', ' 1s', undefined, null]) {
        assert.equal(limitOf(odd), 120_000);
    }
});

async function openAi(t: TestContext, commands: object[], status = 200) {
    const lines = logged(t);
    const given: { body: Record<string, unknown>; shard: unknown }[] = [];
    const hints: unknown[] = [];
    let isTold = false;
    let failures = 1;
    async function reply(
        req: http.IncomingMessage, res: http.ServerResponse
    ) {
        const body = await textOf(req);
        if (req.headers.authorization !== 'Bearer sk-test') {
            res.writeHead(401).end();
        } else if (req.url?.endsWith('/response')) {
            if (failures-- > 0) {
                res.writeHead(503).end();
                return;
            }
            given.push({
                body: JSON.parse(body),
                shard: req.headers['x-tunnel-shard-token']
            });
            res.end('{"status":"ok"}');
        } else if (req.url?.includes('/poll')) {
            hints.push(req.headers['x-tunnel-shard-token']);
            res.setHeader('X-Tunnel-Shard-Token', 'hint');
            if (isTold) {
                setTimeout(() => res.writeHead(204).end(), 20);
                return;
            }
            isTold = true;
            res.end(JSON.stringify({ commands }));
        } else {
            res.writeHead(status).end('{"name":"mine"}');
        }
    }
    const server = http.createServer((req, res) => void reply(req, res));
    const base = `http://127.0.0.1:${await listen(server, '127.0.0.1', 0)}`;
    const stop = new AbortController();
    t.after(() => {
        stop.abort();
        server.close();
        server.closeAllConnections();
    });
    const open = (key = 'sk-test') => openTunnel(
        onlyReads(PARTS), { tunnel: 'tunnel_x', key, base },
        stop.signal
    );
    return { given, hints, stop, open, lines };
}

const rpc = (request_id: string, jsonrpc: object, more: object = {}) => ({
    request_id, shard_token: `shard-${request_id}`, channel: 'main',
    command_type: 'jsonrpc', response_timeout: '30s',
    jsonrpc: { jsonrpc: '2.0', ...jsonrpc }, ...more
});

test('tunnel --via openai: answers each call where it came from',
    async t => {
        const { given, hints, stop, open, lines } = await openAi(t, [
            rpc('list', { id: 7, method: 'tools/list', params: {} }),
            rpc('call', {
                id: 'c', method: 'tools/call',
                params: { name: 'look', arguments: { q: 'private' } }
            }),
            rpc('write', {
                id: 'w', method: 'tools/call',
                params: { name: 'move', arguments: {} }
            }),
            rpc('odd', {
                id: 'o', method: 'tools/call',
                params: { name: `a\n\u001b[2J${'b'.repeat(99)}` }
            }),
            rpc('note', { method: 'notifications/initialized' }),
            rpc('late', { id: 9, method: 'tools/list' },
                { response_timeout: '0s' }),
            { request_id: 'end', shard_token: 'shard-end',
                command_type: 'session_termination' },
            { request_id: 'new', shard_token: 's', command_type: 'other' },
            { odd: true }
        ]);
        const { name, ended } = await open();
        assert.equal(name, 'mine');
        const until = Date.now() + 5000;
        while (given.length < 6 && Date.now() < until) {
            await sleep(20);
        }
        stop.abort();
        await ended;

        function of(id: string) {
            const found = given.find(({ body }) => body.request_id === id);
            assert.ok(found, id);
            assert.equal(found.shard, `shard-${id}`);
            return found.body;
        }
        assert.equal(given.length, 6);
        const list = of('list');
        assert.equal(list.resp_type, 'jsonrpc_response');
        assert.equal(list.resp_code, 200);
        assert.equal(list.channel, 'main');
        assert.match(JSON.stringify(list.resp_json), /"id":7/);
        assert.match(JSON.stringify(list.resp_json), /"look"/);
        assert.doesNotMatch(JSON.stringify(list.resp_json), /"move"/);
        assert.match(JSON.stringify(of('call').resp_json), /look/);
        assert.match(JSON.stringify(of('write').resp_json), /not found/i);
        assert.equal(of('note').resp_type, 'notify_ack');
        assert.equal(of('end').resp_type, 'session_termination_response');
        assert.equal(hints[0], undefined);
        assert.equal(hints[1], 'hint');

        const calls = lines.filter(line => / \{tunnel\} .* : /.test(line))
            .map(line => line.replace(/ \S+Z ~ \{\w+\} r=\w+ /, ' ')
                .replace(/ \d+ms$/, ''))
            .sort();
        assert.deepEqual(calls, [
            'log {tunnel} notifications/initialized : http=202',
            'log {tunnel} other : closed',
            'log {tunnel} session_termination : http=204',
            `log {tunnel} tools/call a2J${'b'.repeat(58)} : http=200`,
            'log {tunnel} tools/call look : http=200',
            'log {tunnel} tools/call move : http=200',
            'log {tunnel} tools/list : closed',
            'log {tunnel} tools/list : http=200'
        ]);
        assert.ok(!lines.join().includes('private'));
    });

test('tunnel --via openai: a key that is refused is said so', async t => {
    const { open } = await openAi(t, []);
    await assert.rejects(open('wrong'), TunnelRefused);
    const { open: unknown } = await openAi(t, [], 404);
    await assert.rejects(unknown(), /does not know this tunnel/);
});

test('tunnel: a new address leaves every app out', async t => {
    const { connect, call, renew, approve, exchange, disconnectAll } =
        await shared(t);
    const { access_token, refresh_token } = await connect(true);
    const waiting = (await approve()).get('code') ?? '';
    disconnectAll();
    assert.equal((await call(access_token)).status, 401);
    assert.equal((await renew(refresh_token)).status, 400);
    assert.equal((await exchange(waiting)).status, 400);
    assert.equal((await call((await connect()).access_token)).status, 200);
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import {
    Client, StreamableHTTPClientTransport
} from '@modelcontextprotocol/client';
import pg from 'pg';
import { connectionTo, openDatabase } from '../server/db.js';
import { partsOf } from '../server/mcp/app.js';
import { listen } from '../server/mcp/runtime/http.js';
import { Access } from '../server/mcp/runtime/tunnel/access.js';
import { makeShareServer } from '../server/mcp/runtime/tunnel/door.js';
import { ROOT } from '../server/root.js';
import { makeTools } from '../server/tools.js';

const DATABASE = `${process.env.TEST_DATABASE_URL
    ?? 'postgres://localhost/{{DB_NAME}}_test'}_tunnel`;
const ADDRESS = 'https://mcp.example.com';
const BACK = 'https://chatgpt.com/connector_platform_oauth_redirect';
const VERIFIER = 'v'.repeat(50);

function folderFor(t: TestContext): string {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tunnel-'));
    t.after(() => fs.rmSync(folder, { recursive: true }));
    return folder;
}

const command = (folder: string, ...args: string[]) => spawnSync(
    process.execPath, ['--import', 'tsx', 'cli.ts', 'tunnel', ...args], {
        cwd: ROOT, encoding: 'utf8',
        env: { ...process.env, XDG_CONFIG_HOME: folder, CI: '1' }
    }
);

test('tunnel: an app gets in with the code, and changes only if allowed',
    async t => {
        const db = await openDatabase(DATABASE);
        t.after(() => db.destroy());
        let code = '';
        const access = new Access(
            path.join(folderFor(t), 'apps.json'), next => {
                code = next;
            }
        );
        const server = makeShareServer(partsOf(makeTools(db)), {
            app: '{{PROJECT_SLUG}}', address: ADDRESS, access, canWrite: true
        });
        const url = `http://127.0.0.1:${await listen(server, '127.0.0.1', 0)}`;
        t.after(() => {
            server.close();
            server.closeAllConnections();
        });
        assert.equal(
            (await fetch(`${url}/mcp`, { method: 'POST' })).status, 401
        );

        const { client_id: client } = await (await fetch(`${url}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                client_name: 'ChatGPT', redirect_uris: [BACK]
            })
        })).json() as { client_id: string };
        const question = `${url}/authorize?${new URLSearchParams({
            response_type: 'code', client_id: client, redirect_uri: BACK,
            code_challenge: createHash('sha256').update(VERIFIER)
                .digest('base64url'),
            code_challenge_method: 'S256', resource: `${ADDRESS}/mcp`
        })}`;
        const toolsWith = async (more: Record<string, string>) => {
            const back = await fetch(question, {
                method: 'POST', redirect: 'manual',
                headers: { Origin: ADDRESS },
                body: new URLSearchParams({ code, ...more })
            });
            const given = new URL(back.headers.get('Location') ?? '')
                .searchParams.get('code') ?? '';
            const { access_token: token } = await (
                await fetch(`${url}/token`, {
                    method: 'POST',
                    body: new URLSearchParams({
                        grant_type: 'authorization_code', code: given,
                        client_id: client, redirect_uri: BACK,
                        code_verifier: VERIFIER
                    })
                })
            ).json() as { access_token: string };
            const app = new Client({ name: 'test', version: '1' });
            await app.connect(new StreamableHTTPClientTransport(
                new URL(`${url}/mcp`), { requestInit: {
                    headers: { Authorization: `Bearer ${token}` }
                } }
            ));
            const { tools } = await app.listTools();
            await app.close();
            return tools.map(({ name }) => name);
        };
        const all = makeTools(db);
        assert.deepEqual(
            await toolsWith({}),
            all.filter(({ changes }) => !changes).map(({ name }) => name)
        );
        assert.deepEqual(
            await toolsWith({ write: 'on' }), all.map(({ name }) => name)
        );
    });

test('tunnel: a database it never ran with is refused at the start',
    async t => {
        const empty = `${DATABASE}_empty`;
        const name = new URL(empty).pathname.slice(1);
        const admin = new pg.Client(connectionTo(empty, 'postgres'));
        await admin.connect();
        t.after(() => admin.end());
        await admin.query(`DROP DATABASE IF EXISTS ${name}`);
        await admin.query(`CREATE DATABASE ${name}`);
        const { status, stderr } = command(
            folderFor(t), '--url', ADDRESS, '--db', empty
        );
        await admin.query(`DROP DATABASE ${name}`);
        assert.equal(status, 1);
        assert.match(stderr, /has not run with this database yet/);
    });

test('tunnel: help, forget, and a way out that is wrong', async t => {
    const db = await openDatabase(DATABASE);
    await db.destroy();
    const folder = folderFor(t);
    const help = command(folder, '--help');
    assert.equal(help.status, 0);
    assert.match(help.stdout, /--via openai/);
    const forgotten = command(folder, '--forget');
    assert.equal(forgotten.status, 0);
    assert.match(forgotten.stdout, /Disconnected: 0/);
    const wrong = command(
        folder, '--url', 'http://mcp.example.com', '--db', DATABASE
    );
    assert.equal(wrong.status, 1);
    assert.match(wrong.stderr, /--url is the address outside/);
});

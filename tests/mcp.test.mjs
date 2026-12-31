import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffoldProject } from '../commands/create.mjs';
import { PRESETS, resolveDetails } from '../core/details.mjs';
import { addToProject } from '../commands/add.mjs';
import { MCP_RUNTIME } from '../core/layers.mjs';
import { setInProject } from '../commands/set.mjs';
import { updateProject } from '../commands/update.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'cli.mjs');
const TEMPLATE = path.join(HERE, '..', 'template');
const RUNTIME = [
    'call-log.ts', 'call-name.ts', 'errors.ts', 'http.ts', 'server.ts',
    'stdio.ts', 'token.ts', 'tool.ts',
    ...[
        'command', 'files', 'grants', 'oauth', 'openai', 'page', 'share', 'ssh',
        'way'
    ].map(name => `tunnel/${name}.ts`)
];
const SDK = '@modelcontextprotocol/';
const EXAMPLES = ['count-words', 'find-notes', 'read-note'];
const MCP = 'server/apps/mcp';
const CORE = ['logger.ts', 'redact.ts', 'base-logger.ts',
    'base-request-logger.ts', 'outgoing-log.ts',
    'package.ts', 'state-dir.ts'];
const CONSOLE = ['ask.ts', 'style.ts'];
const log = console.log;
let root;

before(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-mcp-'));
    console.log = () => {};
});

after(() => {
    console.log = log;
    fs.rmSync(root, { recursive: true, force: true });
});

function project(dir) {
    const at = rel => path.join(dir, rel);
    return {
        dir,
        has: rel => fs.existsSync(at(rel)),
        read: rel => fs.readFileSync(at(rel), 'utf8'),
        write: (rel, text) => fs.writeFileSync(at(rel), text),
        manifest: () => JSON.parse(
            fs.readFileSync(at('.umpordez/manifest.json'), 'utf8')
        )
    };
}

async function scaffold(preset, id, answers = {}) {
    const dir = path.join(root, id);
    await scaffoldProject(resolveDetails({
        ...PRESETS[preset].details,
        name: 'Meu App',
        outputDir: dir,
        ...answers
    }));
    return project(dir);
}

function snapshot(dir) {
    const out = {};
    for (const rel of fs.readdirSync(dir, { recursive: true })) {
        const abs = path.join(dir, rel);
        if (/^\.(git|umpordez)(\/|$)/.test(rel)
            || fs.statSync(abs).isDirectory()) {
            continue;
        }
        out[rel] = fs.readFileSync(abs, 'base64');
    }
    return out;
}

const withMcp = preset => ({
    components: { ...PRESETS[preset].details.components, mcp: true }
});

function isSubsequence(lines, of) {
    let at = 0;
    for (const line of of) {
        if (line === lines[at]) {
            at++;
        }
    }
    return at === lines.length;
}

describe('mcp kind', () => {
    it('is a server with one app over core/, and no database',
        async () => {
            const p = await scaffold('mcp', 'kind');
            for (const rel of ['mcp', 'ui', 'mobile', 'seed.sh', 'web',
                'server/apps/api', 'server/apps/shared',
                'server/core/db.ts', 'server/core/models',
                'server/migrations', 'server/i18n']) {
                assert.ok(!p.has(rel), rel);
            }
            for (const rel of [
                'README.md', 'AGENTS.md', 'CLAUDE.md', 'install.sh',
                'dev.sh', 'server/package.json', 'server/.env.sample',
                'server/bin/meu-app-mcp.cjs', 'server/eslint.config.js',
                'server/core/notes.ts',
                ...CORE.map(name => `server/core/${name}`),
                ...CONSOLE.map(name => `server/console/${name}`),
                ...['app', 'registry', 'config', 'auth', 'tools/kit',
                    'resources/notes-index', 'prompts/summarize-note'].map(name => `${MCP}/${name}.ts`),
                ...['e2e', 'http', 'oauth', 'runtime', 'tunnel', ...EXAMPLES]
                    .map(name => `server/tests/mcp/${name}.test.ts`),
                ...RUNTIME.map(name => `${MCP}/runtime/${name}`),
                ...EXAMPLES.map(name => `${MCP}/tools/${name}.ts`)
            ]) {
                assert.ok(p.has(rel), rel);
            }
            assert.equal(p.manifest().preset, 'mcp');

            const registry = p.read('server/apps/mcp/registry.ts');
            for (const name of EXAMPLES) {
                assert.match(registry, new RegExp(`tools/${name}.js`));
            }
            assert.doesNotMatch(p.read('server/.env.sample'), /API_URL/);
        });

    it('the package runs built, with scripts for both transports',
        async () => {
            const p = await scaffold('mcp', 'package');
            const json = JSON.parse(p.read('server/package.json'));
            assert.equal(json.name, 'meu-app-mcp');
            assert.equal(json.type, 'module');
            assert.deepEqual(
                json.bin, { 'meu-app-mcp': 'bin/meu-app-mcp.cjs' }
            );
            for (const script of ['dev:mcp', 'build', 'start', 'start:http',
                'typecheck', 'lint', 'test']) {
                assert.ok(json.scripts[script], script);
            }
            assert.doesNotMatch(json.scripts.start, /--http/);
            assert.match(json.scripts['start:http'], /--http/);
            assert.deepEqual(
                Object.keys(json.dependencies), [
                    ...['client', 'node', 'server'].map(name => SDK + name),
                    'dotenv', 'jose', 'zod'
                ]
            );
            assert.deepEqual(json.files, ['bin', 'dist', 'notes']);
            assert.ok(json.engines.node);
            assert.equal(json.scripts.prepare, undefined);
            for (const step of ['typecheck', 'lint', 'npm test', 'build']) {
                assert.ok(json.scripts.prepublishOnly.includes(step), step);
            }
            assert.match(p.read('server/bin/meu-app-mcp.cjs'),
                /dist\/apps\/mcp\/app\.js/);

            const versions = text => {
                const { dependencies, devDependencies } = JSON.parse(text);
                return { ...dependencies, ...devDependencies };
            };
            const server = versions(fs.readFileSync(
                path.join(TEMPLATE, 'server/package.json'), 'utf8'
            ));
            for (const [dep, range] of
                Object.entries(versions(p.read('server/package.json')))) {
                assert.equal(server[dep] ?? range, range, dep);
            }
        });

    it('HTTP is closed by default, and the docs say what to paste',
        async () => {
            const p = await scaffold('mcp', 'safe', { mcpPort: '7007' });
            const config = p.read('server/apps/mcp/config.ts');
            assert.match(config, /MEU_APP_MCP_HOST: .*default\('127\.0\.0\.1'\)/);
            assert.match(config, /\.default\(7007\)/);
            assert.match(config, /MEU_APP_MCP_TOKEN: z\.string\(\)\s+\.min\(32/);
            const http = p.read('server/apps/mcp/runtime/http.ts');
            for (const guard of [/checkHost/, /corsFor/, /checkToken/,
                /maxRequestBodySize/, /'\/health'/]) {
                assert.match(http, guard);
            }
            assert.doesNotMatch(http, /sessionIdGenerator/);
            const auth = p.read('server/apps/mcp/auth.ts');
            for (const guard of [/isSameToken/, /jwtVerify/,
                /requiredClaims: \['exp'\]/]) {
                assert.match(auth, guard);
            }
            assert.match(config, /MEU_APP_MCP_OAUTH_ISSUER: address/);
            assert.match(
                p.read('server/.env.sample'), /^MEU_APP_MCP_OAUTH_AUDIENCE=$/m
            );
            assert.match(p.read('server/.env.sample'), /^MEU_APP_MCP_PORT=7007$/m);
            assert.match(p.read('server/.env.sample'), /^MEU_APP_MCP_TOKEN=$/m);

            const readme = p.read('README.md');
            assert.match(readme, /## MCP server/);
            assert.match(readme, /^\*\*Add a tool\.\*\*/m);
            assert.match(readme, /MEU_APP_MCP_ALLOWED_ORIGINS/);
            assert.match(readme, /MEU_APP_MCP_OAUTH_ISSUER/);
            assert.match(readme, /oauth-protected-resource/);
            assert.match(readme, /npm publish/);
            assert.match(readme, /"args": \["-y", "meu-app-mcp"\]/);
            assert.doesNotMatch(readme, /MEU_APP_MCP_API_URL/);
            assert.match(readme, /"command": "meu-app-mcp"/);
            assert.match(readme, /"url": "http:\/\/127\.0\.0\.1:7007\/mcp"/);
            assert.doesNotMatch(readme, /Languages:/);
            assert.match(p.read('AGENTS.md'), /skills\/mcp-tool\/SKILL\.md/);
            assert.doesNotMatch(p.read('AGENTS.md'), /## Languages/);
            assert.match(p.read('dev.sh'), /cd server && npm run dev:mcp/);
            assert.match(p.read('install.sh'), /cp server\/\.env\.sample/);
        });

    it('no comments in its code, and no markdown of its own',
        async () => {
            const p = await scaffold('mcp', 'quiet');
            const files = Object.keys(snapshot(p.dir))
                .filter(rel => rel.startsWith('server/'));
            assert.deepEqual(
                files.filter(rel => rel.endsWith('.md')), []
            );
            for (const rel of files.filter(rel => /\.(ts|js|cjs)$/.test(rel))) {
                const comments = p.read(rel).split('\n').filter(line =>
                    /^\s*(\/\/|\/\*|\*)/.test(line)
                    && !/eslint-|@ts-expect-error/.test(line));
                assert.deepEqual(comments, [], rel);
            }
        });

    it('set moves the port, and update is a no-op', async () => {
        const p = await scaffold('mcp', 'port');
        assert.match(p.read('server/apps/mcp/config.ts'), /\.default\(5860\)/);
        await setInProject('mcp-port', '7200', p.dir, { yes: true });
        assert.match(p.read('server/apps/mcp/config.ts'), /\.default\(7200\)/);
        assert.match(p.read('README.md'), /127\.0\.0\.1:7200\/mcp/);
        const before = snapshot(p.dir);
        await updateProject(p.dir, { yes: true });
        assert.deepEqual(snapshot(p.dir), before);
    });

    it('create --preset mcp, and --mcp next to another preset', () => {
        const run = (...args) => execFileSync(
            'node', [CLI, 'create', ...args, '--name', 'Meu App', '--yes'],
            { stdio: 'pipe' }
        ).toString();
        const solo = path.join(root, 'cli-solo');
        const out = run('--preset', 'mcp', '--out', solo);
        assert.match(out, /MCP:/);
        assert.ok(project(solo).has('server/apps/mcp/app.ts'));
        assert.ok(!project(solo).has('server/apps/api'));

        const web = path.join(root, 'cli-web');
        run('--preset', 'web', '--mcp', '--out', web);
        assert.ok(project(web).has('server/apps/mcp/tools/list-accounts.ts'));
        assert.ok(project(web).has('server/package.json'));
        assert.equal(project(web).manifest().details.components.mcp, true);

        assert.throws(() => run('--mcp', '--out', path.join(root, 'none')));
    });
});

describe('add mcp', () => {
    for (const preset of ['local', 'web', 'saas']) {
        it(`${preset}: matches creating with it, and keeps edited files`,
            async () => {
                const grown = await scaffold(preset, `${preset}-grown`);
                assert.ok(!grown.has('mcp'));
                assert.ok(!grown.has('server/apps/mcp'));
                grown.write('README.md', '# mine\n');
                await addToProject('mcp', grown.dir, { yes: true });
                assert.ok(grown.has(`${MCP}/registry.ts`));
                assert.ok(!grown.has('mcp'));
                assert.equal(grown.read('README.md'), '# mine\n');
                assert.equal(
                    grown.manifest().details.components.mcp, true
                );

                const fresh = project(path.join(root, `${preset}-fresh`));
                await scaffoldProject({
                    ...grown.manifest().details, outputDir: fresh.dir
                });
                assert.deepEqual(
                    grown.manifest().details.components,
                    withMcp(preset).components
                );
                grown.write('README.md', fresh.read('README.md'));
                assert.deepEqual(snapshot(grown.dir), snapshot(fresh.dir));

                const before = snapshot(grown.dir);
                await addToProject('mcp', grown.dir, { yes: true });
                await updateProject(grown.dir, { yes: true });
                assert.deepEqual(snapshot(grown.dir), before);
            });
    }

    it('a project without it has no trace of it', async () => {
        const p = await scaffold('web', 'no-mcp');
        for (const [rel, b64] of Object.entries(snapshot(p.dir))) {
            assert.doesNotMatch(rel, /^mcp\//);
            if (/^(README|AGENTS)\.md$|\.sh$/.test(rel)) {
                assert.doesNotMatch(
                    Buffer.from(b64, 'base64').toString(),
                    /\bmcp\/|MCP server|_MCP_/, rel
                );
            }
        }
    });

    it('a project from before it existed stays as it was', async () => {
        const p = await scaffold('web', 'legacy');
        const before = snapshot(p.dir);
        const manifest = p.manifest();
        delete manifest.details.components.mcp;
        delete manifest.details.mcpPort;
        p.write('.umpordez/manifest.json', JSON.stringify(manifest));
        await updateProject(p.dir, { yes: true });
        assert.deepEqual(snapshot(p.dir), before);
    });

    it('with a server it is one more app of it, over the same core',
        async () => {
            const p = await scaffold('web', 'app', withMcp('web'));
            const files = Object.keys(snapshot(p.dir));
            assert.deepEqual(files.filter(rel => /^mcp\//.test(rel)), []);
            for (const rel of ['app.ts', 'create-app.ts', 'registry.ts',
                'routes/index.ts', 'tools/kit.ts', 'runtime/http.ts']) {
                assert.ok(p.has(`server/apps/mcp/${rel}`), rel);
            }
            const json = JSON.parse(p.read('server/package.json'));
            assert.match(json.scripts['dev:mcp'], /apps\/mcp\/app\.ts/);
            assert.match(p.read('server/.env.sample'), /^MCP_PORT=5860$/m);
            assert.match(p.read('dev.sh'), /npm run dev:mcp/);
            for (const rel of files.filter(rel => /\.[jt]sx?$/.test(rel))) {
                assert.doesNotMatch(p.read(rel), /\/\/: (if|end)/, rel);
            }
            const route = p.read('server/apps/mcp/routes/mcp.ts');
            assert.match(route, new RegExp([
                'trySetMcpUser', 'refusedLimit', 'demandMcpToken', 'callLimit'
            ].join(',\\s+')));
        });

    it('without it, a server is what it was', async () => {
        const plain = snapshot((await scaffold('saas', 'app-none')).dir);
        for (const [rel, b64] of Object.entries(plain)) {
            assert.doesNotMatch(rel, /mcp/i);
            if (/^(server|ui\/admin)\/.*\.(ts|tsx|js|json|sample)$/.test(rel)) {
                assert.doesNotMatch(
                    Buffer.from(b64, 'base64').toString(), /mcp/i, rel
                );
            }
        }
    });

    it('adding a server keeps the app where it was, and a tool of the '
        + 'project', async () => {
        const p = await scaffold('mcp', 'moved');
        const mine = `${MCP}/tools/mine.ts`;
        p.write(mine, 'export const mine = 1;\n');
        await addToProject('server', p.dir, { yes: true });
        assert.ok(p.has('server/apps/api/app.ts'));
        assert.ok(p.has(`${MCP}/routes/mcp.ts`));
        assert.ok(p.has(mine));
        assert.ok(!p.has('server/core/notes.ts'));
        assert.ok(!p.has(`${MCP}/auth.ts`));
    });

    it('a project with the old mcp/ package moves to server/, with what '
        + 'was edited and its .env', async () => {
        const p = await scaffold('mcp', 'old-package');
        const manifest = p.manifest();
        const sent = {
            [`${MCP}/registry.ts`]: 'mcp/src/registry.ts',
            [`${MCP}/tools/read-note.ts`]: 'mcp/src/tools/read_note/tool.ts',
            'server/package.json': 'mcp/package.json'
        };
        for (const rel of Object.keys(manifest.files)) {
            if (rel.startsWith('server/') && !sent[rel]) {
                delete manifest.files[rel];
            }
        }
        for (const [now, before] of Object.entries(sent)) {
            fs.mkdirSync(path.dirname(path.join(p.dir, before)), {
                recursive: true
            });
            p.write(before, p.read(now));
            manifest.files[before] = manifest.files[now];
            delete manifest.files[now];
        }
        fs.rmSync(path.join(p.dir, 'server'), { recursive: true });
        fs.appendFileSync(path.join(p.dir, 'mcp/src/registry.ts'), '// me\n');
        p.write('mcp/.env', 'MEU_APP_MCP_PORT=1\n');
        p.write('.umpordez/manifest.json', JSON.stringify(manifest));

        await updateProject(p.dir, { keepEdited: true });
        assert.match(p.read(`${MCP}/registry.ts`), /\/\/ me\n$/);
        assert.equal(p.read('server/.env'), 'MEU_APP_MCP_PORT=1\n');
        assert.ok(p.has('server/core/logger.ts'));
        assert.ok(!p.has('mcp'));
    });
});

describe('one mcp', () => {
    it('local-web and the kind run the same runtime files', async () => {
        const kind = await scaffold('mcp', 'same-kind');
        const piece = await scaffold('local-web', 'same-piece', {
            mcp: true
        });
        const app = await scaffold('web', 'same-app', withMcp('web'));
        assert.deepEqual([...MCP_RUNTIME].sort(), RUNTIME);
        for (const name of RUNTIME) {
            assert.equal(
                piece.read(`${MCP}/runtime/${name}`),
                kind.read(`${MCP}/runtime/${name}`),
                name
            );
            assert.equal(
                app.read(`${MCP}/runtime/${name}`),
                kind.read(`${MCP}/runtime/${name}`),
                name
            );
        }
        const copied = [
            ...CORE.map(name => `core/${name}`),
            ...CONSOLE.map(name => `console/${name}`)
        ];
        for (const name of copied) {
            const rel = `server/${name}`;
            assert.equal(kind.read(rel), app.read(rel), name);
            assert.equal(piece.read(rel), app.read(rel), name);
        }
        const copies = fs
            .readdirSync(path.join(TEMPLATE, '_layers'), { recursive: true })
            .filter(rel => /(^|\/)(runtime|protocol)\//.test(rel));
        assert.deepEqual(copies, []);
        assert.match(piece.read(`${MCP}/app.ts`),
            /from '\.\/runtime\/server\.js'/);
        assert.match(piece.read(`${MCP}/tools.ts`),
            /from '\.\/runtime\/tool\.js'/);

        const sdk = text => {
            const { dependencies, devDependencies } = JSON.parse(text);
            return Object.entries({ ...dependencies, ...devDependencies })
                .filter(([name]) => name.startsWith(SDK));
        };
        assert.equal(sdk(piece.read('package.json')).length, 3);
        assert.deepEqual(
            sdk(piece.read('package.json')).sort(),
            sdk(kind.read('server/package.json')).sort()
        );
        assert.deepEqual(
            sdk(app.read('server/package.json')).sort(),
            sdk(kind.read('server/package.json')).sort()
        );
        const plain = await scaffold('local-web', 'same-plain');
        assert.deepEqual(sdk(plain.read('package.json')), []);
        assert.ok(!plain.has(MCP));
    });

    it('the runtime is the SDK, and knows nothing of the project', () => {
        for (const name of RUNTIME) {
            const text = fs.readFileSync(
                path.join(TEMPLATE, MCP, 'runtime', name), 'utf8'
            );
            assert.doesNotMatch(text, /\{\{[A-Z_]+\}\}/, name);
            for (const [, spec] of text.matchAll(/from '([^']+)'/g)) {
                assert.ok(
                    RUNTIME.includes(path.posix.join(
                        path.posix.dirname(name), spec
                    ).replace(/\.js$/, '.ts')) || /^(node:|zod$|#core\/(logger|base-(request-)?logger)\.js$|#root\/console\/(ask|style)\.js$)/.test(spec)
                    || spec.startsWith(SDK),
                    `${name}: ${spec}`
                );
            }
        }
        assert.ok(!fs.existsSync(path.join(TEMPLATE, 'mcp')));
    });

    it('local-web keeps its own piece: add mcp is not the package',
        async () => {
            const p = await scaffold('local-web', 'web-piece');
            await addToProject('mcp', p.dir, { yes: true });
            assert.ok(p.has(`${MCP}/extra.ts`));
            assert.ok(!p.has('server/package.json'));
            assert.ok(!p.has('mcp'));
            assert.equal(p.manifest().details.mcp, true);
            assert.ok(!p.manifest().details.components.mcp);
        });
});

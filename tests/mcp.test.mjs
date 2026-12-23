import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffoldProject } from '../create.mjs';
import { PRESETS, resolveDetails } from '../details.mjs';
import { addToProject } from '../add.mjs';
import { MCP_RUNTIME } from '../layers.mjs';
import { setInProject } from '../set.mjs';
import { updateProject } from '../update.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'cli.mjs');
const TEMPLATE = path.join(HERE, '..', 'template');
const RUNTIME = [
    'http.ts', 'request-log.ts', 'server.ts', 'tool.ts',
    ...[
        'access', 'command', 'door', 'files', 'openai', 'page', 'ssh', 'way'
    ].map(name => `tunnel/${name}.ts`)
];
const SDK = '@modelcontextprotocol/';
const EXAMPLES = ['count_words', 'find_notes', 'read_note'];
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
    it('is one package: a registry, two transports, a folder per tool',
        async () => {
            const p = await scaffold('mcp', 'kind');
            for (const rel of ['server', 'ui', 'mobile', 'seed.sh', 'web',
                'mcp/src/protocol']) {
                assert.ok(!p.has(rel), rel);
            }
            for (const rel of [
                'README.md', 'AGENTS.md', 'CLAUDE.md', 'install.sh',
                'dev.sh', 'mcp/package.json', 'mcp/.env.sample',
                'mcp/bin/meu-app-mcp.cjs', 'mcp/eslint.config.js',
                'mcp/src/main.ts', 'mcp/src/registry.ts',
                'mcp/src/config.ts', 'mcp/src/logger.ts',
                'mcp/src/auth.ts',
                'mcp/src/tools/kit.ts', 'mcp/src/services/notes.ts',
                'mcp/src/resources/notes-index.ts',
                'mcp/src/prompts/summarize-note.ts',
                'mcp/tests/e2e.test.ts', 'mcp/tests/http.test.ts',
                'mcp/tests/oauth.test.ts', 'mcp/tests/tunnel.test.ts',
                'mcp/src/terminal.ts',
                ...RUNTIME.map(name => `mcp/src/${name}`),
                ...EXAMPLES.flatMap(name => [
                    `mcp/src/tools/${name}/tool.ts`,
                    `mcp/src/tools/${name}/tool.test.ts`
                ])
            ]) {
                assert.ok(p.has(rel), rel);
            }
            assert.equal(p.manifest().preset, 'mcp');

            const registry = p.read('mcp/src/registry.ts');
            for (const name of EXAMPLES) {
                assert.match(registry, new RegExp(`tools/${name}/tool.js`));
            }
            assert.ok(!p.has('mcp/src/services/api.ts'));
            assert.doesNotMatch(p.read('mcp/.env.sample'), /API_URL/);
        });

    it('the package runs built, with scripts for both transports',
        async () => {
            const p = await scaffold('mcp', 'package');
            const json = JSON.parse(p.read('mcp/package.json'));
            assert.equal(json.name, 'meu-app-mcp');
            assert.equal(json.type, 'module');
            assert.deepEqual(
                json.bin, { 'meu-app-mcp': 'bin/meu-app-mcp.cjs' }
            );
            for (const script of ['dev', 'build', 'start', 'start:http',
                'typecheck', 'lint', 'test']) {
                assert.ok(json.scripts[script], script);
            }
            assert.doesNotMatch(json.scripts.start, /--http/);
            assert.match(json.scripts['start:http'], /--http/);
            assert.deepEqual(
                Object.keys(json.dependencies), [
                    ...['client', 'node', 'server'].map(name => SDK + name),
                    'jose', 'zod'
                ]
            );
            assert.deepEqual(json.files, ['bin', 'dist', 'notes']);
            assert.ok(json.engines.node);
            assert.equal(json.scripts.prepare, undefined);
            for (const step of ['typecheck', 'lint', 'npm test', 'build']) {
                assert.ok(json.scripts.prepublishOnly.includes(step), step);
            }
            assert.match(p.read('mcp/bin/meu-app-mcp.cjs'),
                /dist\/main\.js/);

            const versions = text => {
                const { dependencies, devDependencies } = JSON.parse(text);
                return { ...dependencies, ...devDependencies };
            };
            const server = versions(fs.readFileSync(
                path.join(TEMPLATE, 'server/package.json'), 'utf8'
            ));
            for (const [dep, range] of
                Object.entries(versions(p.read('mcp/package.json')))) {
                assert.equal(server[dep] ?? range, range, dep);
            }
        });

    it('HTTP is closed by default, and the docs say what to paste',
        async () => {
            const p = await scaffold('mcp', 'safe', { mcpPort: '7007' });
            const config = p.read('mcp/src/config.ts');
            assert.match(config, /MEU_APP_MCP_HOST: .*default\('127\.0\.0\.1'\)/);
            assert.match(config, /\.default\(7007\)/);
            assert.match(config, /MEU_APP_MCP_TOKEN: z\.string\(\)\s+\.min\(32/);
            const http = p.read('mcp/src/http.ts');
            for (const guard of [/checkHost/, /corsFor/, /checkToken/,
                /maxRequestBodySize/, /'\/health'/]) {
                assert.match(http, guard);
            }
            assert.doesNotMatch(http, /sessionIdGenerator/);
            const auth = p.read('mcp/src/auth.ts');
            for (const guard of [/timingSafeEqual/, /jwtVerify/,
                /requiredClaims: \['exp'\]/]) {
                assert.match(auth, guard);
            }
            assert.match(config, /MEU_APP_MCP_OAUTH_ISSUER: address/);
            assert.match(
                p.read('mcp/.env.sample'), /^MEU_APP_MCP_OAUTH_AUDIENCE=$/m
            );
            assert.match(p.read('mcp/.env.sample'), /^MEU_APP_MCP_PORT=7007$/m);
            assert.match(p.read('mcp/.env.sample'), /^MEU_APP_MCP_TOKEN=$/m);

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
            assert.match(p.read('AGENTS.md'), /## MCP server/);
            assert.doesNotMatch(p.read('AGENTS.md'), /## Languages/);
            assert.match(p.read('dev.sh'), /cd mcp && npm run dev/);
            assert.match(p.read('install.sh'), /cp mcp\/\.env\.sample/);
        });

    it('no comments in its code, and no markdown of its own',
        async () => {
            const p = await scaffold('mcp', 'quiet');
            const files = Object.keys(snapshot(p.dir))
                .filter(rel => rel.startsWith('mcp/'));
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
        assert.match(p.read('mcp/src/config.ts'), /\.default\(5860\)/);
        await setInProject('mcp-port', '7200', p.dir, { yes: true });
        assert.match(p.read('mcp/src/config.ts'), /\.default\(7200\)/);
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
        assert.ok(project(solo).has('mcp/src/main.ts'));
        assert.ok(!project(solo).has('server'));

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
                assert.ok(grown.has(preset === 'local'
                    ? 'mcp/src/registry.ts'
                    : 'server/apps/mcp/registry.ts'));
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

    it('adding a server turns the package into the app, and keeps a tool '
        + 'of the project', async () => {
        const p = await scaffold('mcp', 'moved');
        const mine = 'mcp/src/tools/mine.ts';
        p.write(mine, 'export const mine = 1;\n');
        await addToProject('server', p.dir, { yes: true });
        assert.ok(p.has('server/apps/mcp/registry.ts'));
        assert.ok(p.has(mine));
        assert.ok(!p.has('mcp/src/registry.ts'));
        const left = Object.keys(snapshot(p.dir))
            .filter(rel => /^mcp\//.test(rel));
        assert.deepEqual(left, [mine]);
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
                piece.read(`server/mcp/runtime/${name}`),
                kind.read(`mcp/src/${name}`),
                name
            );
            assert.equal(
                app.read(`server/apps/mcp/runtime/${name}`),
                kind.read(`mcp/src/${name}`),
                name
            );
        }
        const copies = fs
            .readdirSync(path.join(TEMPLATE, '_layers'), { recursive: true })
            .filter(rel => /(^|\/)(runtime|protocol)\//.test(rel));
        assert.deepEqual(copies, []);
        assert.match(piece.read('server/mcp/app.ts'),
            /from '\.\/runtime\/server\.js'/);
        assert.match(piece.read('server/tools.ts'),
            /from '\.\/mcp\/runtime\/tool\.js'/);

        const sdk = text => {
            const { dependencies, devDependencies } = JSON.parse(text);
            return Object.entries({ ...dependencies, ...devDependencies })
                .filter(([name]) => name.startsWith(SDK));
        };
        assert.equal(sdk(piece.read('package.json')).length, 3);
        assert.deepEqual(
            sdk(piece.read('package.json')).sort(),
            sdk(kind.read('mcp/package.json')).sort()
        );
        assert.deepEqual(
            sdk(app.read('server/package.json')).sort(),
            sdk(kind.read('mcp/package.json')).sort()
        );
        const plain = await scaffold('local-web', 'same-plain');
        assert.deepEqual(sdk(plain.read('package.json')), []);
        assert.ok(!plain.has('server/mcp'));
    });

    it('the runtime is the SDK, and knows nothing of the project', () => {
        for (const name of RUNTIME) {
            const text = fs.readFileSync(
                path.join(TEMPLATE, 'mcp/src', name), 'utf8'
            );
            assert.doesNotMatch(text, /\{\{[A-Z_]+\}\}/, name);
            for (const [, spec] of text.matchAll(/from '([^']+)'/g)) {
                assert.ok(
                    RUNTIME.includes(path.posix.join(
                        path.posix.dirname(name), spec
                    ).replace(/\.js$/, '.ts')) || /^(node:|zod$)/.test(spec)
                    || spec.startsWith(SDK),
                    `${name}: ${spec}`
                );
            }
        }
        assert.ok(!fs.existsSync(path.join(TEMPLATE, 'mcp/src/protocol')));
    });

    it('local-web keeps its own piece: add mcp is not the package',
        async () => {
            const p = await scaffold('local-web', 'web-piece');
            await addToProject('mcp', p.dir, { yes: true });
            assert.ok(p.has('server/mcp/extra.ts'));
            assert.ok(!p.has('mcp/package.json'));
            assert.equal(p.manifest().details.mcp, true);
            assert.ok(!p.manifest().details.components.mcp);
        });
});

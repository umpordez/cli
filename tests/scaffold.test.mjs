import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { contrast } from '../brand/color.mjs';
import { scaffoldProject } from '../commands/create.mjs';
import { PRESETS, VALIDATORS, resolveDetails } from '../core/details.mjs';
import { addToProject } from '../commands/add.mjs';
import { setInProject } from '../commands/set.mjs';
import { LANGUAGES } from '../core/languages.mjs';
import { SCRIPTS_MOVED } from '../core/sync/moves.mjs';
import { syncProject } from '../core/sync/sync-project.mjs';
import { PROJECT_DOCS, STORE_DOC } from '../core/components.mjs';
import { buildReplacements } from '../core/template-variables.mjs';
import { generateThemeFromColor, mobileTones } from '../core/theme.mjs';
import { isBinary } from '../core/render.mjs';
import { commentsIn, hasCode, scriptComments } from './comments.mjs';
import { assertHas } from './assert-text.mjs';
import { root, scaffold, snapshot } from './project.mjs';

const APP = 'mobile/meu-app';
const NO_OPTIONS = { iap: false, authApple: false, authGoogle: false };
const ROUTES = `${APP}/src/routes/index.tsx`;

async function lintConfig(p, dir) {
    const at = dir ? `${dir}/` : '';
    const stubs = {
        'typescript-eslint':
            'export default { configs: { recommended: [] } };',
        '@stylistic/eslint-plugin': 'export default {};'
    };
    for (const [name, code] of Object.entries(stubs)) {
        const mod = path.join(p.dir, at, 'node_modules', name);
        fs.mkdirSync(mod, { recursive: true });
        fs.writeFileSync(path.join(mod, 'index.js'), code);
        fs.writeFileSync(path.join(mod, 'package.json'),
            '{ "type": "module", "main": "index.js" }');
    }
    const file = ['js', 'mjs']
        .map(ext => `${at}eslint.config.${ext}`).find(p.has);
    const config = await import(
        pathToFileURL(path.join(p.dir, file)).href
    );
    return config.default;
}

describe('create', () => {
    for (const preset of Object.keys(PRESETS)) {
        it(`${preset}: complete, and update is a no-op`, async () => {
            const p = await scaffold(preset);
            const files = snapshot(p.dir);
            for (const [rel, b64] of Object.entries(files)) {
                assert.ok(!rel.includes('{{'), rel);
                const text = Buffer.from(b64, 'base64').toString();
                assert.doesNotMatch(text, /\{\{[A-Z_]{3,}\}\}/, rel);
                if (/(package|app)\.json$/.test(rel)) {
                    JSON.parse(text);
                }
            }
            await syncProject(p.dir, { yes: true });
            assert.deepEqual(snapshot(p.dir), files);
        });
    }

    it('local has no trace of login, API or store kit', async () => {
        const p = await scaffold('local', 'lean');
        for (const rel of ['server', 'ui', 'docs', 'STORE.md',
            `${APP}/native`, `${APP}/src/pages/auth`,
            `${APP}/src/services/fetch-api.ts`]) {
            assert.ok(!p.has(rel), rel);
        }
        assert.doesNotMatch(
            p.read(`${APP}/package.json`), /iap|apple|web-browser/
        );
    });

    it('local-web is one package, with the same versions', async () => {
        const p = await scaffold('local-web', 'one-package');
        for (const rel of ['ui', 'server/package.json', 'install.sh',
            'docs', 'mobile']) {
            assert.ok(!p.has(rel), rel);
        }
        const versions = text => {
            const json = JSON.parse(text);
            return { ...json.dependencies, ...json.devDependencies };
        };
        const known = ['server', 'ui/admin'].map(app => versions(
            fs.readFileSync(`template/${app}/package.json`, 'utf8')
        ));
        for (const [dep, range] of
            Object.entries(versions(p.read('package.json')))) {
            for (const app of known) {
                assert.equal(app[dep] ?? range, range, dep);
            }
        }
    });

    it('local-web is a command that says what it needs', async () => {
        const p = await scaffold('local-web', 'command', {
            locales: Object.keys(LANGUAGES)
        });
        const { bin, files, engines } = JSON.parse(p.read('package.json'));
        assert.deepEqual(bin, { 'meu-app': 'bin/meu-app.cjs' });
        assert.ok(files.includes('bin'));
        const [, major, minor] = engines.node.match(/^>=(\d+)\.(\d+)\.0$/);
        const oldest = `[${major}, ${minor}];`;
        assert.ok(p.read('bin/meu-app.cjs').includes(`NODE = ${oldest}`));
        assert.ok(p.read('server/console/checks.ts')
            .includes(`NODE = ${oldest}`));

        const sample = p.read('.env.sample');
        const variables = p.read('server/core/env.ts')
            .matchAll(/^ {4}(MEU_APP_\w+|DEBUG): text/gm);
        for (const [, name] of variables) {
            assert.match(sample, new RegExp(`^${name}=`, 'm'), name);
        }
        assert.match(sample, /^MEU_APP_DATABASE_URL=/m);

        const [, codes] = p.read('shared/errors.ts')
            .match(/ERROR_CODES = \[([^\]]+)\]/);
        for (const code of Object.keys(LANGUAGES)) {
            const [, errors] = p.read(`web/src/i18n/locales/${code}.ts`)
                .match(/ {4}errors: \{([^}]+)\}/);
            for (const [, name] of codes.matchAll(/'(\w+)'/g)) {
                assert.match(errors, new RegExp(`\\b${name}: `), name);
            }
        }
    });

    it('never touches other files in an existing directory', async () => {
        const mine = path.join(root, 'existing', 'mine', 'a.txt');
        fs.mkdirSync(path.dirname(mine), { recursive: true });
        fs.writeFileSync(mine, 'x');
        const p = await scaffold('local', 'existing');
        await syncProject(p.dir, { yes: true });
        assert.equal(fs.readFileSync(mine, 'utf8'), 'x');
    });

    it('derives valid ids from awkward names', () => {
        for (const name of ['99 Coisas', 'Pão-de-Ló!', '日本']) {
            const d = resolveDetails({
                ...PRESETS.local.details, name
            });
            for (const [key, validate] of Object.entries(VALIDATORS)) {
                assert.equal(validate(d[key]), true, `${name}: ${key}`);
            }
        }
    });
});

function localeFiles(dir) {
    return Object.fromEntries(fs.readdirSync(dir, { recursive: true })
        .filter(rel => rel.endsWith('i18n/locales'))
        .map(rel => [rel, fs.readdirSync(path.join(dir, rel)).sort()]));
}

describe('languages', () => {
    const ALL = Object.keys(LANGUAGES);
    const WITH_TEXTS = Object.keys(PRESETS)
        .filter(preset => preset !== 'mcp');

    for (const preset of WITH_TEXTS) {
        it(`${preset}: every app ships every language`, async () => {
            const p = await scaffold(preset, `${preset}-all`, {
                locales: ALL
            });
            const apps = Object.entries(localeFiles(p.dir));
            assert.ok(apps.length);
            for (const [app, files] of apps) {
                assert.deepEqual(
                    files, [...ALL, 'index'].map(c => `${c}.ts`).sort(), app
                );
            }
        });
    }

    it('ships only the picked ones, the first as default', async () => {
        const p = await scaffold('saas', 'es-en', { locales: 'es,en' });
        const apps = Object.entries(localeFiles(p.dir));
        assert.equal(apps.length, 4);
        for (const [app, files] of apps) {
            assert.deepEqual(files, ['en.ts', 'es.ts', 'index.ts'], app);
            assertHas(
                p.read(`${app}/index.ts`), "DEFAULT_LOCALE = 'es'"
            );
        }
        assertHas(p.read('ui/admin/index.html'), 'lang="es"');
    });

    it('store screenshot texts follow the languages', async () => {
        const p = await scaffold('saas', 'shots-es-en', { locales: 'es,en' });
        const texts = JSON.parse(p.read('scripts/shots/texts.json'));
        for (const byLocale of Object.values(texts.captions)) {
            assert.deepEqual(Object.keys(byLocale), ['es', 'en']);
        }
        assert.deepEqual(Object.keys(texts.mockups.copy), ['es', 'en']);
        assert.ok(p.has('scripts/shots/check.mjs'));
        assert.ok(p.has('scripts/shots/shot.flow.yaml'));
        assertHas(p.read(`${APP}/package.json`), '"shots:play"');

        const bare = await scaffold('local', 'shots-none');
        assert.ok(!bare.has('scripts/shots/shots.sh'));
        assert.doesNotMatch(bare.read(`${APP}/package.json`), /resvg|shots/);
    });

    it('add <language> matches creating with it', async () => {
        const grown = await scaffold('local', 'pt', { locales: 'pt-BR' });
        await addToProject('es', grown.dir, { yes: true });
        const fresh = await scaffold('local', 'pt-es', {
            locales: 'pt-BR,es'
        });
        assert.deepEqual(localeFiles(grown.dir), localeFiles(fresh.dir));
    });

    it('a project from before the choice keeps pt-BR + en', async () => {
        const p = await scaffold('local', 'legacy');
        const before = localeFiles(p.dir);
        const file = '.umpordez/manifest.json';
        const manifest = JSON.parse(p.read(file));
        delete manifest.details.locales;
        p.write(file, JSON.stringify(manifest));
        await syncProject(p.dir, { yes: true });
        assert.deepEqual(localeFiles(p.dir), before);
    });
});

describe('store kit', () => {
    const run = (p, command, ...args) => {
        try {
            const out = execFileSync(
                command, [path.join(p.dir, args[0]), ...args.slice(1)],
                { encoding: 'utf8', stdio: 'pipe' }
            );
            return { code: 0, out };
        } catch (err) {
            return { code: err.status, out: err.stdout + err.stderr };
        }
    };
    const config = p => JSON.parse(p.read(`${APP}/store.config.json`));

    it('listings follow the languages, in both stores', async () => {
        const p = await scaffold('saas', 'store-es-en', { locales: 'es,en' });
        assert.deepEqual(
            Object.keys(config(p).apple.info), ['es-MX', 'en-US']
        );
        assert.deepEqual(
            fs.readdirSync(
                path.join(p.dir, APP, 'fastlane/metadata/android')
            ).sort(),
            ['en-US', 'es-419']
        );

        const all = await scaffold('saas', 'store-all', {
            locales: Object.keys(LANGUAGES).join(',')
        });
        for (const { apple, play } of Object.values(LANGUAGES)) {
            assert.ok(config(all).apple.info[apple], apple);
            for (const name of ['title', 'short_description',
                'full_description', 'changelogs/1']) {
                assert.ok(all.has(
                    `${APP}/fastlane/metadata/android/${play}/${name}.txt`
                ), `${play}/${name}`);
            }
        }

        const bare = await scaffold('local', 'store-none');
        for (const rel of [`${APP}/store.config.json`, `${APP}/fastlane`,
            'scripts/store/check-store.mjs', 'scripts/store/play-listing.mjs',
            'scripts/release', 'scripts/shots', 'scripts/store']) {
            assert.ok(!bare.has(rel), rel);
        }
    });

    it('a fresh listing passes the limits and fails the preflight',
        async () => {
            const p = await scaffold('saas', 'store-fresh');
            const checked = run(p, 'node', 'scripts/store/check-store.mjs');
            assert.equal(checked.code, 0, checked.out);
            assertHas(checked.out, 'still say TODO');

            const dry = run(
                p, 'node', 'scripts/store/play-listing.mjs', '--dry'
            );
            assert.equal(dry.code, 0, dry.out);
            assertHas(dry.out, 'pt-BR: "Meu App"');
            assertHas(dry.out, '"defaultLanguage":"pt-BR"');
            assertHas(dry.out, 'Nothing sent');

            const sent = run(p, 'node', 'scripts/store/play-listing.mjs');
            assert.equal(sent.code, 1);
            assertHas(sent.out, 'No service account key');

            const preflight = run(
                p, 'bash', 'scripts/release/release-preflight.sh', '--quick'
            );
            assert.equal(preflight.code, 1, preflight.out);
            assert.match(preflight.out, /PASS.* store\.config\.json agrees/);
            assert.match(preflight.out, /PASS.* store listings/);
            assert.match(preflight.out, /FAIL.* no TODO/);
        });

    it('bump moves the app and the store config, never the pods',
        async () => {
            const p = await scaffold('saas', 'store-bump');
            const ios = path.join(p.dir, APP, 'ios');
            const pbxproj = 'MARKETING_VERSION = 0.1.0;\n'
                + 'CURRENT_PROJECT_VERSION = 1;\n';
            for (const name of ['Pods/Pods', 'MeuApp']) {
                fs.mkdirSync(
                    path.join(ios, `${name}.xcodeproj`), { recursive: true }
                );
                fs.writeFileSync(
                    path.join(ios, `${name}.xcodeproj/project.pbxproj`),
                    pbxproj
                );
            }

            const bumped = run(p, 'bash', 'scripts/app/bump-version.sh',
                '1.2.3', '7');
            assert.equal(bumped.code, 0, bumped.out);
            assert.equal(
                p.read(`${APP}/ios/Pods/Pods.xcodeproj/project.pbxproj`),
                pbxproj
            );
            assertHas(
                p.read(`${APP}/ios/MeuApp.xcodeproj/project.pbxproj`),
                'MARKETING_VERSION = 1.2.3;\nCURRENT_PROJECT_VERSION = 7;'
            );
            assert.equal(config(p).apple.version, '1.2.3');
            assert.equal(
                JSON.parse(p.read(`${APP}/app.json`)).expo.version, '1.2.3'
            );
            assertHas(bumped.out, 'changelogs/7.txt');

            const preflight = run(
                p, 'bash', 'scripts/release/release-preflight.sh', '--quick'
            );
            assert.match(preflight.out, /PASS.* store\.config\.json agrees/);
            assert.match(preflight.out, /PASS.* ios\/ agrees/);
            assert.match(preflight.out, /FAIL.* Play notes changelogs\/7/);
        });

    it('the store config lists only screenshots that exist', async () => {
        const p = await scaffold('saas', 'store-shots');
        const shots = path.join(p.dir, APP, 'screenshots/store');
        for (const dir of ['iphone69/pt-BR', 'iphone69/en', 'ipad/en']) {
            fs.mkdirSync(path.join(shots, dir), { recursive: true });
            fs.writeFileSync(path.join(shots, dir, '01-home.png'), '');
        }
        const sync = () =>
            run(p, 'node', 'scripts/store/store-screenshots.mjs');

        assert.equal(sync().code, 0);
        assert.deepEqual(config(p).apple.info['en-US'].screenshots, {
            APP_IPHONE_67: ['screenshots/store/iphone69/en/01-home.png'],
            APP_IPAD_PRO_3GEN_129: ['screenshots/store/ipad/en/01-home.png']
        });
        assert.deepEqual(
            Object.keys(config(p).apple.info['pt-BR'].screenshots),
            ['APP_IPHONE_67']
        );
        assertHas(sync().out, 'already lists them');

        fs.rmSync(path.join(shots, 'iphone69/en'), { recursive: true });
        const checked = run(p, 'node', 'scripts/store/check-store.mjs');
        assert.equal(checked.code, 1);
        assert.match(checked.out, /en-US\.screenshots.*not on disk/);

        sync();
        assert.deepEqual(
            Object.keys(config(p).apple.info['en-US'].screenshots),
            ['APP_IPAD_PRO_3GEN_129']
        );
        assert.equal(run(p, 'node', 'scripts/store/check-store.mjs').code, 0);

        const notes = config(p);
        notes.apple.info['en-US'].releaseNotes = 'The name is ἀπορία now ©';
        p.write(`${APP}/store.config.json`, JSON.stringify(notes));
        const refused = run(p, 'node', 'scripts/store/check-store.mjs');
        assert.equal(refused.code, 1);
        assert.match(refused.out, /en-US\.releaseNotes: .*refuses ἀ,/);

        const words = config(p);
        words.apple.info['en-US'].releaseNotes = 'Eenmalig betalen, beta';
        words.apple.info['en-US'].description = 'Een app: eenmalig betalen';
        words.apple.info['en-US'].keywords = ['alfabeta'];
        p.write(`${APP}/store.config.json`, JSON.stringify(words));
        const beta = run(p, 'node', 'scripts/store/check-store.mjs');
        assert.equal(beta.code, 1);
        assert.match(beta.out, /en-US\.description: .*"beta".*: betalen/);
        assert.match(beta.out, /en-US\.keywords: .*"beta".*: alfabeta/);
        assert.doesNotMatch(beta.out, /releaseNotes: .*"beta"/);
    });
});

describe('docs', () => {
    const anchor = heading => heading.toLowerCase()
        .replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-');

    const cases = [
        ...Object.keys(PRESETS).map(preset => [preset, preset, {}]),
        ...['local', 'mobile-api'].map(preset => [
            `${preset} with a site`, preset, {
                components: {
                    ...PRESETS[preset].details.components, site: true
                }
            }
        ]),
        ['local-web with a worker', 'local-web', { worker: true }],
        ['local-web with mcp', 'local-web', { mcp: true }],
        ['local-web with both', 'local-web', { worker: true, mcp: true }]
    ];
    for (const [name, preset, answers] of cases) {
        it(`${name}: links work, absent apps aren't mentioned`,
            async () => {
                const p = await scaffold(
                    preset, `${name.replaceAll(' ', '-')}-docs`, answers
                );
                const absent = ['server/', 'ui/admin/', 'ui/site/',
                    'STORE.md', 'docs/', 'code.md']
                    .filter(dir => !p.has(dir));
                const docs = Object.keys(snapshot(p.dir))
                    .filter(rel => rel.endsWith('.md'));

                for (const rel of docs) {
                    const text = p.read(rel);
                    assert.doesNotMatch(text, /<!-- (if|end)/, rel);
                    for (const dir of absent) {
                        assert.ok(!text.includes(dir), `${rel}: ${dir}`);
                    }
                    const links = text.matchAll(
                        /\]\((?!https?:)([^)#]*)(?:#([^)]+))?\)/g
                    );
                    for (const [link, target, hash] of links) {
                        const file = target
                            ? path.join(path.dirname(rel), target)
                            : rel;
                        assert.ok(p.has(file), `${rel}: ${link}`);
                        if (hash) {
                            const anchors = [...p.read(file)
                                .matchAll(/^#+ (.+)$/gm)]
                                .map(m => anchor(m[1]));
                            assert.ok(
                                anchors.includes(hash), `${rel}: ${link}`
                            );
                        }
                    }
                }
            });
    }

    for (const [name, preset, answers] of [
        ['web', 'web', {}],
        ['saas', 'saas', {}],
        ['saas without its options', 'saas', NO_OPTIONS],
        ['mobile-api', 'mobile-api', {}]
    ]) {
        it(`${name}: the API table of README.md matches the routes`,
            async () => {
                const p = await scaffold(preset, `api-docs ${name}`, answers);
                execFileSync(process.execPath, [
                    '--test', path.join(p.dir, 'server/tests/api/docs.test.ts')
                ], { env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
            });
    }
});

describe('zero comments, six docs', () => {
    const MARKDOWN = /\.(md|mdx|markdown)$/i;
    const SKILL = /(^|\/)\.agents\/skills\/[\w-]+\/SKILL\.md$/;
    const KINDS = [
        ...Object.keys(PRESETS).map(preset => [preset, preset, {}]),
        ['saas without its options', 'saas', NO_OPTIONS],
        ['local with the store kit', 'local', { storeKit: true }],
        ['local-web with both', 'local-web', { worker: true, mcp: true }]
    ];
    const PLANTED = '\n// planted\n/* planted */\n/** planted */\n'
        + '// eslint-disable-next-line no-console\n';

    function refused(rule, rel, text) {
        const lines = [];
        rule.create({
            sourceCode: {
                getAllComments: () => scriptComments(rel, text).map(c => ({
                    type: c.type,
                    value: c.value,
                    loc: { start: { line: c.line } }
                }))
            },
            report: ({ loc, messageId }) => {
                assert.equal(messageId, 'found');
                lines.push(loc.start.line);
            }
        }).Program();
        return lines;
    }

    const DASHES = /[\u2013\u2014]/;
    const DASHED = '\nconst a = \'one \u2014 two\';\n'
        + 'const b = \'5\u20136\';\n';
    const isText = rel => !isBinary(rel) || rel.endsWith('.svg');
    const GLYPH_TABLES = /^brand\/fonts\/.+\.json$/;

    function dashesRefused(rule, text) {
        const found = [];
        rule.create({
            sourceCode: {
                text,
                getLocFromIndex: index => {
                    const before = text.slice(0, index).split('\n');
                    return {
                        line: before.length,
                        column: before[before.length - 1].length
                    };
                }
            },
            report: ({ loc, messageId }) => {
                assert.equal(messageId, 'found');
                found.push([loc.line, loc.column]);
            }
        }).Program();
        return found;
    }

    it('the cli and the template: no em dash, no en dash', () => {
        const cli = path.join(import.meta.dirname, '..');
        const texts = execFileSync('git', ['ls-files'], {
            cwd: cli, encoding: 'utf8'
        }).split('\n').filter(rel =>
            rel && isText(rel) && !GLYPH_TABLES.test(rel));
        assert.ok(texts.length > 400, `${texts.length} files`);
        for (const rel of texts) {
            const lines = fs.readFileSync(path.join(cli, rel), 'utf8')
                .split('\n');
            assert.deepEqual(
                lines.flatMap((line, at) =>
                    DASHES.test(line) ? [at + 1] : []),
                [], rel
            );
        }
    });

    it('the cli and the template: no comment, four docs', () => {
        const cli = path.join(import.meta.dirname, '..');
        const tracked = execFileSync('git', ['ls-files'], {
            cwd: cli, encoding: 'utf8'
        }).split('\n').filter(Boolean);
        const code = tracked.filter(hasCode);
        assert.ok(code.length > 400, `${code.length} files`);
        for (const rel of code) {
            const comments = commentsIn(
                rel, fs.readFileSync(path.join(cli, rel), 'utf8')
            );
            assert.deepEqual(comments.filter(({ value }) =>
                !rel.startsWith('template/')
                || !/^: (if .+|end)$/.test(value)), [], rel);
        }
        assert.deepEqual(
            tracked.filter(rel => MARKDOWN.test(rel) && !SKILL.test(rel))
                .sort(),
            [
                'AGENTS.md', 'CHANGELOG.md', 'CLAUDE.md',
                'CONTRIBUTING.md', 'README.md',
                ...[...PROJECT_DOCS, STORE_DOC]
                    .map(rel => `template/${rel}`),
                'template/_layers/local-web/AGENTS.md',
                'template/_layers/local-web/README.md'
            ].sort()
        );
    });

    for (const [name, preset, answers] of KINDS) {
        const id = `${name.replaceAll(' ', '-')}-rules`;

        it(`${name}: only the allowed markdown`, async () => {
            const p = await scaffold(preset, id, answers);
            const store = p.has(`${APP}/store.config.json`);
            assert.equal(store, !!answers.storeKit || preset === 'saas');
            assert.deepEqual(
                Object.keys(snapshot(p.dir))
                    .filter(rel => MARKDOWN.test(rel) && !SKILL.test(rel))
                    .sort(),
                [...PROJECT_DOCS, ...(store ? [STORE_DOC] : [])].sort()
            );
            assert.equal(p.read('CLAUDE.md').trim(), '@AGENTS.md');
            assertHas(p.read('AGENTS.md'), '**No comments in code.**');
            assertHas(p.read('AGENTS.md'), 'Never create another');
            assert.equal(
                p.read('AGENTS.md').includes(STORE_DOC), store
            );
        });

        it(`${name}: no comment, and lint refuses a planted one`,
            async () => {
                const p = await scaffold(preset, id, answers);
                const files = Object.keys(snapshot(p.dir));
                const code = files.filter(hasCode);
                assert.ok(code.length > 20, `${code.length} files`);
                for (const rel of code) {
                    assert.deepEqual(commentsIn(rel, p.read(rel)), [], rel);
                }
                assert.equal(commentsIn('x.ts', PLANTED).length, 3);

                const configs = files.filter(rel =>
                    /(^|\/)eslint\.config\.m?js$/.test(rel));
                assert.ok(configs.length);
                for (const file of configs) {
                    const dir = path.dirname(file).replace(/^\.$/, '');
                    const config = await lintConfig(p, dir);
                    const entry = config.find(e =>
                        e.rules?.['local/no-comments']);
                    assert.equal(
                        entry.rules['local/no-comments'], 'error', file
                    );
                    assert.equal(entry.files, undefined, file);
                    const rule = entry.plugins.local.rules['no-comments'];

                    const linted = code.filter(rel =>
                        /\.(ts|tsx|js|mjs|cjs)$/.test(rel)
                        && rel.startsWith(dir ? `${dir}/` : ''));
                    assert.ok(linted.length, file);
                    for (const rel of linted) {
                        const text = p.read(rel);
                        assert.deepEqual(refused(rule, rel, text), [], rel);
                        const last = text.split('\n').length;
                        assert.deepEqual(
                            refused(rule, rel, text + PLANTED),
                            [last + 1, last + 2, last + 3], rel
                        );
                    }
                }
            });

        it(`${name}: no dash, and lint refuses a planted one`,
            async () => {
                const p = await scaffold(preset, id, answers);
                const files = Object.keys(snapshot(p.dir))
                    .filter(isText);
                for (const rel of files) {
                    assert.doesNotMatch(p.read(rel), DASHES, rel);
                }
                const configs = files.filter(rel =>
                    /(^|\/)eslint\.config\.m?js$/.test(rel));
                assert.ok(configs.length);
                for (const file of configs) {
                    const dir = path.dirname(file).replace(/^\.$/, '');
                    const config = await lintConfig(p, dir);
                    const entry = config.find(e =>
                        e.rules?.['local/no-dashes']);
                    assert.equal(
                        entry.rules['local/no-dashes'], 'error', file
                    );
                    assert.equal(entry.files, undefined, file);
                    const rule = entry.plugins.local.rules['no-dashes'];
                    const text = p.read(file);
                    const last = text.split('\n').length;
                    assert.deepEqual(dashesRefused(rule, text), [], file);
                    assert.deepEqual(
                        dashesRefused(rule, text + DASHED),
                        [[last + 1, 15], [last + 2, 12]], file
                    );
                }
            });
    }
});

describe('add', () => {
    it('grows a local app and keeps edited files', async () => {
        const p = await scaffold('local', 'grow');
        p.write(ROUTES, '// mine');

        await addToProject('server', p.dir, { yes: true });
        assert.ok(p.has('server/package.json'));
        assert.ok(p.has(`${APP}/src/services/fetch-api.ts`));
        assertHas(p.read(`${APP}/src/config.ts`), 'baseApiUrl');
        assert.ok(p.has(`${APP}/src/services/items.ts`));
        assert.ok(fs.statSync(path.join(p.dir, 'seed.sh')).mode & 0o100);

        await addToProject('store', p.dir, { yes: true });
        assert.ok(p.has(`${APP}/eas.json`));
        assert.equal(p.read(ROUTES), '// mine');
    });

    it('local-web only takes languages, the worker and mcp', async () => {
        const p = await scaffold('local-web', 'web-add');
        const before = snapshot(p.dir);
        await addToProject('server', p.dir, { yes: true });
        assert.equal(process.exitCode, 1);
        process.exitCode = 0;
        assert.deepEqual(snapshot(p.dir), before);
        await addToProject('es', p.dir, { yes: true });
        assert.ok(p.has('web/src/i18n/locales/es.ts'));
        await addToProject('worker', p.dir, { yes: true });
        assert.ok(p.has('server/apps/worker/task.ts'));
        assert.ok(p.has('web/src/worker/i18n/locales/es.ts'));
        await addToProject('mcp', p.dir, { yes: true });
        assert.ok(p.has('server/apps/mcp/runtime/server.ts'));
        assert.ok(p.has('web/src/mcp/i18n/locales/es.ts'));
    });

    for (const piece of ['worker']) {
        it(`${piece} is only for local-web`, async () => {
            const p = await scaffold('local', `no-${piece}`);
            const before = snapshot(p.dir);
            await addToProject(piece, p.dir, { yes: true });
            assert.equal(process.exitCode, 1);
            process.exitCode = 0;
            assert.deepEqual(snapshot(p.dir), before);
            assert.equal(resolveDetails({
                ...PRESETS.local.details, name: 'X', [piece]: true
            })[piece], false);
        });
    }

    for (const [piece, appLanding] of [['server', false], ['site', true]]) {
        it(`${piece}: matches a project created with the same pieces`,
            async () => {
                const grown = await scaffold('local', `grown-${piece}`);
                await addToProject(piece, grown.dir, { yes: true });
                const details = JSON.parse(
                    grown.read('.umpordez/manifest.json')
                ).details;
                const fresh = path.join(root, `fresh-${piece}`);
                await scaffoldProject({ ...details, outputDir: fresh });
                assert.deepEqual(snapshot(grown.dir), snapshot(fresh));
                assert.equal(details.components[piece], true);
                assert.equal(!!details.appLanding, appLanding);
            });
    }
});

const LOCAL_WEB_PIECES = {
    worker: {
        trace: /worker/i,
        paths: /worker|systemd/i,
        files: ['misc/systemd/meu-app-worker.service'],
        changes: [],
        env: 'server/apps/worker/env.ts',
        port: { key: 'worker-port', name: 'MEU_APP_WORKER_PORT', after: 1 }
    },
    mcp: {
        trace: /mcp/i,
        paths: /mcp/i,
        files: [
            'server/apps/mcp/tools.ts', 'server/apps/mcp/tunnel.ts',
            'tests/mcp.test.ts', 'tests/tunnel.test.ts'
        ],
        changes: ['eslint.config.js', 'package.json'],
        env: 'server/apps/mcp/env.ts',
        port: { key: 'mcp-port', name: 'MEU_APP_MCP_PORT', after: 2 }
    }
};

for (const [piece, its] of Object.entries(LOCAL_WEB_PIECES)) {
    describe(`local-web ${piece}`, () => {
        const LAYER = `template/_layers/local-web-${piece}`;
        const withIt = id => scaffold('local-web', id, {
            [piece]: true, locales: Object.keys(LANGUAGES)
        });

        it('create: complete, and update is a no-op', async () => {
            const p = await withIt(piece);
            const files = snapshot(p.dir);
            for (const [rel, b64] of Object.entries(files)) {
                assert.ok(!rel.includes('{{'), rel);
                assert.doesNotMatch(
                    Buffer.from(b64, 'base64').toString(),
                    /\{\{[A-Z_]{3,}\}\}/, rel
                );
            }
            for (const rel of fs.readdirSync(LAYER, { recursive: true })) {
                if (fs.statSync(path.join(LAYER, rel)).isFile()) {
                    assert.ok(
                        p.has(rel.replace('{{PROJECT_SLUG}}', 'meu-app')),
                        rel
                    );
                }
            }
            for (const rel of its.files) {
                assert.ok(p.has(rel), rel);
            }
            await syncProject(p.dir, { yes: true });
            assert.deepEqual(snapshot(p.dir), files);
        });

        it(`add ${piece} matches creating with it`, async () => {
            const grown = await scaffold('local-web', `${piece}-grown`, {
                locales: Object.keys(LANGUAGES)
            });
            await addToProject(piece, grown.dir, { yes: true });
            const fresh = await withIt(`${piece}-fresh`);
            assert.deepEqual(snapshot(grown.dir), snapshot(fresh.dir));

            const before = snapshot(grown.dir);
            await addToProject(piece, grown.dir, { yes: true });
            await syncProject(grown.dir, { yes: true });
            assert.deepEqual(snapshot(grown.dir), before);
        });

        it('a project without it has no trace of it', async () => {
            const p = await scaffold('local-web', `${piece}-none`);
            for (const [rel, b64] of Object.entries(snapshot(p.dir))) {
                assert.doesNotMatch(rel, its.paths);
                assert.doesNotMatch(
                    Buffer.from(b64, 'base64').toString(), its.trace, rel
                );
            }
        });

        it('a project from before it existed stays as it was', async () => {
            const p = await scaffold('local-web', `${piece}-legacy`);
            const before = snapshot(p.dir);
            const file = '.umpordez/manifest.json';
            const manifest = JSON.parse(p.read(file));
            delete manifest.details[piece];
            delete manifest.details[`${piece}Port`];
            p.write(file, JSON.stringify(manifest));
            await syncProject(p.dir, { yes: true });
            assert.deepEqual(snapshot(p.dir), before);
        });

        it('only adds files: three lists are how the base finds it',
            async () => {
                const plain = snapshot((await scaffold(
                    'local-web', `${piece}-base`,
                    { locales: Object.keys(LANGUAGES) }
                )).dir);
                const grown = snapshot((await withIt(`${piece}-layer`)).dir);
                const changed = Object.keys(plain)
                    .filter(rel => plain[rel] !== grown[rel]);
                assert.deepEqual(changed.sort(), [
                    '.env.sample', 'AGENTS.md', 'README.md',
                    ...its.changes,
                    'server/apps/pieces.ts', 'web/src/i18n/pieces.ts',
                    'web/src/pages/pieces.ts'
                ].sort());
                const text = rel =>
                    Buffer.from(grown[rel], 'base64').toString();
                const base = Buffer.from(plain['.env.sample'], 'base64')
                    .toString();
                assert.ok(text('.env.sample').startsWith(base));
                const variables = text(its.env)
                    .matchAll(/^ {4}(MEU_APP_\w+): text/gm);
                assert.deepEqual(
                    [...variables].map(([, name]) => name), [its.port.name]
                );
                assert.match(text('.env.sample'), new RegExp(
                    `^${its.port.name}=${5858 + its.port.after}$`, 'm'
                ));
            });

        it('its port follows the port, until it is picked', async () => {
            const p = await scaffold('local-web', `${piece}-port`, {
                [piece]: true, webPort: '7000'
            });
            const port = () => +p.read('.env.sample')
                .match(new RegExp(`^${its.port.name}=(\\d+)$`, 'm'))[1];
            assert.equal(port(), 7000 + its.port.after);
            await setInProject('port', '7100', p.dir, { yes: true });
            assert.equal(port(), 7100 + its.port.after);
            await setInProject(its.port.key, '7200', p.dir, { yes: true });
            await setInProject('port', '7300', p.dir, { yes: true });
            assert.equal(port(), 7200);
        });
    });
}

describe('local-web worker and mcp', () => {
    const locales = Object.keys(LANGUAGES);
    const text = (files, rel) =>
        Buffer.from(files[rel], 'base64').toString();

    it('both: every file of each, and the lists name the two',
        async () => {
            const [worker, mcp, both] = await Promise.all([
                { worker: true }, { mcp: true }, { worker: true, mcp: true }
            ].map(async (pieces, at) => snapshot((await scaffold(
                'local-web', `both-${at}`, { ...pieces, locales }
            )).dir)));
            assert.deepEqual(
                Object.keys(both).sort(),
                [...new Set([...Object.keys(worker), ...Object.keys(mcp)])]
                    .sort()
            );
            const own = Object.keys(both).filter(rel =>
                both[rel] !== worker[rel] && both[rel] !== mcp[rel]);
            assert.deepEqual(own.sort(), [
                '.env.sample', 'AGENTS.md', 'README.md',
                'server/apps/pieces.ts', 'web/src/i18n/pieces.ts',
                'web/src/pages/pieces.ts'
            ]);
            for (const rel of own.filter(rel => rel.endsWith('.ts'))) {
                assertHas(text(both, rel), 'worker', rel);
                assertHas(text(both, rel), 'mcp', rel);
            }
            const added = text(mcp, '.env.sample')
                .split('DEBUG=\n')[1];
            assert.equal(
                text(both, '.env.sample'),
                text(worker, '.env.sample') + added
            );
            assert.match(added, /^MEU_APP_MCP_PORT=5860$/m);
        });

    it('added in any order, it is the project created with both',
        async () => {
            const fresh = await scaffold('local-web', 'both-fresh', {
                worker: true, mcp: true, locales
            });
            for (const order of [['worker', 'mcp'], ['mcp', 'worker']]) {
                const grown = await scaffold(
                    'local-web', `both-${order[0]}-first`, { locales }
                );
                for (const piece of order) {
                    await addToProject(piece, grown.dir, { yes: true });
                }
                assert.deepEqual(snapshot(grown.dir), snapshot(fresh.dir));
            }
        });
});

describe('update', () => {
    function ageManifest(p, rel) {
        const file = '.umpordez/manifest.json';
        const manifest = JSON.parse(p.read(file));
        manifest.files[rel] = 'older-template-hash';
        p.write(file, JSON.stringify(manifest));
    }

    it('keeps a declined file on every later update', async () => {
        const p = await scaffold('local', 'declined');
        p.write(ROUTES, '// mine');
        ageManifest(p, ROUTES);

        const { kept } = await syncProject(p.dir, {
            keepEdited: true
        });
        assert.deepEqual(kept, [ROUTES]);
        await syncProject(p.dir, { yes: true });
        assert.equal(p.read(ROUTES), '// mine');
    });

    it('flat scripts move to their folders, an edited one too', async () => {
        const p = await scaffold('saas', 'flat-scripts');
        const file = path.join(p.dir, '.umpordez/manifest.json');
        const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
        for (const [flat, rel] of Object.entries(SCRIPTS_MOVED)) {
            if (manifest.files[rel]) {
                fs.renameSync(path.join(p.dir, rel), path.join(p.dir, flat));
                manifest.files[flat] = manifest.files[rel];
                delete manifest.files[rel];
            }
        }
        fs.writeFileSync(file, JSON.stringify(manifest));
        const mine = '#!/bin/bash\necho mine\n';
        fs.writeFileSync(path.join(p.dir, 'scripts/deploy.sh'), mine);
        fs.writeFileSync(path.join(p.dir, 'scripts/own.sh'), mine);

        await syncProject(p.dir, { keepEdited: true });
        for (const [flat, rel] of Object.entries(SCRIPTS_MOVED)) {
            assert.ok(!p.has(flat), flat);
            assert.ok(p.has(rel), rel);
        }
        assert.equal(p.read('scripts/deploy/deploy.sh'), mine);
        assert.equal(p.read('scripts/own.sh'), mine);
    });

    it('BaseModel changes its file, and who imports the old one follows',
        async () => {
            const p = await scaffold('web', 'base-model');
            const fresh = snapshot(p.dir);
            const models = 'server/core/models';
            const manifest = JSON.parse(p.read('.umpordez/manifest.json'));
            p.write(`${models}/base.ts`, p.read(`${models}/base-model.ts`));
            fs.rmSync(path.join(p.dir, models, 'base-model.ts'));
            manifest.files[`${models}/base.ts`] =
                manifest.files[`${models}/base-model.ts`];
            delete manifest.files[`${models}/base-model.ts`];
            p.write('.umpordez/manifest.json', JSON.stringify(manifest));
            p.write(`${models}/mine.ts`,
                'import BaseModel from \'./base.js\';');

            await syncProject(p.dir, { keepEdited: true });
            assert.equal(p.read(`${models}/mine.ts`),
                'import BaseModel from \'./base-model.js\';');
            assert.ok(!p.has(`${models}/base.ts`));
            assert.equal(
                snapshot(p.dir)[`${models}/base-model.ts`],
                fresh[`${models}/base-model.ts`]
            );
        });

    it('imports of a project from before take the new names, once',
        async () => {
            const p = await scaffold('local-web', 'old-imports');
            const manifest = p.manifest();
            for (const [now, before] of [
                ['server/core/dirname.ts', 'server/dirname.ts'],
                ['server/apps/piece.ts', 'server/extra.ts'],
                ['server/apps/pieces.ts', 'server/extras.ts']
            ]) {
                p.write(before, p.read(now));
                fs.rmSync(p.at(now));
                manifest.files[before] = manifest.files[now];
                delete manifest.files[now];
            }
            p.write('.umpordez/manifest.json', JSON.stringify(manifest));
            p.write('server/extras.ts', [
                "import type { Extra } from './extra.js';",
                "import { mine } from './apps/mine/extra.js';"
            ].join('\n'));
            const config = p.json('package.json');
            config.imports = {
                '#root/*': './dist/server/*',
                '#shared/*': './dist/server/apps/shared/*',
                '#contract/*': './dist/shared/*',
                '#mine/*': './dist/mine/*'
            };
            p.write('package.json', JSON.stringify(config));
            p.write('server/core/mine.ts', [
                "import root from '#root/dirname.js';",
                "import { EXTRAS } from '#root/extras.js';",
                "import { ask } from '#root/console/ask.js';",
                "import { http } from '#shared/http.js';",
                "import { app } from '#api/app.js';",
                "import type { Item } from '#contract/items.js';",
                "import db from './db.js';"
            ].join('\n'));

            const updated = [
                "import root from '#core/dirname.js';",
                "import { PIECES } from '#apps/pieces.js';",
                "import { ask } from '#console/ask.js';",
                "import { http } from '#apps-shared/http.js';",
                "import { app } from '#apps/api/app.js';",
                "import type { Item } from '#shared/items.js';",
                "import db from './db.js';"
            ].join('\n');
            for (const round of ['first', 'second']) {
                await syncProject(p.dir, { keepEdited: true });
                assert.equal(p.read('server/core/mine.ts'), updated, round);
            }
            assert.equal(p.read('server/apps/pieces.ts'), [
                "import type { Piece } from './piece.js';",
                "import { mine } from './mine/extra.js';"
            ].join('\n'));
            const { imports } = p.json('package.json');
            assert.equal(imports['#mine/*'], './dist/mine/*');
            assert.equal(imports['#shared/*'], './dist/shared/*');
            assert.ok(!('#root/*' in imports) && !('#contract/*' in imports));
        });

    function olderNames(p, files) {
        const manifest = p.manifest();
        for (const [now, { was = now, code, isEdited }] of
            Object.entries(files)) {
            if (was !== now) {
                fs.rmSync(p.at(now));
                delete manifest.files[now];
            }
            p.write(was, code);
            manifest.files[was] = isEdited
                ? 'as-it-was-made'
                : crypto.createHash('sha256').update(code).digest('hex');
        }
        p.write('.umpordez/manifest.json', JSON.stringify(manifest));
    }

    it('a name that changed changes in the files of the project, once',
        async () => {
            const p = await scaffold('local-web', 'old-names', {
                worker: true, mcp: true
            });
            const mcp = 'server/apps/mcp';
            olderNames(p, {
                [`${mcp}/registry.ts`]: {
                    isEdited: true,
                    code: "import type { Parts } from './runtime/server.js';\n"
                        + 'export const makeParts = (): Parts => mine;\n'
                },
                [`${mcp}/tunnel.ts`]: {
                    isEdited: true,
                    code: [
                        "import type { Extra } from '#apps/extra.js';",
                        "import { makeParts } from './registry.js';",
                        "import { runTunnel } from "
                            + "'./runtime/tunnel/command.js';",
                        'export const tunnel: Extra = {',
                        "    about: 'makeParts looks',",
                        '    looks: true,',
                        '    run: () => runTunnel({ parts: makeParts() })',
                        '};'
                    ].join('\n')
                },
                'server/apps/worker/task.ts': {
                    isEdited: true,
                    code: 'export const EVERY = 60;\n'
                },
                'web/src/pages/pieces.ts': {
                    was: 'web/src/pages/extras.ts',
                    code: 'export const EXTRA_PAGES = [] as const;\n'
                },
                'web/src/i18n/pieces.ts': {
                    was: 'web/src/i18n/extras.ts',
                    code: 'export const extras = () => ({});\n'
                },
                'web/src/i18n/locales/en.ts': {
                    isEdited: true,
                    code: [
                        "import { extras } from '../extras';",
                        'export default {',
                        "    extras: 'the extras, `extras` too',",
                        '    cost: `${extras}: extras`,',
                        "    ...extras('en')",
                        '};'
                    ].join('\n')
                },
                'server/apps/pieces.ts': {
                    was: 'server/apps/extras.ts',
                    code: 'export const EXTRAS = [];\n'
                },
                'server/apps/piece.ts': {
                    was: 'server/apps/extra.ts',
                    code: 'export interface Extra {}\n'
                }
            });
            p.write('server/console/mine.ts', [
                "import { EXTRAS } from '#apps/extras.js';",
                "import { EVERY } from '#apps/worker/task.js';",
                'console.log(EXTRAS, EVERY, mine.EVERY);'
            ].join('\n'));
            p.write('server/console/unrelated.ts',
                'const EVERY = 1;\nconst makeParts = EVERY;\n');
            p.write('server/console/taken.ts', [
                "import { EVERY } from '#apps/worker/task.js';",
                'const RUN_INTERVAL = EVERY;'
            ].join('\n'));

            for (const round of ['first', 'second']) {
                await syncProject(p.dir, { keepEdited: true });
                assert.equal(p.read(`${mcp}/registry.ts`),
                    'import type { McpDefinition } from '
                    + "'./runtime/server.js';\n"
                    + 'export const defineMcp = (): McpDefinition => mine;\n',
                    round);
                assert.equal(p.read(`${mcp}/tunnel.ts`), [
                    "import type { Piece } from '#apps/piece.js';",
                    "import { defineMcp } from './registry.js';",
                    "import { runTunnel } from "
                        + "'./runtime/tunnel/command.js';",
                    'export const tunnel: Piece = {',
                    "    about: 'makeParts looks',",
                    '    skipsSetup: true,',
                    '    run: () => runTunnel({ definition: defineMcp() })',
                    '};'
                ].join('\n'), round);
                assert.equal(p.read('server/apps/worker/task.ts'),
                    'export const RUN_INTERVAL = 60;\n', round);
                assert.equal(p.read('web/src/i18n/locales/en.ts'), [
                    "import { pieceTexts } from '../pieces';",
                    'export default {',
                    "    extras: 'the extras, `extras` too',",
                    '    cost: `${pieceTexts}: extras`,',
                    "    ...pieceTexts('en')",
                    '};'
                ].join('\n'), round);
                assert.equal(p.read('server/console/mine.ts'), [
                    "import { PIECES } from '#apps/pieces.js';",
                    "import { RUN_INTERVAL } from '#apps/worker/task.js';",
                    'console.log(PIECES, RUN_INTERVAL, mine.EVERY);'
                ].join('\n'), round);
                assert.equal(p.read('server/console/unrelated.ts'),
                    'const EVERY = 1;\nconst makeParts = EVERY;\n', round);
                assertHas(p.read('server/console/taken.ts'),
                    'const RUN_INTERVAL = EVERY;', round);
                for (const rel of ['server/apps/extra.ts',
                    'server/apps/extras.ts', 'web/src/pages/extras.ts',
                    'web/src/i18n/extras.ts']) {
                    assert.ok(!p.has(rel), rel);
                }
            }
        });

    it('a tool of the project follows the file it imports', async () => {
        const tools = 'server/apps/mcp/tools';
        const p = await scaffold('mcp', 'old-toolkit');
        olderNames(p, {
            [`${tools}/toolkit.ts`]: {
                was: `${tools}/kit.ts`, code: p.read(`${tools}/toolkit.ts`)
            }
        });
        p.write(`${tools}/mine.ts`, "import { tool } from './kit.js';\n");
        p.write('server/tests/mcp/mine.test.ts',
            "import { tool } from '#apps/mcp/tools/kit.js';\n");
        await syncProject(p.dir, { keepEdited: true });
        assert.ok(!p.has(`${tools}/kit.ts`));
        assert.equal(p.read(`${tools}/mine.ts`),
            "import { tool } from './toolkit.js';\n");
        assert.equal(p.read('server/tests/mcp/mine.test.ts'),
            "import { tool } from '#apps/mcp/tools/toolkit.js';\n");
    });

    it('a file that left with the old import names is removed, untouched '
        + 'as it was', async () => {
        const p = await scaffold('web', 'left-old-imports');
        const manifest = p.manifest();
        const leaving = {
            'server/dirname.ts': p.read('server/core/dirname.ts'),
            'server/tests/api/gone.test.ts':
                "import createApp from '#api/create-app.js';"
        };
        for (const [rel, code] of Object.entries(leaving)) {
            p.write(rel, code);
            manifest.files[rel] = crypto.createHash('sha256')
                .update(code).digest('hex');
        }
        p.write('.umpordez/manifest.json', JSON.stringify(manifest));

        const { dropped } = await syncProject(p.dir, { keepEdited: true });
        assert.deepEqual(dropped, []);
        assert.deepEqual(Object.keys(leaving).filter(p.has), []);
    });

    it('a file that left stays when a file of the project imports it',
        async () => {
            const p = await scaffold('web', 'still-imported');
            const manifest = JSON.parse(p.read('.umpordez/manifest.json'));
            const leaving = {
                'server/core/used.ts': 'import \'./deep.js\';',
                'server/core/deep.ts': 'export const deep = 1;',
                'server/core/alone.ts': 'import \'./alone-too.js\';',
                'server/core/alone-too.ts': 'export const alone = 1;'
            };
            for (const [rel, code] of Object.entries(leaving)) {
                p.write(rel, code);
                manifest.files[rel] = crypto.createHash('sha256')
                    .update(code).digest('hex');
            }
            p.write('.umpordez/manifest.json', JSON.stringify(manifest));
            p.write('server/apps/api/routes/mine.ts',
                'import { used } from \'#core/used.js\';');

            const { dropped } = await syncProject(
                p.dir, { keepEdited: true }
            );
            assert.deepEqual(Object.keys(leaving).filter(p.has), [
                'server/core/used.ts', 'server/core/deep.ts'
            ]);
            assert.deepEqual(dropped, [
                'server/core/used.ts', 'server/core/deep.ts'
            ]);
        });

    it('a flat local-web server moves to core/ and apps/', async () => {
        const OLD = {
            'server/apps/api/app.ts': 'server/app.ts',
            'server/apps/api/routes/items.ts': 'server/routes/items.ts',
            'server/core/db.ts': 'server/db.ts',
            'server/core/models/items.ts': 'server/models/items.ts',
            'server/apps/worker/task.ts': 'server/worker/task.ts',
            'server/apps/mcp/tools.ts': 'server/tools.ts'
        };
        const p = await scaffold('local-web', 'flat', {
            worker: true, mcp: true
        });
        const fresh = snapshot(p.dir);
        const file = '.umpordez/manifest.json';
        const manifest = JSON.parse(p.read(file));
        for (const [now, before] of Object.entries(OLD)) {
            fs.mkdirSync(path.dirname(path.join(p.dir, before)), {
                recursive: true
            });
            p.write(before, p.read(now));
            fs.rmSync(path.join(p.dir, now));
            manifest.files[before] = manifest.files[now];
            delete manifest.files[now];
        }
        p.write(file, JSON.stringify(manifest));
        p.write('server/worker/task.ts', '// mine');
        p.write('server/routes/mine.ts', '// mine too');

        await syncProject(p.dir, { keepEdited: true });
        assert.equal(p.read('server/apps/worker/task.ts'), '// mine');
        assert.equal(p.read('server/routes/mine.ts'), '// mine too');
        for (const [now, before] of Object.entries(OLD)) {
            assert.ok(!p.has(before), before);
            if (now !== 'server/apps/worker/task.ts') {
                assert.equal(snapshot(p.dir)[now], fresh[now], now);
            }
        }
    });

    const OLD_DOCS = {
        [`${APP}/CHANGELOG.md`]: 'CHANGELOG.md',
        'docs/store.md': 'STORE.md',
        'docs/product.md': 'ROADMAP.md'
    };
    const GONE_DOCS = [
        'code.md', 'docs/README.md', 'docs/api.md', 'docs/deploy.md',
        'docs/releases/0.1.0.md', 'server/AGENTS.md', 'server/CLAUDE.md',
        `${APP}/AGENTS.md`, `${APP}/README.md`
    ];

    function olderDocs(p) {
        const file = '.umpordez/manifest.json';
        const manifest = JSON.parse(p.read(file));
        const track = (rel, text) => {
            fs.mkdirSync(path.dirname(path.join(p.dir, rel)), {
                recursive: true
            });
            p.write(rel, text);
            manifest.files[rel] = crypto.createHash('sha256')
                .update(text).digest('hex');
        };
        for (const [from, to] of Object.entries(OLD_DOCS)) {
            track(from, `old ${p.read(to)}`);
            fs.rmSync(path.join(p.dir, to));
            delete manifest.files[to];
        }
        for (const rel of GONE_DOCS) {
            track(rel, `# ${rel}, as an older umpordez wrote it\n`);
        }
        p.write(file, JSON.stringify(manifest));
    }

    it('brings the docs of an older project to the six files',
        async () => {
            const p = await scaffold('saas', 'older-docs');
            const fresh = snapshot(p.dir);
            olderDocs(p);

            const { removed, dropped } = await syncProject(
                p.dir, { yes: true }
            );
            assert.deepEqual(snapshot(p.dir), fresh);
            assert.deepEqual(removed.sort(), [...GONE_DOCS].sort());
            assert.deepEqual(dropped, []);
            assert.equal(p.has('docs'), false);
        });

    it('never deletes or overwrites a doc someone wrote in', async () => {
        const p = await scaffold('saas', 'older-docs-edited');
        olderDocs(p);
        const mine = {
            [`${APP}/CHANGELOG.md`]: '# Changelog\n\n## [1.2.0]\n- mine\n',
            'docs/store.md': '# Store\n\nAge rating: 4+\n',
            'docs/deploy.md': '# Deploy\n\nOur server is sp-01.\n',
            'docs/releases/0.1.0.md': '- [x] shipped\n'
        };
        for (const [rel, text] of Object.entries(mine)) {
            p.write(rel, text);
        }
        fs.rmSync(path.join(p.dir, 'docs/product.md'));

        const { removed, dropped } = await syncProject(
            p.dir, { yes: true }
        );
        assert.equal(p.read('CHANGELOG.md'), mine[`${APP}/CHANGELOG.md`]);
        assert.equal(p.read('STORE.md'), mine['docs/store.md']);
        assert.equal(p.has('ROADMAP.md'), false);
        assert.deepEqual(
            dropped.sort(), ['docs/deploy.md', 'docs/releases/0.1.0.md']
        );
        for (const rel of dropped) {
            assert.equal(p.read(rel), mine[rel], rel);
            assert.ok(!removed.includes(rel), rel);
        }
        assert.equal(p.has('docs/api.md'), false);
        assert.equal(p.has(`${APP}/CHANGELOG.md`), false);

        const files = snapshot(p.dir);
        const again = await syncProject(p.dir, { yes: true });
        assert.deepEqual(snapshot(p.dir), files);
        assert.deepEqual([again.removed, again.dropped], [[], []]);
    });

    it('leaves a changelog the project already had at the root',
        async () => {
            const p = await scaffold('saas', 'older-docs-own');
            olderDocs(p);
            p.write('CHANGELOG.md', '# mine\n');
            p.write(`${APP}/CHANGELOG.md`, '# the app, edited\n');

            await syncProject(p.dir, { yes: true });
            assert.equal(p.read('CHANGELOG.md'), '# mine\n');
            assert.equal(
                p.read(`${APP}/CHANGELOG.md`), '# the app, edited\n'
            );
        });

    it('leaves out a file the user deleted', async () => {
        const p = await scaffold('local', 'deleted');
        fs.rmSync(path.join(p.dir, ROUTES));
        ageManifest(p, ROUTES);
        await syncProject(p.dir, { yes: true });
        assert.equal(p.has(ROUTES), false);
    });
});

describe('mobile pieces', () => {
    const local = PRESETS.local.details.components;
    const PIECES = {
        local: ['local', {}],
        'local with a server': ['local', {
            components: { ...local, server: true }
        }],
        'local with a server and a site': ['local', {
            components: { ...local, server: true, site: true }
        }],
        'mobile-api': ['mobile-api', {}],
        saas: ['saas', {}],
        'saas without Apple': ['saas', { authApple: false }],
        'saas without Google': ['saas', { authGoogle: false }],
        'saas without purchases': ['saas', { iap: false }],
        'saas without purchases and social login': ['saas', NO_OPTIONS]
    };
    const packageOf = spec => spec.split('/')
        .slice(0, spec.startsWith('@') ? 2 : 1).join('/');

    for (const [name, [preset, answers]] of Object.entries(PIECES)) {
        for (const storeKit of [false, true]) {
            const id = `${name}${storeKit ? ', store kit' : ''}`;
            it(`${id}: has the packages and the config it reads`,
                async () => {
                    const p = await scaffold(
                        preset, `pieces ${id}`, { ...answers, storeKit }
                    );
                    const config = p.read(`${APP}/src/config.ts`);
                    const settings = config
                        .slice(config.indexOf('export default'));
                    const json = JSON.parse(
                        p.read(`${APP}/package.json`)
                    );
                    const runs = Object.keys(json.dependencies);
                    const missing = [];
                    let packages = 0;
                    for (const rel of Object.keys(snapshot(p.dir))) {
                        if (!/\.tsx?$/.test(rel)
                            || /\.test\.ts$/.test(rel)
                            || !rel.startsWith(`${APP}/`)) {
                            continue;
                        }
                        const code = p.read(rel);
                        for (const [, spec] of code.matchAll(
                            /(?:from|import|require\()\s*['"]([^'"]+)['"]/g
                        )) {
                            if (/^(\.|@\/)/.test(spec)) {
                                continue;
                            }
                            packages += 1;
                            if (!runs.includes(packageOf(spec))) {
                                missing.push(`${rel}: ${spec}`);
                            }
                        }
                        if (!/import config from/.test(code)) {
                            continue;
                        }
                        for (const [, key] of code.matchAll(
                            /\bconfig\.(\w+)/g
                        )) {
                            if (!new RegExp(`\\b${key}\\b`)
                                .test(settings)) {
                                missing.push(`${rel}: config.${key}`);
                            }
                        }
                    }
                    assert.ok(packages);
                    assert.deepEqual(missing, []);
                });
        }
    }
});

describe('options of the app with a login', () => {
    const HISTORY = [
        'server/migrations/20260208000003_add-mobile-auth.ts',
        'server/core/models/rows.ts'
    ];
    const OPTIONS = {
        apple: {
            answer: 'authApple',
            trace: ['expo-apple-authentication', 'auth/apple', 'APPLE_BUNDLE',
                'usesAppleSignIn', 'apple-sign-in', 'AppleButton']
        },
        google: {
            answer: 'authGoogle',
            trace: ['expo-web-browser', 'auth/google', 'GOOGLE_WEB_CLIENT',
                'google-sign-in', 'GoogleButton', 'pkce']
        },
        iap: {
            answer: 'iap',
            trace: ['expo-iap', 'api/iap', 'iap-verify', 'PremiumGate',
                'vending.BILLING', 'is_premium', 'isPremium']
        }
    };
    const tracesOf = (project, words) => Object.entries(snapshot(project.dir))
        .filter(([rel]) => !HISTORY.includes(rel) && !isBinary(rel))
        .flatMap(([rel, base64]) => {
            const text = `${rel}\n${Buffer.from(base64, 'base64')}`;
            return words.filter(word => text.includes(word)
                    && !(rel === 'README.md' && word === 'PremiumGate'))
                .map(word => `${rel}: ${word}`);
        });

    for (const [piece, { answer, trace }] of Object.entries(OPTIONS)) {
        it(`${piece}: not chosen, not there; add brings it all`, async () => {
            const all = await scaffold('saas', `${piece} on`);
            for (const word of trace) {
                assert.ok(tracesOf(all, [word]).length, word);
            }
            const p = await scaffold(
                'saas', `${piece} off`, { [answer]: false }
            );
            assert.deepEqual(tracesOf(p, trace), []);
            await addToProject(piece, p.dir, { yes: true });
            assert.deepEqual(snapshot(p.dir), snapshot(all.dir));
        });
    }

    it('--without leaves out what it names, and refuses the rest', () => {
        const create = (id, ...args) => execFileSync(process.execPath, [
            path.join(import.meta.dirname, '..', 'cli.mjs'), 'create',
            '--name', 'Meu App', '--out', path.join(root, id), '--yes', ...args
        ], { stdio: 'pipe' });
        create('without', '--preset', 'saas', '--without', 'apple,iap');
        const { details } = JSON.parse(fs.readFileSync(
            path.join(root, 'without/.umpordez/manifest.json'), 'utf8'
        ));
        assert.deepEqual(
            [details.authApple, details.authGoogle, details.iap],
            [false, true, false]
        );
        for (const [id, preset, names] of [
            ['no-login', 'local', 'iap'],
            ['no-app', 'web', 'apple'],
            ['no-such', 'saas', 'apple,push']
        ]) {
            assert.throws(() =>
                create(id, '--preset', preset, '--without', names));
            assert.ok(!fs.existsSync(path.join(root, id)), id);
        }
    });

    it('a server alone has none of them, nor what only the app calls',
        async () => {
            const p = await scaffold('web', 'server alone');
            const words = Object.values(OPTIONS).flatMap(o => o.trace);
            assert.deepEqual(tracesOf(p, [
                ...words, 'api/backup', 'api/content', 'api/health'
            ]), []);
            const before = snapshot(p.dir);
            await addToProject('iap', p.dir, { yes: true });
            assert.equal(process.exitCode, 1);
            process.exitCode = 0;
            assert.deepEqual(snapshot(p.dir), before);
        });
});

describe('web theme', () => {
    it('reads on both sides, whatever the color of the project', () => {
        for (const color of [
            '#2563eb', '#6d4aff', '#16a34a', '#facc15', '#1e1b4b', '#000000'
        ]) {
            for (const [side, vars] of Object.entries(
                generateThemeFromColor(color)
            )) {
                const hex = name => {
                    const [h, s, l] = vars[name].match(/[\d.]+/g).map(Number);
                    const a = s / 100 * Math.min(l, 100 - l);
                    return '#' + [0, 8, 4].map(n => {
                        const k = (n + h / 30) % 12;
                        const c = l
                            - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
                        return Math.round(c * 2.55).toString(16)
                            .padStart(2, '0');
                    }).join('');
                };
                for (const [ink, paper] of [
                    ['--primary', '--background'],
                    ['--primary-foreground', '--primary'],
                    ['--destructive', '--background'],
                    ['--destructive-foreground', '--destructive']
                ]) {
                    assert.ok(
                        contrast(hex(ink), hex(paper)) >= 4.5,
                        `${color} ${side}: ${ink} on ${paper}`
                    );
                }
            }
        }
    });

    it('is set before the page paints, with the default chosen', async () => {
        const answers = { defaultTheme: 'dark' };
        for (const [preset, page, script] of [
            ['web', 'ui/admin/index.html', 'ui/admin/public/theme.js'],
            [
                'web', 'ui/site/views/partials/head.ejs',
                'ui/site/public/js/theme.js'
            ],
            ['local-web', 'web/index.html', 'web/public/theme.js']
        ]) {
            const p = await scaffold(
                preset, `theme-${script.replace(/\W/g, '-')}`, answers
            );
            assert.match(p.read(page), /<script src="\/(js\/)?theme\.js/);
            assertHas(p.read(script), "'ui-theme'");
            assertHas(p.read(script), "|| 'dark'");
        }
    });
});

describe('mobile theme', () => {
    for (const preset of ['local', 'mobile-api']) {
        it(`${preset}: first skin from the color, modes translated`,
            async () => {
                const p = await scaffold(preset, `${preset}-theme`, {
                    primaryColor: '#16a34a',
                    defaultTheme: 'system',
                    locales: Object.keys(LANGUAGES)
                });
                const src = `${APP}/src`;
                const colors = p.read(`${src}/theme/colors.ts`);
                assert.ok(colors.includes(
                    `primary: '${mobileTones('#16a34a').primary}'`
                ));
                assertHas(
                    p.read(`${src}/contexts/ThemeContext.tsx`),
                    "DEFAULT_MODE: ThemeMode = 'system'"
                );
                assert.ok(p.has(`${src}/components/ThemePicker.tsx`));
                const locales = JSON.parse(p.read(`${APP}/app.json`))
                    .expo.plugins
                    .find(([name]) => name === 'expo-localization');
                assert.deepEqual(
                    locales[1].supportedLocales, Object.keys(LANGUAGES)
                );
                for (const code of Object.keys(LANGUAGES)) {
                    assert.match(
                        p.read(`${src}/i18n/locales/${code}.ts`),
                        /\n {4}skins: \{\n +brand: 'Meu App'/,
                        code
                    );
                    assert.match(
                        p.read(`${src}/i18n/locales/${code}.ts`),
                        /\n {4}theme: \{[^}]+system: '.+'\n/,
                        code
                    );
                }
            });
    }

    it('any project color gives a readable first skin', async () => {
        const theme = 'template/mobile/{{PROJECT_SLUG}}/src/theme';
        const dir = path.join(root, 'tones');
        fs.mkdirSync(dir);
        fs.copyFileSync(`${theme}/contrast.ts`, `${dir}/contrast.ts`);
        const { contrast, palettePairs } =
            await import(`${dir}/contrast.ts`);
        const source = fs.readFileSync(`${theme}/colors.ts`, 'utf8');

        const picked = [
            '#2563eb', '#16a34a', '#f5e663', '#fffbe0', '#0a1030',
            '#000000', '#ffffff', '#808080', '#ff0000', '#00ff00',
            '#0000ff', '#ff00ff', '#00ffff', '#ffa500', '#7c3aed'
        ];
        for (let h = 0; h < 360; h += 15) {
            for (const l of [8, 30, 50, 70, 94]) {
                for (const s of [15, 60, 100]) {
                    picked.push(hslHex(h, s, l));
                }
            }
        }
        for (const [i, primaryColor] of picked.entries()) {
            const replacements = buildReplacements(resolveDetails({
                ...PRESETS.local.details, name: 'Meu App', primaryColor
            }));
            let text = source;
            for (const [key, value] of Object.entries(replacements)) {
                text = text.replaceAll(key, value);
            }
            const file = `${dir}/colors-${i}.ts`;
            fs.writeFileSync(file, text);
            const { SKINS } = await import(file);
            for (const skin of i ? [SKINS[0]] : SKINS) {
                for (const mode of ['light', 'dark']) {
                    const failures = palettePairs(skin[mode])
                        .map(pair => ({
                            ...pair,
                            ratio: contrast(pair.fg, pair.bg, pair.base)
                        }))
                        .filter(pair => pair.ratio < pair.min)
                        .map(pair => `${pair.name}: `
                            + `${pair.ratio.toFixed(2)} < ${pair.min}`);
                    assert.deepEqual(
                        failures, [], `${primaryColor} ${skin.id} ${mode}`
                    );
                }
            }
        }
    });
});

function hslHex(h, s, l) {
    const a = s / 100 * Math.min(l / 100, 1 - l / 100);
    return '#' + [0, 8, 4].map(n => {
        const k = (n + h / 30) % 12;
        const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return Math.round(c * 255).toString(16).padStart(2, '0');
    }).join('');
}

describe('set', () => {
    const APP_JSON = `${APP}/app.json`;

    it('draws the site images again, unless they were replaced',
        async () => {
            const og = 'ui/site/public/img/og.png';
            const touch = 'ui/site/public/img/apple-touch-icon.png';
            const p = await scaffold('web', 'set-images');
            const before = snapshot(p.dir);
            p.write(touch, 'my own icon');

            await setInProject('color', '#0f766e', p.dir, { yes: true });
            const after = snapshot(p.dir);
            assert.notEqual(after[og], before[og]);
            assert.equal(p.read(touch), 'my own icon');

            fs.rmSync(path.join(p.dir, og));
            await syncProject(p.dir, { yes: true });
            assert.equal(snapshot(p.dir)[og], after[og]);
        });

    it('moves the derived ids along and matches a fresh create',
        async () => {
            const p = await scaffold('local', 'set-domain');
            await setInProject('domain', 'spik.umpordez.com', p.dir, {
                yes: true
            });
            const { details } = JSON.parse(
                p.read('.umpordez/manifest.json')
            );
            assert.equal(details.androidPackage, 'com.umpordez.spik');
            assert.equal(details.iosBundleId, 'com.umpordez.spik.app');
            assertHas(p.read(APP_JSON), '"com.umpordez.spik"');

            const fresh = path.join(root, 'set-fresh');
            await scaffoldProject({ ...details, outputDir: fresh });
            assert.deepEqual(snapshot(p.dir), snapshot(fresh));

            const files = snapshot(p.dir);
            await syncProject(p.dir, { yes: true });
            assert.deepEqual(snapshot(p.dir), files);
        });

    it('keeps ids the user chose and files the user edited', async () => {
        const p = await scaffold('local', 'set-kept');
        await setInProject('bundle-id', 'com.mine.app', p.dir, {
            yes: true
        });
        p.write(ROUTES, '// mine');
        await setInProject('domain', 'outro.com.br', p.dir, { yes: true });
        const { details } = JSON.parse(p.read('.umpordez/manifest.json'));
        assert.equal(details.iosBundleId, 'com.mine.app');
        assert.equal(details.androidPackage, 'br.com.outro');
        assert.equal(p.read(ROUTES), '// mine');

        await setInProject('color', '6d4aff', p.dir, { yes: true });
        assert.ok(p.read(`${APP}/src/theme/colors.ts`).includes(
            `primary: '${mobileTones('#6d4aff').primary}'`
        ));
        assertHas(p.read(APP_JSON), '"#6d4aff"');
    });

    it('refuses bad values and fixed keys', async () => {
        const p = await scaffold('local', 'set-bad');
        const before = snapshot(p.dir);
        for (const [key, value] of [['domain', 'nope'], ['slug', 'x'],
            ['color', 'blue'], ['languages', 'xx']]) {
            await setInProject(key, value, p.dir, { yes: true });
            assert.equal(process.exitCode, 1, key);
            process.exitCode = 0;
        }
        assert.deepEqual(snapshot(p.dir), before);
    });
});

describe('site', () => {
    const SITE = 'ui/site';
    const LANDINGS = {
        saas: ['web', {}],
        app: ['mobile-api', {
            components: {
                ...PRESETS['mobile-api'].details.components,
                site: true
            }
        }]
    };

    for (const [name, [preset, answers]] of Object.entries(LANDINGS)) {
        it(`${name} landing: links reach a route, texts exist`,
            async () => {
                const p = await scaffold(preset, `site-${name}`, {
                    ...answers,
                    locales: Object.keys(LANGUAGES)
                });
                assert.equal(
                    p.has(`${SITE}/views/partials/store-buttons.ejs`),
                    name === 'app'
                );
                const app = p.read(`${SITE}/create-app.ts`);
                const routes = [...app.matchAll(/app\.get\('([^']+)'/g)]
                    .map(m => m[1]);
                const views = Object.keys(snapshot(p.dir))
                    .filter(rel => rel.startsWith(`${SITE}/views/`))
                    .map(rel => p.read(rel))
                    .join('\n');
                const ids = [...views.matchAll(/\bid="([\w-]+)"/g)]
                    .map(m => m[1]);

                assert.ok(
                    !/urlForLocale\([^)]*\)\s*(%>\s*)?[#/+]/.test(views),
                    'a link built on urlForLocale()'
                );
                assert.ok(!/href="#?"/.test(views), 'an empty link');

                const targets = [
                    ...views.matchAll(/hrefFor\('([^']*)'\)/g),
                    ...views.matchAll(/href="([#/][^"<]*)"/g)
                ].map(m => m[1]);
                assert.ok(targets.length > 10);
                for (const target of targets) {
                    const [page, hash] = target.split('#');
                    assert.ok(
                        !page
                        || routes.includes(page)
                        || p.has(`${SITE}/public${page}`),
                        target
                    );
                    assert.ok(!hash || ids.includes(hash), target);
                }

                const [, sitemap] = app.match(/PUBLIC_PATHS = \[(.+?)\]/);
                for (const [, page] of sitemap.matchAll(/'([^']+)'/g)) {
                    assert.ok(routes.includes(page), page);
                    assert.ok(
                        page === '/' || targets.includes(page), page
                    );
                }
                assert.ok(p.has(`${SITE}/public/img/og.png`));

                const keys = [...views.matchAll(/\bt\('([\w.]+)'/g)]
                    .map(m => m[1]);
                for (const code of Object.keys(LANGUAGES)) {
                    const { default: texts } = await import(path.join(
                        p.dir, SITE, 'i18n/locales', `${code}.ts`
                    ));
                    for (const key of keys) {
                        const text = key.split('.')
                            .reduce((at, part) => at?.[part], texts);
                        assert.ok(text !== undefined, `${code}: ${key}`);
                    }
                    for (const doc of ['privacy', 'terms']) {
                        assert.ok(texts[doc].sections.length, doc);
                    }
                }
            });
    }
});

describe('import bans', () => {
    const SIDES = {
        saas: ['server', 'ui/admin', 'ui/site', APP],
        local: [APP],
        'local-web': ['server', 'web', 'shared'],
        mcp: ['server']
    };
    const KNOWS_SCREENS = /\/(pages|routes)\/|\/(router|app)\.tsx$/;

    function importsOf(p, dir) {
        const out = [];
        for (const rel of Object.keys(snapshot(p.dir))) {
            if ((dir && !rel.startsWith(`${dir}/`))
                || !/\.tsx?$/.test(rel)) {
                continue;
            }
            const found = p.read(rel).matchAll(
                /(?:from|import\()\s*['"]([^'"]+)['"]/g
            );
            for (const [, spec] of found) {
                out.push({
                    rel,
                    spec,
                    target: spec.startsWith('.')
                        ? path.join(path.dirname(rel), spec)
                        : spec
                });
            }
        }
        return out;
    }

    for (const [preset, sides] of Object.entries(SIDES)) {
        it(`${preset}: no side imports another, nor shared a screen`,
            async () => {
                const p = await scaffold(preset, `${preset}-imports`, {
                    worker: preset === 'local-web',
                    mcp: preset === 'local-web'
                });
                for (const side of sides) {
                    const config = ['js', 'mjs']
                        .map(ext => `${side}/eslint.config.${ext}`)
                        .find(p.has) ?? 'eslint.config.js';
                    assertHas(
                        p.read(config), 'no-restricted-imports', config
                    );
                    const others = sides.filter(other => other !== side
                        && !(preset === 'local-web' && other === 'shared'));
                    const imports = importsOf(p, side);
                    assert.ok(imports.length || side === 'shared', side);

                    for (const { rel, spec, target } of imports) {
                        const where = `${rel}: ${spec}`;
                        for (const other of others) {
                            assert.ok(
                                !target.startsWith(`${other}/`), where
                            );
                        }
                        assert.ok(
                            KNOWS_SCREENS.test(`/${rel}`)
                            || !/(^|\/)pages\//.test(target),
                            where
                        );
                    }
                }
            });
    }

    it('server: core knows no HTTP, a route has no knex', async () => {
        const p = await scaffold('web', 'server-imports');
        for (const { rel, spec } of importsOf(p, 'server/core')) {
            assert.doesNotMatch(spec, /^#apps-shared\/|apps\//, rel);
        }
        const apps = importsOf(p, 'server/apps');
        assert.ok(apps.length);
        for (const { rel, spec } of apps) {
            assert.notEqual(spec, 'knex', rel);
            assert.ok(
                !/site-api/.test(rel) || !/apps\/api\//.test(spec),
                `${rel}: ${spec}`
            );
        }
    });

    const globRe = glob => new RegExp(`^${glob
        .replace(/[.+^$()|[\]]/g, '\\$&')
        .replace(/\{([^}]+)\}/g, (_, list) =>
            `(?:${list.replaceAll(',', '|')})`)
        .replace(/\*\*\/|\*\*|\*/g, stars => ({
            '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*'
        })[stars])}$`);

    function refusal(config, file, spec) {
        const rule = config.findLast(entry =>
            entry.rules?.['no-restricted-imports']
            && (entry.files ?? ['**']).some(glob =>
                globRe(glob).test(file))
        )?.rules['no-restricted-imports'][1];
        const hit = [
            ...(rule?.paths ?? []).filter(({ name }) => name === spec),
            ...(rule?.patterns ?? []).filter(ban => ban.regex
                ? new RegExp(ban.regex, 'u').test(spec)
                : ban.group.some(group =>
                    globRe(group.replace(/^\\#/, '#')).test(spec)))
        ][0];
        return hit?.message;
    }

    const PLANTED = {
        [`saas ${APP}`]: [
            ['src/services/x.ts', '../../../../server/core/db',
                /package/],
            ['src/services/x.ts', '/home/me/app/server/core/db',
                /package/],
            ['src/services/x.ts', 'file:///home/me/app/ui/admin/src/app',
                /package/],
            ['src/services/db/x.ts', '../../config', /alias/],
            ['src/components/x.tsx', '@/pages/main/Home', /screen/],
            ['src/hooks/x.ts', '../pages/main/Home', /screen/],
            ['src/pages/auth/X.tsx', '../main/Home', /feature/],
            ['src/pages/auth/parts/X.tsx', '@/pages/main/Home',
                /screen/],
            ['src/pages/auth/parts/deep/X.tsx', '@/pages/main/Home',
                /screen/],
            ['src/pages/auth/parts/X.tsx', '../../main/Home', /alias/],
            ['src/pages/auth/parts/X.tsx', '../Login'],
            ['src/pages/auth/X.tsx', './Login'],
            ['src/pages/auth/X.tsx', '@/contexts/ThemeContext'],
            ['src/routes/index.tsx', '../pages/main/Home']
        ],
        [`local ${APP}`]: [
            ['src/services/db/x.ts', '../../config', /alias/],
            ['src/components/x.tsx', '@/pages/Home', /screen/],
            ['src/pages/Home.tsx', '../services/items']
        ],
        'saas ui/admin': [
            ['src/lib/x.ts', '../../../../server/core/db', /package/],
            ['src/lib/x.ts', '/home/me/app/server/core/db', /package/],
            ['src/hooks/queries/x.ts', '../../lib/utils', /alias/],
            ['src/components/x.tsx', '@/pages/admin/users', /router/],
            ['src/pages/account/x.tsx', '../admin/users', /folder/],
            ['src/pages/account/members/x.tsx', '@/pages/admin/users',
                /router/],
            ['src/pages/account/members/x.tsx', '../../admin/users',
                /alias/],
            ['src/pages/account/members/x.tsx', '../settings'],
            ['src/router.tsx', '@/pages/admin/users']
        ],
        'saas ui/site': [
            ['i18n/x.ts', '../../../server/core/db', /package/],
            ['i18n/x.ts', '/home/me/app/server/core/db', /package/],
            ['i18n/locales/x.ts', '../../app', /Two folders/],
            ['i18n/locales/x.ts', '../index']
        ],
        'saas server': [
            ['core/x.ts', '../../ui/admin/src/app', /package/],
            ['core/x.ts', '/home/me/app/ui/admin/src/app', /package/],
            ['core/x.ts', '/ui/site/app', /package/],
            ['core/models/x.ts', '../../core/db.js', /alias/],
            ['core/x.ts', '#apps/api/create-app.js', /HTTP/],
            ['core/x.ts', '../apps/shared/http.js', /HTTP/],
            ['core/x.ts', '#apps-shared/http.js', /HTTP/],
            ['apps/api/routes/x.ts', '#apps/shared/http.js', /alias/],
            ['apps/api/routes/x.ts',
                '#apps/site-api/create-app.js', /public API/],
            ['apps/api/routes/x.ts', 'knex', /knex/],
            ['apps/site-api/x.ts', '#apps/api/create-app.js', /main API/],
            ['apps/shared/x.ts', '#apps/api/create-app.js', /main API/],
            ['apps/api/routes/x.ts', '#core/db.js'],
            ['core/models/x.ts', 'knex']
        ],
        'web server mcp': [
            ['apps/api/routes/x.ts', '#apps/mcp/registry.js',
                /MCP server/],
            ['apps/mcp/runtime/x.ts', '#core/context.js', /every project/],
            ['apps/site-api/x.ts', '#apps/mcp/registry.js',
                /MCP server/],
            ['apps/shared/x.ts', '../mcp/registry.js', /MCP server/],
            ['apps/mcp/x.ts', '#apps/api/create-app.js', /main API/],
            ['apps/mcp/x.ts', '#apps/site-api/create-app.js',
                /public API/],
            ['apps/mcp/tools/x.ts', 'knex', /knex/],
            ['apps/mcp/tools/x.ts', '#core/context.js'],
            ['apps/mcp/tools/x.ts', '../runtime/tool.js']
        ],
        'mcp server': [
            ['core/x.ts', '../../ui/site/app', /package/],
            ['core/x.ts', '../apps/mcp/registry.js', /HTTP/],
            ['tests/mcp/x.test.ts', '../../core/notes.js', /alias/],
            ['apps/mcp/tools/x.ts', '../registry.js', /never the reverse/],
            ['apps/mcp/tools/x.ts', '#apps/mcp/config.js', /never the reverse/],
            ['apps/mcp/prompts/x.ts', '../app.js', /never the reverse/],
            ['apps/mcp/runtime/x.ts', '../config.js', /every project/],
            ['apps/mcp/runtime/x.ts', '#core/notes.js', /every project/],
            ['apps/mcp/runtime/tunnel/x.ts', '../registry.js',
                /every project/],
            ['apps/mcp/runtime/x.ts', '#core/dirname.js', /every project/],
            ['apps/mcp/runtime/x.ts', '#console/ask.js'],
            ['apps/mcp/runtime/x.ts', '#core/logger.js'],
            ['apps/mcp/runtime/x.ts', './server.js'],
            ['apps/mcp/runtime/tunnel/x.ts', '../http.js'],
            ['apps/mcp/tools/x.ts', './toolkit.js'],
            ['apps/mcp/tools/toolkit.ts', '#core/notes.js'],
            ['apps/mcp/registry.ts', './tools/x.js'],
            ['tests/mcp/x.test.ts', '#apps/mcp/registry.js']
        ],
        'local-web ': [
            ['server/x.ts', '../web/src/main', /UI/],
            ['cli.ts', './web/src/main', /UI/],
            ['cli.ts', './server/cli.js'],
            ['web/src/x.ts', '../../server/errors', /server/],
            ['web/src/pages/x.tsx', '../../../shared/items', /alias/],
            ['web/src/pages/x.tsx', '../../lib/utils', /alias/],
            ['shared/x.ts', '../server/errors.js', /neither/],
            ['shared/x.ts', 'zod', /no package/],
            ['shared/x.ts', './errors.js'],
            ['server/apps/api/x.ts', '#apps/shared/http.js', /alias/],
            ['server/apps/api/x.ts', '#apps/pieces.js'],
            ['server/core/models/x.ts', '#shared/items.js'],
            ['server/core/models/x.ts', '../../../shared/items.js', /alias/],
            ['server/core/x.ts', '#apps/api/app.js', /HTTP/],
            ['server/core/x.ts', '../apps/shared/http.js', /HTTP/],
            ['server/apps/shared/x.ts', '#apps/api/app.js', /Another app/],
            ['server/apps/api/routes/x.ts', '#apps/mcp/tools.js', /Another app/],
            ['server/apps/mcp/x.ts', '#apps/api/routes/items.js', /Another app/],
            ['server/apps/mcp/x.ts', '../worker/client.js', /Another app/],
            ['server/apps/mcp/runtime/x.ts', '#core/db.js', /every project/],
            ['server/apps/mcp/x.ts', '#apps-shared/schemas.js'],
            ['server/apps/pieces.ts', './mcp/piece.js'],
            ['web/src/pages/x.tsx', '@shared/items']
        ]
    };

    for (const [where, cases] of Object.entries(PLANTED)) {
        const [preset, dir, piece] = where.split(' ');
        it(`${where.trim()}: lint refuses a planted import at any depth, `
            + 'and none of its own', async () => {
            const p = await scaffold(
                preset, `planted-${where.replace(/\W+/g, '-')}`, {
                worker: preset === 'local-web',
                mcp: preset === 'local-web',
                components: {
                    ...PRESETS[preset].details.components,
                    ...(piece && { [piece]: true })
                }
            });
            const config = await lintConfig(p, dir);

            for (const [file, spec, says] of cases) {
                const message = refusal(config, file, spec);
                if (says) {
                    assert.match(message ?? '', says, `${file}: ${spec}`);
                } else {
                    assert.equal(message, undefined, `${file}: ${spec}`);
                }
            }

            const own = importsOf(p, dir)
                .filter(({ rel }) => !rel.includes('node_modules/'));
            assert.ok(own.length > 10, where);
            for (const { rel, spec } of own) {
                assert.equal(
                    refusal(config, path.relative(dir, rel), spec),
                    undefined,
                    `${rel}: ${spec}`
                );
            }
        });
    }
});

describe('strictness', () => {
    const FLAGS = ['strict', 'noUncheckedIndexedAccess',
        'exactOptionalPropertyTypes', 'noImplicitReturns',
        'noImplicitOverride', 'noFallthroughCasesInSwitch',
        'noUnusedLocals', 'noUnusedParameters'];
    const RULES = ['@typescript-eslint/no-floating-promises',
        '@typescript-eslint/no-misused-promises',
        '@typescript-eslint/consistent-type-imports',
        '@typescript-eslint/no-non-null-assertion',
        '@typescript-eslint/switch-exhaustiveness-check',
        'eqeqeq', 'no-empty', 'no-else-return', 'no-nested-ternary',
        'max-depth', 'no-restricted-syntax', '@stylistic/semi',
        '@stylistic/quotes', '@stylistic/comma-dangle', 'curly'];

    for (const [preset, options] of [
        ['saas', {}], ['local', {}], ['mcp', {}],
        ['local-web', { worker: true, mcp: true }]
    ]) {
        it(`${preset}: every tsconfig and lint config asks for all of it`,
            async () => {
                const p = await scaffold(preset, `strict-${preset}`, options);
                const files = Object.keys(snapshot(p.dir));
                const configs = files.filter(rel =>
                    /(^|\/)tsconfig\.json$/.test(rel));
                assert.ok(configs.length, preset);
                for (const rel of configs) {
                    const { compilerOptions } = JSON.parse(p.read(rel));
                    for (const flag of FLAGS) {
                        assert.equal(
                            compilerOptions[flag], true, `${rel} ${flag}`
                        );
                    }
                }
                const lint = files.filter(rel =>
                    /(^|\/)eslint\.config\.m?js$/.test(rel));
                assert.ok(lint.length, preset);
                for (const rel of lint) {
                    for (const rule of RULES) {
                        assert.match(
                            p.read(rel),
                            new RegExp(`["']?${rule}["']?: \\[?["']error`),
                            `${rel} ${rule}`
                        );
                    }
                }
                for (const rel of files.filter(file =>
                    /\.(ts|tsx)$/.test(file))) {
                    assert.doesNotMatch(
                        p.read(rel), /\w!\.|\w!;|catch \{\s*\}/, rel
                    );
                }
            });
    }
});

describe('request log', () => {
    const template = path.join(import.meta.dirname, '../template');
    const files = fs.readdirSync(template, { recursive: true })
        .filter(rel => /\.[jt]s$/.test(rel)
            && !/node_modules|\.test\.|(^|\/)tests\//.test(rel))
        .map(rel => [rel, fs.readFileSync(path.join(template, rel), 'utf8')]);

    it('is the first middleware of every express app', () => {
        const apps = files.filter(([, text]) => /\bexpress\(\)/.test(text));
        assert.ok(apps.length >= 3);
        for (const [rel, text] of apps) {
            const [, first] = text.match(/\bapp\.use\(([^;]+)\);/) ?? [];
            assert.match(first ?? '', /^requestLogger/, rel);
        }
    });

    it('is in every other http server', () => {
        const servers = files.filter(([, text]) =>
            /\bhttp\.createServer\(/.test(text));
        assert.ok(servers.length >= 3);
        for (const [rel, text] of servers) {
            assert.match(text, /\bmakeApp\('\w+'\)|\bnew RequestLogger\(/, rel);
        }
    });
});

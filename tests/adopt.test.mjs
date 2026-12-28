import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { RELEASE_KIT } from '../commands/adopt.mjs';
import { isStarter } from '../template/scripts/store/lib.mjs';

const CLI = path.join(
    path.dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs'
);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-adopt-'));
const fakeStores = path.join(root, 'stores.mjs');

fs.writeFileSync(fakeStores, `
const json = body => new Response(JSON.stringify(body));
const image = () => new Response('image', {
    headers: { 'content-type': 'image/png' }
});
const listings = [{
    language: 'pt-BR', title: 'Loja', shortDescription: 'Curta e boa',
    fullDescription: 'Texto que está na loja.'
}];
const page = '<h1>Loja</h1><h2 class="subtitle x">Sub &amp; t</h2>'
    + '<script type="a" id="serialized-server-data">' + JSON.stringify([
        ['safari', 'https://a.b/'], ['questionmark.circle', 'https://a.b/s'],
        ['hand.raised.fill', 'https://a.b/p']
    ].map(([systemImageName, url]) => ({
        $kind: 'ProductPageLink', systemImageName, clickAction: { url }
    }))) + '</script><dt class="x">Copyright</dt> <dd>© 2026 Eu</dd>';
globalThis.fetch = async (url, { method = 'GET' } = {}) => {
    url = String(url);
    if (method !== 'GET' && !/(token|edits)$/.test(url)
        && method !== 'DELETE') {
        throw new Error('sent ' + method + ' ' + url);
    }
    if (url.endsWith('/token')) return json({ access_token: 'x' });
    if (url.endsWith('/edits')) return json({ id: '1' });
    if (method === 'DELETE') return new Response(null, { status: 204 });
    if (url.endsWith('/listings')) return json({ listings });
    if (url.endsWith('/details')) return json({
        defaultLanguage: 'pt-BR', contactEmail: 'a@b.c'
    });
    if (url.endsWith('/phoneScreenshots')) {
        return json({ images: [{ url: 'https://img/1' }] });
    }
    if (/Screenshots$|featureGraphic$/.test(url)) return json({});
    if (url.endsWith('/tracks/production')) return json({ releases: [{
        versionCodes: ['7'],
        releaseNotes: [{ language: 'pt-BR', text: 'Novo' }]
    }] });
    if (url.includes('/lookup')) return json({ results: [{
        trackId: 5, trackName: 'Loja', version: '1.0.0',
        description: 'Descrição da loja', releaseNotes: 'Novidade',
        primaryGenreId: 6011, genreIds: ['6017', '6011'],
        screenshotUrls: [], ipadScreenshotUrls: []
    }] });
    if (url.includes('apps.apple.com/it/')) {
        return new Response('', { status: 404 });
    }
    if (url.includes('apps.apple.com/br/') && !globalThis.isAskedTwice) {
        globalThis.isAskedTwice = true;
        return new Response('', { status: 429 });
    }
    if (url.startsWith('https://apps.apple.com')) return new Response(page);
    if (url.startsWith('https://img/')) return image();
    throw new Error('unexpected ' + url);
};
`);

const bin = path.join(root, 'bin');
fs.mkdirSync(bin);
fs.symlinkSync(process.execPath, path.join(bin, 'node'));
const key = JSON.stringify({
    client_email: 'robot@a.b',
    token_uri: 'https://google/token',
    private_key: generateKeyPairSync('rsa', { modulusLength: 2048 })
        .privateKey.export({ type: 'pkcs8', format: 'pem' })
});

function makeProject(name, dirs) {
    const project = path.join(root, name);
    for (const [slug, dir] of Object.entries(dirs)) {
        const app = path.join(project, dir);
        fs.mkdirSync(app, { recursive: true });
        fs.writeFileSync(path.join(app, 'app.json'), JSON.stringify({
            expo: {
                name: slug, slug, version: '1.0.0',
                ios: { bundleIdentifier: `a.${slug}`, buildNumber: '7' },
                android: { package: `a.${slug}`, versionCode: 7 }
            }
        }, null, 4));
        fs.writeFileSync(path.join(app, 'package.json'),
            JSON.stringify({ name: slug, version: '1.0.0' }, null, 4));
        fs.writeFileSync(path.join(app, 'eas.json'), '{"submit":{}}');
        fs.writeFileSync(path.join(app, 'google-play-key.json'), key);
    }
    return project;
}

function cli(cwd, ...args) {
    const { status, stdout, stderr } = spawnSync(
        process.execPath, [CLI, ...args], {
            cwd,
            encoding: 'utf8',
            input: '',
            env: { ...process.env, NODE_OPTIONS: `--import=${fakeStores}` }
        }
    );
    return { status, out: stdout + stderr };
}

const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');

describe('adopt', () => {
    const one = makeProject('one', { solo: 'mobile' });
    const two = makeProject('two', {
        free: 'mobile/shop', pro: 'mobile/shop-pro'
    });

    before(() => {
        fs.mkdirSync(path.join(one, 'scripts/app'), { recursive: true });
        fs.writeFileSync(
            path.join(one, 'scripts/app/bump-version.sh'), 'mine\n'
        );
        fs.writeFileSync(path.join(two, 'CHANGELOG.md'), '# Shop\n\n'
            + '## [Unreleased]\n\n- Free news.\n\n## [1.0.0] - 2026-01-01\n\n'
            + '- A.\n\n# Shop Pro\n\n## [Unreleased]\n\n- Pro news.\n\n'
            + '## [1.0.0] - 2026-01-01 (Android versionCode 7, '
            + 'iOS build 7)\n\n- B.\n');
    });

    it('writes the kit where the app is, and keeps what was there', () => {
        const first = cli(one, 'adopt');
        assert.equal(first.status, 0, first.out);
        assert.match(first.out, /stayed as they were[^]*bump-version\.sh/);
        assert.equal(read(one, 'scripts/app/bump-version.sh'), 'mine\n');
        for (const name of RELEASE_KIT) {
            assert.doesNotMatch(read(one, 'scripts', name), /\{\{[A-Z]/, name);
        }
        assert.match(read(one, 'scripts/store/lib.mjs'), /\|\| 'mobile';/);
        assert.equal(cli(one, 'adopt', '--replace').status, 0);
        assert.match(
            read(one, 'scripts/app/bump-version.sh'), /^#!\/bin\/bash/
        );
        const file = path.join(one, '.umpordez/manifest.json');
        const manifest = JSON.parse(read(file));
        const [flat, own] = ['scripts/db.mjs', 'scripts/archive-ios.sh'];
        const now = 'scripts/release/archive-ios.sh';
        fs.renameSync(path.join(one, now), path.join(one, own));
        manifest.files[own] = manifest.files[now];
        delete manifest.files[now];
        fs.writeFileSync(file, JSON.stringify(manifest));
        fs.writeFileSync(path.join(one, flat), 'mine\n');
        assert.equal(cli(one, 'adopt').status, 0);
        assert.ok(!fs.existsSync(path.join(one, own)));
        assert.ok(fs.existsSync(path.join(one, now)));
        assert.equal(read(one, flat), 'mine\n');
        const again = cli(one, 'update');
        assert.equal(again.status, 0, again.out);
        assert.doesNotMatch(again.out, /[+↑] scripts/);
        assert.equal(cli(one, 'add', 'site', '--yes').status, 1);
        const help = cli(one, 'release', 'github', '--help');
        assert.equal(help.status, 0, help.out);
        assert.match(help.out, /^release github: publishes/);
    });

    it('releases the app and on GitHub, and nothing on a server', () => {
        const names = out => [...out.matchAll(/umpordez release (\w+) /g)]
            .map(([, name]) => name);
        const listed = cli(one, 'release');
        assert.equal(listed.status, 0, listed.out);
        assert.deepEqual(names(listed.out), ['mobile', 'github']);
        assert.doesNotMatch(listed.out, /--app/);
        const absent = cli(one, 'release', 'api');
        assert.equal(absent.status, 1);
        assert.match(absent.out, /This project has no api\./);
        assert.doesNotMatch(absent.out, /umpordez add/);
        const mobile = cli(one, 'release', 'mobile', '--help');
        assert.equal(mobile.status, 0, mobile.out);
        assert.match(mobile.out, /^release mobile: sends/);
        const push = cli(one, 'push', '--no-pods');
        assert.equal(push.status, 1);
        assert.match(push.out, /umpordez push ios, umpordez push android/);
        assert.equal(cli(one, 'push', 'android', '--help').status, 0);
        assert.equal(cli(one, 'archive', '--help').status, 0);
    });

    it('knows a starter text from the word TODO in capitals', () => {
        for (const text of ['TODO: a line', 'TODO_ID', 'TODO']) {
            assert.ok(isStarter(text), text);
        }
        for (const text of ['PARA USAR TODO DIA', 'O DIA TODO', 'TODOS OS DIAS']) {
            assert.ok(!isStarter(text), text);
        }
    });

    it('asks which app, takes the one of the folder, or all', () => {
        const adopted = cli(two, 'adopt', '--app', 'free=mobile/shop:Shop',
            '--app', 'pro=mobile/shop-pro:Shop Pro');
        assert.equal(adopted.status, 0, adopted.out);
        const listed = cli(two, 'release');
        assert.equal(listed.status, 0, listed.out);
        assert.match(listed.out, /mobile .*\n {6}--app <free\|pro\|all>\n/);
        assert.doesNotMatch(listed.out, /release (server|api)/);
        const byHand = spawnSync(
            'bash', [path.join(two, 'scripts/release/release-android.sh')],
            { encoding: 'utf8' }
        );
        assert.notEqual(byHand.status, 0);
        assert.match(byHand.stderr, /which app\?/);
        const checked = spawnSync(
            process.execPath,
            [path.join(two, 'scripts/store/play-listing.mjs')],
            { encoding: 'utf8' }
        );
        assert.equal(checked.status, 1);
        assert.match(checked.stderr, /which app\?/);
        const unknown = cli(two, 'pre-release', '--dry');
        assert.equal(unknown.status, 1);
        assert.match(unknown.out, /--app pro/);
        assert.equal(cli(two, 'push', 'ios', '--app', 'x').status, 1);
        const bumped = cli(
            two, 'run', 'bump-version', '1.0.1', '8', '--app', 'pro'
        );
        assert.equal(bumped.status, 0, bumped.out);
        assert.match(read(two, 'mobile/shop-pro/app.json'), /"1\.0\.1"/);
        assert.match(read(two, 'mobile/shop/app.json'), /"1\.0\.0"/);
        cli(two, 'run', 'bump-version', '1.0.0', '7', '--app', 'pro');
    });

    it('pulls both stores, and sends nothing', () => {
        const pulled = cli(two, 'store-listing', '--pull', '--app', 'all');
        assert.equal(pulled.status, 0, pulled.out);
        for (const dir of ['mobile/shop', 'mobile/shop-pro']) {
            const play = path.join(two, dir, 'fastlane/metadata/android');
            assert.equal(read(play, 'pt-BR/title.txt'), 'Loja\n');
            assert.equal(read(play, 'pt-BR/changelogs/7.txt'), 'Novo\n');
            assert.match(read(play, 'details.json'), /"a@b\.c"/);
            assert.equal(read(
                two, dir, 'screenshots/store/android/pt-BR/01.png'
            ), 'image');
            const { apple } = JSON.parse(read(two, dir, 'store.config.json'));
            assert.deepEqual(Object.keys(apple.info), ['pt-BR']);
            assert.equal(apple.version, '1.0.0');
            assert.equal(apple.copyright, '2026 Eu');
            assert.deepEqual(apple.categories, ['MUSIC', 'EDUCATION']);
            assert.equal(apple.info['pt-BR'].subtitle, 'Sub & t');
            assert.equal(apple.info['pt-BR'].supportUrl, 'https://a.b/s');
        }
        assert.match(pulled.out, /not on the public page: pt-BR\.keywords/);
    });

    it('keeps what the public page does not have, and the images', () => {
        const file = path.join(two, 'mobile/shop/store.config.json');
        const config = JSON.parse(fs.readFileSync(file, 'utf8'));
        config.apple.info['pt-BR'].keywords = ['loja'];
        fs.writeFileSync(file, JSON.stringify(config));
        const shot = path.join(
            two, 'mobile/shop/screenshots/store/android/pt-BR/01.png'
        );
        fs.writeFileSync(shot, 'mine');
        const from = path.join(two, 'mobile/shop');
        const pulled = cli(from, 'store-listing', '--pull');
        assert.equal(pulled.status, 0, pulled.out);
        assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8'))
            .apple.info['pt-BR'].keywords, ['loja']);
        assert.equal(fs.readFileSync(shot, 'utf8'), 'mine');
        cli(from, 'store-listing', '--pull', '--android', '--images');
        assert.equal(fs.readFileSync(shot, 'utf8'), 'image');
    });

    it('--missing fills in what is not here, and keeps your texts', () => {
        const from = path.join(two, 'mobile/shop');
        const file = path.join(from, 'store.config.json');
        const config = JSON.parse(fs.readFileSync(file, 'utf8'));
        config.apple.info['pt-BR'].description = 'Minha';
        delete config.apple.info['pt-BR'].subtitle;
        fs.writeFileSync(file, JSON.stringify(config));
        const play = path.join(from, 'fastlane/metadata/android/pt-BR');
        fs.writeFileSync(path.join(play, 'full_description.txt'), 'Minha');
        fs.rmSync(path.join(play, 'title.txt'));
        const pulled = cli(from, 'store-listing', '--pull', '--missing');
        assert.equal(pulled.status, 0, pulled.out);
        const info = JSON.parse(fs.readFileSync(file, 'utf8'))
            .apple.info['pt-BR'];
        assert.equal(info.description, 'Minha');
        assert.equal(info.subtitle, 'Sub & t');
        assert.equal(read(play, 'full_description.txt'), 'Minha');
        assert.equal(read(play, 'title.txt'), 'Loja\n');
    });

    it('takes the login of eas with --missing, and keeps your texts', () => {
        const from = path.join(two, 'mobile/shop');
        const file = path.join(from, 'store.config.json');
        fs.writeFileSync(path.join(bin, 'eas'), `#!/bin/bash
echo '{"configVersion":0,"apple":{"copyright":"x","review":{"notes":"r"},"info":{"pt-BR":{"description":"Da loja","keywords":["a"],"promoText":"p"}}}}' > store.config.json
`, { mode: 0o755 });
        const config = JSON.parse(fs.readFileSync(file, 'utf8'));
        delete config.apple.info['pt-BR'].keywords;
        fs.writeFileSync(file, JSON.stringify(config));
        const { status, stderr } = spawnSync(process.execPath, [
            CLI, 'store-listing', '--pull', '--ios', '--missing'
        ], {
            cwd: from, encoding: 'utf8', input: '',
            env: {
                ...process.env, EXPO_ASC_API_KEY_PATH: 'k',
                PATH: `${bin}:${process.env.PATH}`
            }
        });
        assert.equal(status, 0, stderr);
        const { apple } = JSON.parse(fs.readFileSync(file, 'utf8'));
        assert.equal(apple.info['pt-BR'].description, 'Minha');
        assert.deepEqual(apple.info['pt-BR'].keywords, ['a']);
        assert.equal(apple.info['pt-BR'].promoText, 'p');
        assert.equal(apple.review.notes, 'r');
        assert.equal(apple.copyright, '2026 Eu');
    });

    it('cuts each app from its own part of the changelog', () => {
        execFileSync('git', ['init', '-q'], { cwd: two });
        const dry = app => spawnSync(process.execPath, [
            CLI, 'pre-release', 'patch', '--dry', '--app', app
        ], {
            cwd: two, encoding: 'utf8', env: { PATH: `${bin}:/usr/bin:/bin` }
        }).stdout;
        const free = dry('free');
        assert.match(free, /Free news/);
        assert.doesNotMatch(free, /Pro news/);
        assert.match(free, /## \[1\.0\.1\] - \d{4}-\d\d-\d\d\n/);
        const pro = dry('pro');
        assert.match(pro, /Pro news/);
        assert.doesNotMatch(pro, /Free news/);
        assert.match(pro, /\[1\.0\.1\] - \S+ \(Android versionCode 8, iOS/);
    });
});

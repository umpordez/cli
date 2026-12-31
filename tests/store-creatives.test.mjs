import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { assertHas } from './assert-text.mjs';

const CLI = path.join(
    path.dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs'
);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-creatives-'));
const project = path.join(root, 'project');
const app = path.join(project, 'mobile', 'poster');
const shots = path.join(app, 'screenshots', 'store');
const store = path.join(root, 'store.json');
const fake = path.join(root, 'fake.mjs');
const key = path.join(root, 'key.p8');
const readStore = () => JSON.parse(fs.readFileSync(store, 'utf8'));

const FAKE = `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import timers from 'node:timers/promises';
timers.setTimeout = async () => {};
syncBuiltinESMExports();
const { STORE } = process.env;
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
    const s = JSON.parse(fs.readFileSync(STORE, 'utf8'));
    const { host, pathname } = new URL(url);
    const answer = (data, status = 200) => {
        fs.writeFileSync(STORE, JSON.stringify(s));
        return new Response(
            status === 204 ? null : JSON.stringify(data), { status }
        );
    };
    if (host === 'upload.test') {
        const image = s.images[pathname.slice(1)];
        image.bytes += body.length;
        return answer({});
    }
    const at = pathname.replace('/v1', '');
    const id = at.split('/')[2];
    const sent = body && JSON.parse(body).data;
    if (at.endsWith('/appStoreVersions')) {
        return answer({ data: [{ id: 'v', attributes: {
            versionString: '1.0.0', appVersionState: s.state
        } }] });
    }
    if (at.endsWith('/appStoreVersionLocalizations')) {
        return answer({ data: s.locales.map(locale =>
            ({ id: locale, attributes: { locale } })) });
    }
    if (at.endsWith('/placements')) {
        const mine = Object.entries(s.placements)
            .filter(([, p]) => p.locale === id);
        return answer({
            data: mine.map(([key, p]) => ({
                id: key,
                attributes: { placementType: p.type, state: 'OK' },
                relationships: { image: { data: { id: p.image } } }
            })),
            included: mine.map(([, p]) => ({
                id: p.image,
                attributes: { referenceName: s.images[p.image].name }
            }))
        });
    }
    if (at.endsWith('/assetLibrary')) {
        return answer({ data: { id: 'lib' } });
    }
    if (at.endsWith('/images')) {
        return answer({ data: Object.entries(s.images).map(([key, i]) =>
            ({ id: key, attributes: {
                referenceName: i.name, state: i.state
            } })) });
    }
    if (method === 'POST' && at === '/appAssetLibraryImages') {
        const next = 'i' + Object.keys(s.images).length;
        const { referenceName, fileSize, category } = sent.attributes;
        s.images[next] = {
            name: referenceName, size: fileSize, category, bytes: 0,
            state: 'AWAITING_UPLOAD'
        };
        const half = Math.floor(fileSize / 2);
        return answer({ data: { id: next, attributes: { uploadOperations: [
            [0, half], [half, fileSize - half]
        ].map(([offset, length]) => ({
            method: 'PUT', url: 'https://upload.test/' + next, offset, length,
            requestHeaders: []
        })) } } });
    }
    if (method === 'PATCH') {
        s.images[id].state = s.refuse ? 'FAILED' : 'PREPARE_FOR_SUBMISSION';
        return answer({ data: {} });
    }
    if (method === 'DELETE') {
        delete s.placements[id];
        return answer(null, 204);
    }
    if (method === 'POST') {
        s.count += 1;
        s.placements['p' + s.count] = {
            type: sent.attributes.placementType,
            locale: sent.relationships.appStoreVersionLocalization.data.id,
            image: sent.relationships.image.data.id
        };
        return answer({ data: {} });
    }
    return answer({ data: { attributes: s.images[id] } });
};
`;

function send(...args) {
    const { status, stdout, stderr } = spawnSync(process.execPath, [
        '--import', pathToFileURL(fake).href,
        path.join(project, 'scripts/store/store-creatives.mjs'), ...args
    ], {
        cwd: project,
        encoding: 'utf8',
        input: '',
        env: {
            ...process.env, STORE: store, EXPO_ASC_API_KEY_PATH: key,
            EXPO_ASC_KEY_ID: 'K', EXPO_ASC_ISSUER_ID: 'I'
        }
    });
    return { status, out: stdout + stderr };
}

async function draw(kind, locale, background, more = {}) {
    const height = { header: 1646, search: 2560 }[kind];
    fs.mkdirSync(path.join(shots, kind), { recursive: true });
    await sharp({ create: {
        width: 3840, height, channels: 3, background, ...more
    } }).png().toFile(path.join(shots, kind, `${locale}.png`));
}

describe('store-creatives', () => {
    let locales = [];

    before(() => {
        execFileSync('node', [
            CLI, 'create', '--preset', 'local', '--name', 'Poster',
            '--out', project, '--yes'
        ], { stdio: 'pipe' });
        execFileSync(
            'node', [CLI, 'add', 'store', project, '--yes'],
            { stdio: 'pipe' }
        );
        fs.writeFileSync(fake, FAKE);
        fs.writeFileSync(key, generateKeyPairSync('ec', {
            namedCurve: 'P-256'
        }).privateKey.export({ type: 'pkcs8', format: 'pem' }));
        const file = path.join(app, 'eas.json');
        fs.writeFileSync(file, fs.readFileSync(file, 'utf8')
            .replace('TODO_APP_STORE_CONNECT_APP_ID', '123'));
        locales = Object.keys(JSON.parse(fs.readFileSync(
            path.join(app, 'store.config.json'), 'utf8'
        )).apple.info);
    });

    beforeEach(() => {
        fs.rmSync(shots, { recursive: true, force: true });
        fs.writeFileSync(store, JSON.stringify({
            state: 'PREPARE_FOR_SUBMISSION', locales, images: {},
            placements: {}, count: 0
        }));
    });

    after(() => fs.rmSync(root, { recursive: true, force: true }));

    it('uploads, places, and skips what is there', async () => {
        for (const locale of locales) {
            await draw('header', locale, 'red');
            await draw('search', locale, 'blue');
        }
        const first = send('--yes');
        assert.equal(first.status, 0, first.out);
        const { images, placements } = readStore();
        assert.equal(Object.keys(placements).length, locales.length * 2);
        for (const image of Object.values(images)) {
            assert.equal(image.bytes, image.size);
            assert.equal(image.category, 'CREATIVE_ASSETS');
        }
        const before = fs.readFileSync(store, 'utf8');
        const again = send('--yes');
        assert.equal(again.status, 0, again.out);
        assertHas(again.out, ' 0 to send');
        assert.equal(fs.readFileSync(store, 'utf8'), before);

        await draw('header', locales[0], 'green');
        assert.equal(send('--yes').status, 0);
        const now = readStore();
        assert.equal(Object.keys(now.placements).length, locales.length * 2);
        assert.equal(
            Object.keys(now.images).length, Object.keys(images).length + 1
        );
    });

    it('with no image sends nothing, and asks before it sends', async () => {
        assertHas(send().out, 'nothing to send');
        await draw('header', locales[0], 'red');
        assert.equal(send('--dry').status, 0);
        const { status, out } = send();
        assert.equal(status, 1);
        assertHas(out, 'No terminal');
        assert.deepEqual(readStore().images, {});
    });

    it('stops on a wrong size, alpha, flag or closed version', async () => {
        assert.equal(send('--chek').status, 1);
        await draw('header', locales[0], 'red', { height: 1000 });
        assertHas(send('--yes').out, 'must be 3840x1646');
        await draw('header', locales[0], '#ff000080', { channels: 4 });
        assert.match(send('--yes').out, /no\s+alpha/);
        await draw('header', locales[0], 'red');
        fs.writeFileSync(store, JSON.stringify({
            ...readStore(), state: 'WAITING_FOR_REVIEW'
        }));
        assertHas(send('--yes').out, 'No version is open');
        assert.deepEqual(readStore().images, {});
    });

    it('keeps the image that is there when Apple refuses the new', async () => {
        await draw('header', locales[0], 'red');
        assert.equal(send('--yes').status, 0);
        const { placements } = readStore();
        await draw('header', locales[0], 'blue');
        fs.writeFileSync(
            store, JSON.stringify({ ...readStore(), refuse: true })
        );
        assertHas(send('--yes').out, 'Apple refused the image');
        assert.deepEqual(readStore().placements, placements);
    });
});

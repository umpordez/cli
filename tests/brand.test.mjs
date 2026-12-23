import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { scaffoldProject } from '../create.mjs';
import { PRESETS, VALIDATORS, resolveDetails } from '../details.mjs';
import {
    BRAND_GLYPHS, BRAND_STYLES, brandFiles, generateIcons, initialsOf
} from '../brand.mjs';
import {
    askBrand, changeBrand, redrawBrand, setInProject
} from '../set.mjs';
import { readManifest, updateProject } from '../update.mjs';

const CLI = path.join(import.meta.dirname, '..', 'cli.mjs');
const APP = 'mobile/meu-app';
const ASSETS = `${APP}/assets`;
const SITE = 'ui/site/public';
const log = console.log;
let root;

before(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-brand-'));
    console.log = () => {};
});

after(() => {
    console.log = log;
    fs.rmSync(root, { recursive: true, force: true });
});

async function scaffold(preset, id, answers = {}) {
    const dir = path.join(root, id);
    const details = resolveDetails({
        ...PRESETS[preset].details,
        name: 'Meu App',
        description: 'Um app de exemplo, com acento e tudo',
        outputDir: dir,
        ...answers
    });
    await scaffoldProject(details);
    const at = rel => path.join(dir, rel);
    return {
        dir,
        details,
        at,
        has: rel => fs.existsSync(at(rel)),
        read: rel => fs.readFileSync(at(rel), 'utf8'),
        bytes: rel => fs.readFileSync(at(rel)).toString('base64'),
        json: rel => JSON.parse(fs.readFileSync(at(rel), 'utf8'))
    };
}

const circle = (color, w = 10, h = 10) =>
    '<svg xmlns="http://www.w3.org/2000/svg" '
    + `viewBox="0 0 ${w} ${h}"><ellipse cx="${w / 2}" cy="${h / 2}" `
    + `rx="${w / 2}" ry="${h / 2}" fill="${color}"/></svg>`;

const imagesOf = p => Object.fromEntries(
    brandFiles(p.details).map(rel => [rel, p.bytes(rel)])
);

async function saying(work) {
    const lines = [];
    const quiet = console.log;
    console.log = (...args) => lines.push(args.join(' '));
    try {
        await work();
    } finally {
        console.log = quiet;
    }
    const failed = process.exitCode === 1;
    process.exitCode = 0;
    return { said: lines.join('\n'), failed };
}

function person(...answers) {
    return async questions => {
        const replies = {};
        for (const question of questions) {
            if (question.when && !question.when(replies)) {
                continue;
            }
            const typed = answers.shift();
            const value = question.filter ? question.filter(typed) : typed;
            const picks = question.choices?.map(choice => choice.value);
            assert.ok(!picks || picks.includes(value), `${value}: ${picks}`);
            const valid = await question.validate?.(value) ?? true;
            assert.equal(valid, true);
            replies[question.name] = value;
        }
        return replies;
    };
}

const OPAQUE = true;
const CLEAR = false;

const MOBILE = {
    'icon.png': [1024, 1024, OPAQUE],
    'appstore.png': [1024, 1024, OPAQUE],
    'playstore.png': [512, 512, OPAQUE],
    'feature-graphic.png': [1024, 500, OPAQUE],
    'adaptive-background.png': [1024, 1024, OPAQUE],
    'adaptive-icon.png': [1024, 1024, CLEAR],
    'adaptive-monochrome.png': [1024, 1024, CLEAR],
    'notification-icon.png': [96, 96, CLEAR],
    'splash-icon.png': [1200, 1200, CLEAR],
    'favicon.png': [48, 48, CLEAR]
};

const SITE_IMAGES = {
    'img/og.png': [1200, 630, OPAQUE],
    'img/apple-touch-icon.png': [180, 180, OPAQUE],
    'img/icon-maskable-512.png': [512, 512, OPAQUE],
    'img/icon-192.png': [192, 192, CLEAR],
    'img/icon-512.png': [512, 512, CLEAR]
};

const VECTORS = [
    `${SITE}/favicon.svg`, `${SITE}/img/logo.svg`, 'ui/admin/public/logo.svg'
];

async function assertImages(p, dir, images) {
    for (const [name, [width, height, opaque]] of Object.entries(images)) {
        const rel = `${dir}/${name}`;
        const meta = await sharp(p.at(rel)).metadata();
        assert.equal(meta.format, 'png', rel);
        assert.deepEqual([meta.width, meta.height], [width, height], rel);
        assert.equal(meta.hasAlpha, !opaque, `${rel}: alpha`);
        if (!opaque) {
            const { channels } = await sharp(p.at(rel)).stats();
            assert.ok(channels[3].min < 255, `${rel}: nothing is clear`);
            assert.ok(channels[3].max === 255, `${rel}: nothing is drawn`);
        }
    }
}

async function assertWhiteOnly(file) {
    const { data, info } = await sharp(file).raw()
        .toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += info.channels) {
        if (data[i + 3] > 0) {
            assert.deepEqual(
                [data[i], data[i + 1], data[i + 2]], [255, 255, 255], file
            );
        }
    }
}

async function inkBox(file) {
    const { info } = await sharp(file).trim({ threshold: 40 })
        .toBuffer({ resolveWithObject: true });
    const left = -info.trimOffsetLeft;
    const top = -info.trimOffsetTop;
    return {
        left, top, right: left + info.width, bottom: top + info.height
    };
}

function assertIco(file) {
    const ico = fs.readFileSync(file);
    assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2)], [0, 1]);
    const count = ico.readUInt16LE(4);
    const sizes = [];
    for (let i = 0; i < count; i++) {
        const at = 6 + i * 16;
        const length = ico.readUInt32LE(at + 8);
        const offset = ico.readUInt32LE(at + 12);
        const image = ico.subarray(offset, offset + length);
        assert.equal(image.subarray(1, 4).toString(), 'PNG');
        sizes.push(ico.readUInt8(at));
    }
    assert.deepEqual(sizes, [16, 32, 48]);
}

describe('brand', () => {
    it('saas: every file, the right size, no alpha where a store '
        + 'refuses it', async () => {
        const p = await scaffold('saas', 'saas');
        const expected = [
            ...Object.keys(MOBILE).map(name => `${ASSETS}/${name}`),
            ...Object.keys(SITE_IMAGES).map(name => `${SITE}/${name}`),
            `${SITE}/favicon.ico`,
            ...VECTORS
        ].sort();
        assert.deepEqual(brandFiles(p.details).sort(), expected);
        assert.deepEqual(
            Object.keys(readManifest(p.dir).brand).sort(), expected
        );
        await assertImages(p, ASSETS, MOBILE);
        await assertImages(p, SITE, SITE_IMAGES);
        assertIco(p.at(`${SITE}/favicon.ico`));
        await assertWhiteOnly(p.at(`${ASSETS}/adaptive-monochrome.png`));
        await assertWhiteOnly(p.at(`${ASSETS}/notification-icon.png`));

        for (const rel of VECTORS) {
            const svg = p.read(rel);
            assert.doesNotMatch(svg, /<text|font-family/, rel);
            const meta = await sharp(p.at(rel)).metadata();
            assert.ok(meta.width >= 64 && meta.height === 64, rel);
        }

        const app = p.json(`${APP}/app.json`).expo;
        const refs = [
            app.icon,
            ...Object.values(app.android.adaptiveIcon)
                .filter(value => value.startsWith('./')),
            app.plugins.find(plugin => plugin[0] === 'expo-splash-screen')[1]
                .image
        ];
        assert.equal(refs.length, 5);
        for (const ref of refs) {
            assert.ok(p.has(path.join(APP, ref)), ref);
        }

        const manifest = p.json(`${SITE}/site.webmanifest`);
        assert.equal(manifest.name, 'Meu App');
        for (const icon of manifest.icons) {
            const meta = await sharp(p.at(SITE + icon.src)).metadata();
            assert.equal(`${meta.width}x${meta.height}`, icon.sizes);
        }
        const head = p.read('ui/site/views/partials/head.ejs');
        for (const href of head.matchAll(/(?:href|content)="(\/[^"?<]+)"/g)) {
            if (/\.(png|svg|ico|webmanifest)$/.test(href[1])) {
                assert.ok(p.has(SITE + href[1]), href[1]);
            }
        }
        assert.match(p.read('ui/admin/index.html'), /href="\/logo\.svg"/);
    });

    it('only the pieces a project has', async () => {
        const web = await scaffold('web', 'web');
        assert.ok(!web.has('mobile'));
        assert.ok(web.has(`${SITE}/img/logo.svg`));
        assert.ok(web.has('scripts/brand.sh'));

        const local = await scaffold('local', 'local');
        assert.deepEqual(
            brandFiles(local.details).sort(),
            Object.keys(MOBILE).map(name => `${ASSETS}/${name}`).sort()
        );
        assert.ok(local.has('scripts/brand.sh'));

        for (const preset of ['mcp', 'local-web']) {
            const p = await scaffold(preset, preset);
            assert.deepEqual(brandFiles(p.details), []);
            assert.deepEqual(readManifest(p.dir).brand, {});
            assert.ok(!p.has('scripts/brand.sh'));
        }
    });

    it('every style and mark: sizes hold, the Android foreground stays '
        + 'in the safe zone', async () => {
        const letters = ['', 'Abc', 'é'];
        const seen = new Set();
        for (const style of BRAND_STYLES) {
            const marks = style === 'tile'
                ? [...letters, ...BRAND_GLYPHS]
                : letters;
            for (const mark of marks) {
                const dir = path.join(root, 'styles', `${style}-${mark}`);
                const written = await generateIcons({
                    outDir: dir,
                    primaryColor: style === 'serif' ? '#facc15' : '#7c3aed',
                    name: 'Olá Mundo',
                    style,
                    mark
                });
                assert.equal(written.length, Object.keys(MOBILE).length);
                const p = { at: rel => path.join(dir, rel) };
                await assertImages(p, '.', MOBILE);

                const box = await inkBox(p.at('adaptive-icon.png'));
                const edge = 1024 * (1 - 66 / 108) / 2;
                assert.ok(
                    Math.min(box.left, box.top) >= edge
                    && Math.max(box.right, box.bottom) <= 1024 - edge,
                    `${style} ${mark}: ${JSON.stringify(box)}`
                );
                const note = await inkBox(p.at('notification-icon.png'));
                assert.ok(
                    note.left >= 4 && note.right <= 92
                    && note.top >= 4 && note.bottom <= 92,
                    `${style} ${mark}: ${JSON.stringify(note)}`
                );
                seen.add(fs.readFileSync(p.at('icon.png'), 'base64'));
            }
        }
        assert.equal(
            seen.size,
            BRAND_STYLES.length * letters.length + BRAND_GLYPHS.length
        );
    });

    it('a mark sits in the middle of the icon', async () => {
        for (const mark of ['A', 'J', 'L', 'Q', 'W', 'spark', 'play']) {
            const dir = path.join(root, 'centre', mark);
            await generateIcons({
                outDir: dir, primaryColor: '#2563eb', name: mark, mark
            });
            const box = await inkBox(path.join(dir, 'adaptive-icon.png'));
            const x = (box.left + box.right) / 2;
            const y = (box.top + box.bottom) / 2;
            assert.ok(Math.abs(x - 512) < 40, `${mark}: x ${x}`);
            assert.ok(Math.abs(y - 512) < 60, `${mark}: y ${y}`);
        }
    });

    it('initials come from the words of the name', () => {
        assert.equal(initialsOf('SayK'), 'SK');
        assert.equal(initialsOf('Theo'), 'T');
        assert.equal(initialsOf('Edit This Audio'), 'ET');
        assert.equal(initialsOf('água-viva'), 'AV');
        assert.equal(initialsOf('99 Balões'), '9B');
        assert.equal(initialsOf('…'), 'A');
    });

    it('create and set take a style and a mark, and refuse others', () => {
        assert.equal(VALIDATORS.brandStyle('tile'), true);
        assert.notEqual(VALIDATORS.brandStyle('neon'), true);
        for (const mark of ['', 'SK', 'é', 'spark', 'ring']) {
            assert.equal(VALIDATORS.brandMark(mark), true, mark);
        }
        for (const mark of ['ABCD', 'a b', '<b>', 'sparkle']) {
            assert.notEqual(VALIDATORS.brandMark(mark), true, mark);
        }
    });

    it('scripts/brand.sh draws again with another style, and keeps a '
        + 'file made by hand', async () => {
        const p = await scaffold('saas', 'script');
        const bin = path.join(root, 'bin');
        fs.mkdirSync(bin, { recursive: true });
        fs.writeFileSync(
            path.join(bin, 'umpordez'),
            `#!/bin/sh\nexec "${process.execPath}" "${CLI}" "$@"\n`,
            { mode: 0o755 }
        );
        const mine = await sharp({
            create: {
                width: 1024, height: 1024, channels: 3, background: '#ff0066'
            }
        }).png().toBuffer();
        fs.writeFileSync(p.at(`${ASSETS}/icon.png`), mine);
        const before = Object.fromEntries(
            brandFiles(p.details).map(rel => [rel, p.bytes(rel)])
        );

        const out = execFileSync(
            p.at('scripts/brand.sh'),
            ['--style', 'wordmark', '--mark', 'spark', '--yes'],
            {
                encoding: 'utf8',
                env: {
                    ...process.env,
                    PATH: `${bin}${path.delimiter}${process.env.PATH}`
                }
            }
        );
        assert.match(out, /icon\.png/);
        assert.match(out, /umpordez brand --all/);

        for (const rel of brandFiles(p.details)) {
            if (rel === `${ASSETS}/icon.png`) {
                assert.equal(p.bytes(rel), before[rel], rel);
            } else {
                assert.notEqual(p.bytes(rel), before[rel], rel);
            }
        }
        const manifest = readManifest(p.dir);
        assert.equal(manifest.details.brandStyle, 'wordmark');
        assert.equal(manifest.details.brandMark, 'spark');
        assert.ok(!Object.hasOwn(manifest.brand, `${ASSETS}/icon.png`));
        const app = p.json(`${APP}/app.json`).expo;
        assert.equal(app.android.adaptiveIcon.backgroundColor, '#0E1116');
        await assertImages(p, ASSETS, MOBILE);
        await assertImages(p, SITE, SITE_IMAGES);

        await redrawBrand(p.dir, { all: true, yes: true });
        assert.notEqual(
            p.bytes(`${ASSETS}/icon.png`), before[`${ASSETS}/icon.png`]
        );
        const again = Object.fromEntries(
            brandFiles(p.details).map(rel => [rel, p.bytes(rel)])
        );
        await updateProject(p.dir, { yes: true });
        for (const [rel, bytes] of Object.entries(again)) {
            assert.equal(p.bytes(rel), bytes, rel);
        }
    });

    it('brand/logo.svg: every file is made from your own logo', async () => {
        const p = await scaffold('saas', 'own');
        const before = Object.fromEntries(
            brandFiles(p.details).map(rel => [rel, p.bytes(rel)])
        );
        fs.mkdirSync(p.at('brand'));
        fs.writeFileSync(
            p.at('brand/logo.svg'),
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">'
            + '<circle cx="5" cy="5" r="5" fill="#ffcc00"/></svg>'
        );
        await redrawBrand(p.dir, { yes: true });
        for (const rel of brandFiles(p.details)) {
            if (!rel.endsWith('adaptive-background.png')) {
                assert.notEqual(p.bytes(rel), before[rel], rel);
            }
        }
        assert.match(p.read(`${SITE}/favicon.svg`), /data:image\/svg\+xml/);
        await assertImages(p, ASSETS, MOBILE);
        await assertImages(p, SITE, SITE_IMAGES);
        await assertWhiteOnly(p.at(`${ASSETS}/adaptive-monochrome.png`));

        const { data } = await sharp(p.at(`${ASSETS}/icon.png`))
            .extract({ left: 512, top: 512, width: 1, height: 1 })
            .raw().toBuffer({ resolveWithObject: true });
        assert.deepEqual([...data], [255, 204, 0]);
        assert.ok(fs.existsSync(p.at('brand/logo.svg')));
        await updateProject(p.dir, { yes: true });
        assert.ok(fs.existsSync(p.at('brand/logo.svg')));
    });

    it('--logo: saves the file, keeps the one that was there, and none '
        + 'goes back to the drawn one', async () => {
        const p = await scaffold('saas', 'logo');
        const drawn = imagesOf(p);
        const first = path.join(root, 'first.svg');
        const second = path.join(root, 'second.png');
        fs.writeFileSync(first, circle('#ffcc00'));
        await sharp(Buffer.from(circle('#00cc66')), { density: 6000 })
            .png().toFile(second);
        const run = logo => saying(
            () => redrawBrand(p.dir, { logo, yes: true })
        );

        const one = await run(first);
        assert.equal(p.read('brand/logo.svg'), circle('#ffcc00'));
        assert.match(one.said, /Your logo is in .*brand\/logo\.svg/);
        assert.match(one.said, /New images:/);
        assert.match(one.said, /prebuild\.sh/);
        assert.match(p.read(`${SITE}/favicon.svg`), /data:image\/svg/);
        const withFirst = imagesOf(p);

        const two = await run(second);
        assert.ok(!p.has('brand/logo.svg'));
        assert.equal(p.read('brand/logo-old-1.svg'), circle('#ffcc00'));
        assert.match(two.said, /is now in .*brand\/logo-old-1\.svg/);
        assert.equal(
            p.bytes('brand/logo.png'), fs.readFileSync(second, 'base64')
        );
        await assertImages(p, ASSETS, MOBILE);

        const mark = await saying(
            () => redrawBrand(p.dir, { mark: 'bolt', yes: true })
        );
        assert.match(mark.said, /mark does not show/);
        await saying(() => redrawBrand(p.dir, { mark: '', yes: true }));

        await run('none');
        assert.ok(!p.has('brand/logo.png') && p.has('brand/logo-old-1.png'));
        assert.deepEqual(imagesOf(p), drawn);

        await run(p.at('brand/logo-old-1.svg'));
        assert.deepEqual(imagesOf(p), withFirst);
        await run('none');
        assert.deepEqual(
            fs.readdirSync(p.at('brand')).sort(),
            ['logo-old-1.png', 'logo-old-1.svg']
        );
    });

    it('--logo refuses what cannot be an icon, and changes nothing',
        async () => {
            const p = await scaffold('local', 'refused');
            fs.mkdirSync(p.at('brand'));
            fs.writeFileSync(p.at('brand/logo.svg'), circle('#ffcc00'));
            await redrawBrand(p.dir, { yes: true });
            const before = imagesOf(p);
            const manifest = p.read('.umpordez/manifest.json');
            const at = name => path.join(root, name);
            const clear = { r: 0, g: 0, b: 0, alpha: 0 };
            const plain = (width, height, background) => sharp({
                create: { width, height, channels: 4, background }
            });
            await plain(100, 100, '#ff0066').png().toFile(at('small.png'));
            await plain(800, 800, '#ff0066').jpeg().toFile(at('photo.png'));
            await plain(800, 800, clear).png().toFile(at('empty.png'));
            fs.writeFileSync(at('wide.svg'), circle('#ff0066', 90, 20));
            fs.writeFileSync(at('text.svg'), 'not an image');

            for (const [logo, why] of [
                [true, /Which file/],
                [at('nowhere.svg'), /There is no file/],
                [root, /There is no file/],
                [at('text.svg'), /not an image/],
                [at('photo.png'), /jpeg file/],
                [at('small.png'), /too small: 100 x 100/],
                [at('empty.png'), /empty/],
                [at('wide.svg'), /too wide.*4\.5 to 1/]
            ]) {
                const { said, failed } = await saying(
                    () => redrawBrand(p.dir, { logo, color: '0f766e' })
                );
                assert.match(said, why);
                assert.ok(failed, String(logo));
            }
            assert.deepEqual(imagesOf(p), before);
            assert.equal(p.read('.umpordez/manifest.json'), manifest);
            assert.equal(p.read('brand/logo.svg'), circle('#ffcc00'));

            fs.writeFileSync(p.at('brand/logo.svg'), 'broken');
            const broken = await saying(() => redrawBrand(p.dir));
            assert.ok(broken.failed);
            assert.deepEqual(imagesOf(p), before);
        });

    it('--color is the same change as umpordez set color', async () => {
        const [one, two] = [
            await scaffold('saas', 'color-brand'),
            await scaffold('saas', 'color-set')
        ];
        await redrawBrand(one.dir, { color: '0f766e', yes: true });
        await setInProject('color', '0f766e', two.dir, { yes: true });
        const [a, b] = [one, two].map(p => readManifest(p.dir));
        assert.equal(a.details.primaryColor, '#0f766e');
        assert.deepEqual(a.brand, b.brand);
        const { said } = await saying(
            () => setInProject('color', '0f766e', two.dir)
        );
        assert.match(said, /^Nothing to do/);
        const theme = `${APP}/src/theme/colors.ts`;
        assert.equal(one.read(theme), two.read(theme));
    });

    it('with no flags it asks one thing, then draws', async () => {
        const p = await scaffold('local', 'asks');
        const mine = circle('#123456');
        const file = path.join(root, 'my logo.svg');
        fs.writeFileSync(file, mine);
        fs.writeFileSync(p.at(`${ASSETS}/favicon.png`), 'mine');
        const answer = (...answers) => saying(
            () => changeBrand(p.dir, person(...answers))
        );
        const now = () => readManifest(p.dir).details;

        const style = await answer('brand', 'tile');
        assert.equal(now().brandStyle, 'tile');
        assert.match(style.said, /You replaced these.*\n.*\n.*favicon\.png/);
        assert.equal(p.read(`${ASSETS}/favicon.png`), 'mine');
        await answer('mark', 'spark');
        assert.equal(now().brandMark, 'spark');
        await answer('mark', 'letters', 'Xy');
        assert.equal(now().brandMark, 'Xy');
        await answer('mark', '');
        assert.equal(now().brandMark, '');
        await answer('color', '#be123c');
        assert.equal(now().primaryColor, '#be123c');

        const before = imagesOf(p);
        const again = await answer('again');
        assert.match(again.said, /same as before/);
        const cancel = await answer('cancel');
        assert.match(cancel.said, /Nothing was changed/);
        assert.deepEqual(imagesOf(p), before);

        await answer('logo', `'${file}' `);
        assert.equal(p.read('brand/logo.svg'), mine);
        await answer('drawn');
        assert.ok(!p.has('brand/logo.svg'));
        assert.deepEqual(imagesOf(p), before);

        await askBrand(p.details, 'brand/logo.svg', async ([question]) => {
            const values = question.choices.map(choice => choice.value);
            assert.ok(!values.includes('mark') && values.includes('drawn'));
            return { what: 'cancel' };
        });
    });

    it('without a terminal it never asks, and refuses an unknown flag',
        async () => {
            const p = await scaffold('local', 'no-tty');
            const run = (...flags) => execFileSync(
                process.execPath, [CLI, 'brand', p.dir, ...flags],
                { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
            );
            fs.rmSync(p.at(`${ASSETS}/icon.png`));
            const out = run();
            assert.doesNotMatch(out, /What do you want/);
            assert.match(out, /icon\.png/);
            assert.ok(p.has(`${ASSETS}/icon.png`));
            assert.throws(() => run('--colour', '0f766e'), /Command failed/);
        });

    it('a project from before: its icons are not ours to redraw',
        async () => {
            const p = await scaffold('local', 'legacy');
            const manifestFile = p.at('.umpordez/manifest.json');
            const manifest = p.json('.umpordez/manifest.json');
            delete manifest.brand;
            delete manifest.details.brandStyle;
            delete manifest.details.brandMark;
            fs.writeFileSync(manifestFile, JSON.stringify(manifest));

            const dot = await sharp(Buffer.from(
                '<svg xmlns="http://www.w3.org/2000/svg" width="1024" '
                + 'height="1024"><rect x="312" y="412" width="400" '
                + 'height="200" fill="#123456"/></svg>'
            )).png().toBuffer();
            fs.writeFileSync(p.at(`${ASSETS}/adaptive-icon.png`), dot);
            for (const name of ['adaptive-background.png',
                'adaptive-monochrome.png', 'notification-icon.png']) {
                fs.rmSync(p.at(`${ASSETS}/${name}`));
            }
            const icon = p.bytes(`${ASSETS}/icon.png`);

            await setInProject('color', '#be123c', p.dir, { yes: true });
            assert.equal(p.bytes(`${ASSETS}/icon.png`), icon);
            assert.equal(
                fs.readFileSync(p.at(`${ASSETS}/adaptive-icon.png`))
                    .toString('base64'),
                dot.toString('base64')
            );
            await assertImages(p, ASSETS, MOBILE);

            const flat = await sharp(
                p.at(`${ASSETS}/adaptive-background.png`)
            ).stats();
            assert.deepEqual(
                flat.channels.map(channel => [channel.min, channel.max]),
                [[190, 190], [18, 18], [60, 60]]
            );
            await assertWhiteOnly(p.at(`${ASSETS}/adaptive-monochrome.png`));
            const box = await inkBox(
                p.at(`${ASSETS}/adaptive-monochrome.png`)
            );
            assert.ok(
                Math.abs((box.right - box.left) / (box.bottom - box.top) - 2)
                    < 0.1,
                JSON.stringify(box)
            );
            assert.deepEqual(
                Object.keys(readManifest(p.dir).brand).sort(),
                ['adaptive-background.png', 'adaptive-monochrome.png',
                    'notification-icon.png'].map(n => `${ASSETS}/${n}`)
            );
        });

    it('update: a missing file comes back, the others are not touched',
        async () => {
            const p = await scaffold('saas', 'missing');
            const before = Object.fromEntries(
                brandFiles(p.details).map(rel => [rel, p.bytes(rel)])
            );
            fs.rmSync(p.at(`${SITE}/favicon.ico`));
            fs.writeFileSync(p.at(`${SITE}/img/logo.svg`), '<svg/>');
            await updateProject(p.dir, { yes: true });
            assert.equal(
                p.bytes(`${SITE}/favicon.ico`), before[`${SITE}/favicon.ico`]
            );
            assert.equal(p.read(`${SITE}/img/logo.svg`), '<svg/>');
            await setInProject('brand', 'serif', p.dir, { yes: true });
            assert.equal(p.read(`${SITE}/img/logo.svg`), '<svg/>');
            assert.notEqual(
                p.bytes(`${SITE}/favicon.ico`), before[`${SITE}/favicon.ico`]
            );
        });
});

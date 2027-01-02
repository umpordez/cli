import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    SCRIPTS_MOVED, SCRIPTS_RENAMED, applyMoves
} from '../core/sync/moves.mjs';
import { mobileApps } from '../core/components.mjs';
import { sha256, writeProjectFile } from '../core/project-files.mjs';
import { withoutDefaultApp } from '../core/template-variables.mjs';
import {
    ADOPTED, kitVersion, readManifest, writeManifest
} from '../core/manifest.mjs';
import { cyan, dim, green, red, yellow } from '../core/terminal.mjs';

const SCRIPTS = fileURLToPath(new URL(
    '../template/scripts/', import.meta.url
));
export const RELEASE_KIT = [
    'app/bump-version.sh',
    'app/clean-appledouble.sh',
    'github-release.mjs',
    'release/apple-review.mjs',
    'release/archive-ios.sh',
    'release/build-android.sh',
    'release/changelog.mjs',
    'release/claude-notes.mjs',
    'release/extract-play-key.mjs',
    'release/notes.mjs',
    'release/pre-release.mjs',
    'release/release-android.sh',
    'release/release-preflight.sh',
    'release/submit-review.mjs',
    'release/terminal.mjs',
    'release/version.mjs',
    'shots/lib.mjs',
    'store/app-store-pull.mjs',
    'store/apple.mjs',
    'store/check-store.mjs',
    'store/google.mjs',
    'store/lib.mjs',
    'store/play-images.mjs',
    'store/play-listing.mjs',
    'store/play-tracks.mjs',
    'store/store-creatives.mjs',
    'store/store-listing.mjs',
    'store/store-screenshots.mjs'
];

const WITH_DEFAULT_APP = ['shots/lib.mjs'];

function readExpo(projectDir, dir) {
    const file = path.join(projectDir, dir, 'app.json');
    return fs.existsSync(file)
        ? JSON.parse(fs.readFileSync(file, 'utf8')).expo ?? null
        : null;
}

function findApps(projectDir) {
    const mobile = path.join(projectDir, 'mobile');
    const inside = fs.existsSync(mobile)
        ? fs.readdirSync(mobile).sort().map(name => `mobile/${name}`)
        : [];
    return ['mobile', ...inside]
        .filter(dir => readExpo(projectDir, dir))
        .map(dir => ({ name: readExpo(projectDir, dir).slug, dir }));
}

function parseApp(text) {
    const [, name, dir, changelog] =
        /^([\w-]+)=([^:]+?)\/?(?::(.+))?$/.exec(text) ?? [];
    if (!name || name === 'all') {
        throw new Error(`--app ${text}: write it as name=folder, or `
            + 'name=folder:Changelog heading');
    }
    return { name, dir, ...(changelog ? { changelog } : {}) };
}

function appsOf(projectDir, manifest, given) {
    if (given.length) {
        return given.map(parseApp);
    }
    if (manifest?.details?.mobileApps) {
        return manifest.details.mobileApps;
    }
    const found = findApps(projectDir);
    const own = manifest?.details?.slug
        ? found.find(({ dir }) => dir === `mobile/${manifest.details.slug}`)
        : null;
    return own ? [own, ...found.filter(app => app !== own)] : found;
}

function checkApps(projectDir, apps) {
    if (!apps.length) {
        throw new Error('No Expo app in mobile/ or mobile/<name>/: say '
            + 'where it is with --app name=folder');
    }
    const wrong = apps.find(({ dir }) => !readExpo(projectDir, dir));
    if (wrong) {
        throw new Error(`${wrong.dir}/app.json has no Expo app.`);
    }
    if (new Set(apps.map(({ name }) => name)).size !== apps.length) {
        throw new Error('Two apps have the same name.');
    }
}

function detailsOf(projectDir, manifest, apps) {
    const { name, slug } = readExpo(projectDir, apps[0].dir);
    return { name, slug, ...manifest?.details, mobileApps: apps };
}

function withKitRules(name, details) {
    const text = fs.readFileSync(path.join(SCRIPTS, name), 'utf8');
    return WITH_DEFAULT_APP.includes(name)
        ? text
        : withoutDefaultApp(text, details);
}

function renderKit(details) {
    return RELEASE_KIT.map(name => [
        `scripts/${name}`,
        withKitRules(name, details)
            .replaceAll('{{MOBILE_DIR}}', () => mobileApps(details)[0].dir)
    ]);
}

async function writeKit(projectDir, details, recorded, replace) {
    const kit = new Map(renderKit(details));
    await applyMoves(projectDir, recorded, kit, {
        ...SCRIPTS_MOVED, ...SCRIPTS_RENAMED
    });
    const hashes = {};
    const kept = [];
    for (const [rel, text] of kit) {
        const abs = path.join(projectDir, rel);
        const mine = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
        const isYours = mine !== null && mine !== text
            && sha256(mine) !== recorded[rel];
        hashes[rel] = sha256(text);
        if (isYours && !replace) {
            kept.push(rel);
        } else if (mine !== text) {
            await writeProjectFile(projectDir, rel, text);
            console.log(`${green(mine === null ? '  +' : '  ↑')} ${rel}`);
        }
    }
    return { hashes, kept };
}

async function adoptProject(from, { apps = [], replace = false } = {}) {
    const projectDir = path.resolve(from);
    const manifest = readManifest(projectDir);
    const found = appsOf(projectDir, manifest, apps);
    checkApps(projectDir, found);
    const details = detailsOf(projectDir, manifest, found);
    const recorded = { ...manifest?.files };
    const { hashes, kept } = await writeKit(
        projectDir, details, recorded, replace
    );
    await writeManifest(projectDir, {
        generatedAt: new Date().toISOString(),
        preset: ADOPTED,
        templateVersion: kitVersion(),
        ...manifest,
        ...(manifest && manifest.preset !== ADOPTED
            ? {} : { templateVersion: kitVersion() }),
        details,
        files: { ...recorded, ...hashes }
    });
    console.log(`\n${green('Release commands of')} ${cyan(details.name)}`);
    for (const { name, dir } of found) {
        console.log(`  ${name} ${dim(dir)}`);
    }
    if (kept.length) {
        console.log(yellow('\n  These were here and stayed as they were. '
            + 'The commands expect the\n  versions of umpordez: --replace '
            + 'takes them.'));
        for (const rel of kept) {
            console.log(`    ${rel}`);
        }
    }
    console.log(dim('\n  Next: umpordez store-listing --pull'));
}

export async function runAdopt(args) {
    const apps = [];
    const rest = [];
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--app') {
            apps.push(args[++i] ?? '');
        } else {
            rest.push(args[i]);
        }
    }
    const strange = rest.find(arg =>
        arg.startsWith('--') && arg !== '--replace');
    try {
        if (strange) {
            throw new Error(`Unknown flag: ${strange}`);
        }
        await adoptProject(rest.find(arg => !arg.startsWith('--')) ?? '.', {
            apps, replace: rest.includes('--replace')
        });
    } catch (err) {
        console.log(red(err.message));
        process.exitCode = 1;
    }
}

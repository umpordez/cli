import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_LOCALES } from './languages.mjs';
import { componentsForPreset, wantsAppLanding } from './template-variables.mjs';

const MANIFEST_PATH = '.umpordez/manifest.json';
export const ADOPTED = 'adopted';
const PACKAGE = new URL('../package.json', import.meta.url);

export const kitVersion = () =>
    JSON.parse(fs.readFileSync(PACKAGE, 'utf8')).version;

export function detailsFromManifest(manifest) {
    const { details, preset } = manifest;
    return {
        serverUser: 'ubuntu',
        nodePath: '/usr/bin/node',
        buildsRepo: '',
        buildsDir: '../builds',
        prodSitePort: '',
        prodApiPort: '',
        prodSiteApiPort: '',
        prodMcpPort: '',
        defaultTheme: 'light',
        brandStyle: 'monogram',
        brandMark: '',
        ...withoutSecrets(details),
        locales: details.locales ?? DEFAULT_LOCALES,
        components: details.components ?? componentsForPreset(preset),
        appLanding: wantsAppLanding(details, preset)
    };
}

export function readManifest(projectDir) {
    const p = path.join(projectDir, MANIFEST_PATH);
    if (!fs.existsSync(p)) {
        return null;
    }
    try {
        return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch (err) {
        throw new Error(
            `manifest at ${p} is corrupt: ${err.message}`
        );
    }
}

const NEVER_SAVED = [
    'jwtTokenSecret',
    'contentSecret',
    'dbPassword',
    'adminPassword',
    'outputDir'
];

function withoutSecrets(details) {
    return Object.fromEntries(
        Object.entries(details ?? {})
            .filter(([key]) => !NEVER_SAVED.includes(key))
    );
}

export function findProject(from) {
    let dir = path.resolve(from);
    while (!readManifest(dir)) {
        const parent = path.dirname(dir);
        if (parent === dir) {
            return null;
        }
        dir = parent;
    }
    return dir;
}

export async function writeManifest(projectDir, manifest) {
    manifest = {
        ...manifest,
        details: withoutSecrets(manifest.details)
    };
    const dir = path.join(projectDir, '.umpordez');
    if (!fs.existsSync(dir)) {
        await fs.promises.mkdir(dir, { recursive: true });
    }
    await fs.promises.writeFile(
        path.join(projectDir, MANIFEST_PATH),
        JSON.stringify(manifest, null, 2) + '\n',
        'utf8'
    );
}

export async function saveDetails(projectDir, details) {
    const manifest = readManifest(projectDir);
    await writeManifest(projectDir, {
        ...manifest, details: { ...manifest.details, ...details }
    });
}

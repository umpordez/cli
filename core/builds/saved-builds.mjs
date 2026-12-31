import fs from 'node:fs';
import path from 'node:path';
import { dim, red } from '../terminal.mjs';
import { VALIDATORS } from '../details.mjs';
import { isGitUrl, tryGit } from '../git.mjs';
import {
    detailsFromManifest, readManifest, saveDetails
} from '../manifest.mjs';

const HAS_PASSWORD = /^https?:\/\/[^/]*@/;

function savedDetails(projectDir) {
    const manifest = projectDir && readManifest(projectDir);
    return manifest?.details ? detailsFromManifest(manifest) : null;
}

export function savedBuilds(projectDir) {
    const saved = savedDetails(projectDir);
    return saved
        ? {
            dir: path.resolve(projectDir, saved.buildsDir),
            repo: saved.buildsRepo
        }
        : {};
}

function repoToSave(saved, buildsDir) {
    const origin = tryGit(['config', '--get', 'remote.origin.url'], buildsDir);
    if (!isGitUrl(origin) || origin === saved.buildsRepo) {
        return {};
    }
    if (saved.buildsRepo) {
        console.log(red(`  The project says ${saved.buildsRepo}, `
            + `and ${buildsDir} has ${origin}.`));
        console.log(dim('  To change it: umpordez set builds-repo <git url>'));
        return {};
    }
    if (HAS_PASSWORD.test(origin)) {
        console.log(dim('  The remote has a password or token in it, so '
            + 'its address was not saved in the project.'));
        return {};
    }
    return { buildsRepo: origin };
}

function folderToSave(saved, projectDir, buildsDir) {
    const relative = path.relative(
        fs.realpathSync(projectDir), fs.realpathSync(buildsDir)
    );
    const isNew = relative !== saved.buildsDir
        && VALIDATORS.buildsDir(relative) === true;
    return isNew ? { buildsDir: relative } : {};
}

async function save(projectDir, found) {
    if (!Object.keys(found).length) {
        return;
    }
    await saveDetails(projectDir, found);
    console.log(dim(`  Saved in .umpordez/manifest.json, to commit: ${
        Object.values(found).join(', ')}`));
}

export async function rememberRepo(projectDir, buildsDir) {
    const saved = savedDetails(projectDir);
    if (saved) {
        await save(projectDir, repoToSave(saved, buildsDir));
    }
}

export async function rememberBuilds(projectDir, buildsDir) {
    const saved = savedDetails(projectDir);
    if (saved) {
        await save(projectDir, {
            ...repoToSave(saved, buildsDir),
            ...folderToSave(saved, projectDir, buildsDir)
        });
    }
}

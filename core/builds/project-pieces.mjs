import fs from 'node:fs';
import path from 'node:path';
import { hasDeploy } from '../layers.mjs';
import { ADOPTED, detailsFromManifest, readManifest } from '../manifest.mjs';

export const SITE_FOLDERS = ['ui/site', 'site'];

export function isPackage(dir) {
    return fs.existsSync(path.join(dir, 'package.json'));
}

export function readPackage(dir) {
    return JSON.parse(
        fs.readFileSync(path.join(dir, 'package.json'), 'utf8')
    );
}

const has = (appDir, dir) => fs.existsSync(path.join(appDir, dir));

export function hasMcpPackage(appDir) {
    return isPackage(path.join(appDir, 'mcp'))
        && !has(appDir, 'server/apps/mcp');
}

function runsOnServer(dir) {
    if (!isPackage(dir)) {
        return false;
    }
    const { scripts = {} } = readPackage(dir);
    return Boolean(scripts.build && scripts.start);
}

export function siteFolderOf(appDir) {
    const [standard, atRoot] = SITE_FOLDERS;
    return !has(appDir, standard) && runsOnServer(path.join(appDir, atRoot))
        ? atRoot
        : standard;
}

function piecesOnDisk(appDir) {
    const isMcpApp = has(appDir, 'server/apps/mcp');
    return {
        api: has(appDir, 'server')
            && (!isMcpApp || has(appDir, 'server/apps/api')),
        site: has(appDir, siteFolderOf(appDir)),
        admin: has(appDir, 'ui/admin'),
        mcp: isMcpApp || hasMcpPackage(appDir)
    };
}

function piecesOfManifest(appDir) {
    const manifest = readManifest(appDir);
    if (!manifest?.details) {
        return { api: true, site: true, admin: true, mcp: true };
    }
    const details = detailsFromManifest(manifest);
    if (manifest.preset === ADOPTED || !hasDeploy(details)) {
        return {};
    }
    const { server, site, adminUi, mcp } = details.components;
    return { api: server, site, admin: adminUi, mcp };
}

export function serverPieces(appDir) {
    const onDisk = piecesOnDisk(appDir);
    const ofManifest = piecesOfManifest(appDir);
    return Object.keys(onDisk)
        .filter(piece => onDisk[piece] && ofManifest[piece]);
}

export function folderOf(appDir, piece) {
    const folders = {
        admin: 'ui/admin', site: siteFolderOf(appDir), api: 'server'
    };
    return folders[piece] ?? (hasMcpPackage(appDir) ? 'mcp' : 'server');
}

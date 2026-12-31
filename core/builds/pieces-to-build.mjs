import fs from 'node:fs';
import path from 'node:path';
import { AdminPiece } from './admin-piece.mjs';
import { McpPiece } from './mcp-piece.mjs';
import { PackagePiece } from './package-piece.mjs';
import { ServerPiece } from './server-piece.mjs';
import { SitePiece } from './site-piece.mjs';
import {
    hasMcpPackage, isPackage, readPackage, siteFolderOf
} from './project-pieces.mjs';

function makeServerPiece(appDir, buildDir) {
    const serverDir = path.join(appDir, 'server');
    return isPackage(serverDir) && readPackage(serverDir).files
        ? new PackagePiece(appDir, buildDir, 'server')
        : new ServerPiece(appDir, buildDir, 'server');
}

export function piecesToBuild(appDir, buildDir) {
    const pieces = [
        new AdminPiece(appDir, buildDir, 'ui/admin'),
        new SitePiece(appDir, buildDir, siteFolderOf(appDir)),
        makeServerPiece(appDir, buildDir)
    ].filter(({ sourceDir }) => fs.existsSync(sourceDir));
    return hasMcpPackage(appDir)
        ? [...pieces, new McpPiece(appDir, buildDir, 'mcp')]
        : pieces;
}

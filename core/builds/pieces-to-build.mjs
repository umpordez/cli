import fs from 'node:fs';
import path from 'node:path';
import { BasePiece } from './base-piece.mjs';
import {
    hasMcpPackage, isPackage, readPackage, siteFolderOf
} from './project-pieces.mjs';

const KNEX_SH = `#!/bin/bash
node ./node_modules/knex/bin/cli.js \\
    --knexfile core/knexfile.js \\
    --migrations-directory ../migrations $@
`;

class AdminPiece extends BasePiece {
    name = 'Admin UI';
    compiledFolder = 'dist';
}

class SitePiece extends BasePiece {
    name = 'Site UI';
    compiledFolder = 'build';

    copyCompiled() {
        super.copyCompiled();
        this.copyFromSource(
            ['views', 'public', 'package.json', 'package-lock.json']
        );
    }
}

class ServerPiece extends BasePiece {
    name = 'Server';
    compiledFolder = 'build';

    compile() {
        super.compile();
        this.copyFromSource(
            ['package.json', 'package-lock.json', 'emails', 'content'],
            this.compiledDir
        );
        this.dropMigrationSources();
    }

    dropMigrationSources() {
        const migrationsDir = path.join(this.compiledDir, 'migrations');
        if (!fs.existsSync(migrationsDir)) {
            return;
        }
        for (const file of fs.readdirSync(migrationsDir)) {
            if (file.endsWith('.ts') || file.endsWith('.map')) {
                fs.unlinkSync(path.join(migrationsDir, file));
            }
        }
    }

    copyCompiled() {
        super.copyCompiled();
        fs.writeFileSync(
            path.join(this.outDir, 'knex.sh'), KNEX_SH, { mode: 0o755 }
        );
    }
}

class PackagePiece extends BasePiece {
    name = 'Server';

    compile() {
        this.run('npm run build');
    }

    copyCompiled() {
        this.copyFromSource([
            ...readPackage(this.sourceDir).files,
            'package.json', 'package-lock.json'
        ]);
    }
}

class McpPiece extends PackagePiece {
    name = 'MCP';
}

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

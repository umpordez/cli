import fs from 'node:fs';
import path from 'node:path';
import { BasePiece } from './base-piece.mjs';

const KNEX_SH = `#!/bin/bash
node ./node_modules/knex/bin/cli.js \\
    --knexfile core/knexfile.js \\
    --migrations-directory ../migrations $@
`;

export class ServerPiece extends BasePiece {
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

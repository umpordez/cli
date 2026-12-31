import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const STAYS_IN_BUILD = ['node_modules', '.env', '.deployed-lock-sha'];

export class BasePiece {
    constructor(appDir, buildDir, folder) {
        this.folder = folder;
        this.sourceDir = path.join(appDir, folder);
        this.outDir = path.join(buildDir, folder);
    }

    get name() {
        throw new Error('a piece says its name');
    }

    get compiledFolder() {
        throw new Error('a piece says the folder it compiles to');
    }

    get compiledDir() {
        return path.join(this.sourceDir, this.compiledFolder);
    }

    build() {
        this.compile();
        this.emptyOut();
        this.copyCompiled();
    }

    compile() {
        fs.rmSync(this.compiledDir, { recursive: true, force: true });
        this.run('npm run build');
    }

    emptyOut() {
        fs.mkdirSync(this.outDir, { recursive: true });
        for (const name of fs.readdirSync(this.outDir)) {
            if (!STAYS_IN_BUILD.includes(name)) {
                fs.rmSync(path.join(this.outDir, name), { recursive: true });
            }
        }
    }

    copyCompiled() {
        this.run(`rsync -av ${this.compiledFolder}/ "${this.outDir}/"`);
    }

    copyFromSource(names, toDir = this.outDir) {
        for (const name of names) {
            const source = path.join(this.sourceDir, name);
            if (fs.existsSync(source)) {
                fs.cpSync(source, path.join(toDir, name), {
                    recursive: true
                });
            }
        }
    }

    run(command) {
        execSync(command, { cwd: this.sourceDir, stdio: 'inherit' });
    }
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { stop } from '../terminal.mjs';

const SERVER_INSTALL_FLAGS = '--omit=dev --os=linux --libc=glibc '
    + '--no-audit --no-fund';

export class Dependencies {
    constructor(dir) {
        this.dir = dir;
        this.modulesDir = path.join(dir, 'node_modules');
        this.installedFrom = path.join(this.modulesDir, '.installed-from');
    }

    get hasLockfile() {
        return fs.existsSync(path.join(this.dir, 'package-lock.json'));
    }

    get wanted() {
        const file = this.hasLockfile ? 'package-lock.json' : 'package.json';
        return crypto.createHash('sha256')
            .update(fs.readFileSync(path.join(this.dir, file)))
            .digest('hex');
    }

    get isInstalled() {
        return fs.existsSync(this.installedFrom)
            && fs.readFileSync(this.installedFrom, 'utf8') === this.wanted;
    }

    install() {
        fs.rmSync(this.modulesDir, { recursive: true, force: true });
        const command = this.hasLockfile
            ? 'npm ci'
            : 'npm install --no-package-lock';
        execSync(`${command} ${SERVER_INSTALL_FLAGS}`, {
            cwd: this.dir, stdio: 'inherit'
        });
        this.refuseUnknownProcessor();
        fs.mkdirSync(this.modulesDir, { recursive: true });
        fs.writeFileSync(this.installedFrom, this.wanted);
    }

    refuseUnknownProcessor() {
        const names = this.findPackagesOfOneProcessor();
        if (!names.length || process.env.npm_config_cpu) {
            return;
        }
        stop(
            `  ${names.join(', ')}: made for one processor, and this machine `
                + 'may not have the one of the server. Nothing was committed.',
            'Say which the server has, x64 or arm64, and run it again: '
                + 'npm_config_cpu=x64 umpordez build'
        );
    }

    findPackagesOfOneProcessor() {
        const file = path.join(this.modulesDir, '.package-lock.json');
        if (!fs.existsSync(file)) {
            return [];
        }
        const { packages = {} } = JSON.parse(fs.readFileSync(file, 'utf8'));
        return Object.keys(packages)
            .filter(name => packages[name].cpu)
            .map(name => name.split('node_modules/').at(-1));
    }
}

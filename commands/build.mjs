import chalk from 'chalk';
import fs from 'node:fs';
import path from 'node:path';
import { BuildsRepo } from '../core/builds/builds-repo.mjs';
import { Dependencies } from '../core/builds/dependencies.mjs';
import { piecesToBuild } from '../core/builds/pieces-to-build.mjs';
import {
    folderOf, isPackage, serverPieces
} from '../core/builds/project-pieces.mjs';
import { rememberRepo } from '../core/builds/saved-builds.mjs';
import { cyan, dim, green, red, stop } from '../core/terminal.mjs';
import { countUncommitted, hasCommits, tryGit } from '../core/git.mjs';
import { readManifest } from '../core/manifest.mjs';

const DEPLOY_SCRIPTS = ['scripts/deploy/deploy.sh', 'scripts/deploy.sh'];

function unpushedWork(appDir) {
    if (!hasCommits(appDir)) {
        return '';
    }
    const dirty = countUncommitted(appDir);
    const ahead = tryGit(['rev-list', '--count', '@{u}..HEAD'], appDir);
    return [
        ahead === null ? 'a branch that is on no remote' : '',
        Number(ahead) ? `${ahead} commit(s) not pushed` : '',
        dirty ? `${dirty} uncommitted path(s)` : ''
    ].filter(Boolean).join(' and ');
}

class ProjectBuild {
    constructor(appDir, buildsDir, { only, isRelease }) {
        this.appDir = path.resolve(appDir);
        this.repo = new BuildsRepo(buildsDir);
        this.only = only;
        this.isRelease = isRelease;
    }

    async run() {
        this.pieces = this.choosePieces();
        this.sayStart();
        this.repo.init();
        this.repo.pull();
        this.number = this.repo.number + 1;

        for (const [i, piece] of this.pieces.entries()) {
            console.log(green(`[${i + 1}/${this.pieces.length}]`)
                + ` Building ${piece.name}...`);
            piece.build();
        }
        this.installDependencies();

        this.writeSourceCommit();
        console.log(dim('  Committing build...'));
        this.repo.commitBuild(this.number);
        this.repo.push();
        await rememberRepo(this.appDir, this.repo.dir);
        this.sayDone();
        this.sayNext();
        console.log('');
    }

    choosePieces() {
        if (!fs.existsSync(this.appDir)) {
            stop(`App directory not found: ${this.appDir}`);
        }
        const pieces = piecesToBuild(this.appDir, this.repo.dir);
        if (!pieces.length) {
            stop(
                `Nothing to build in ${this.appDir}.`,
                'A build takes ui/admin, ui/site, server and mcp, '
                    + 'and this project has none.',
                'To add one: umpordez add site (or server, admin, mcp). '
                    + 'The mobile app ships through the stores.'
            );
        }
        if (this.only === undefined) {
            return pieces;
        }
        this.refuseUnknownPiece();
        const wanted = folderOf(this.appDir, this.only);
        return pieces.filter(({ folder }) => folder === wanted);
    }

    refuseUnknownPiece() {
        const names = serverPieces(this.appDir);
        if (names.includes(this.only)) {
            return;
        }
        stop(
            `No piece called ${this.only} to build in ${this.appDir}.`,
            names.length
                ? `--only takes: ${names.join(', ')}`
                : 'It has no piece that runs on a server.'
        );
    }

    installDependencies() {
        const waiting = this.pieces
            .filter(({ outDir }) => isPackage(outDir))
            .map(({ name, folder, outDir }) => ({
                name, folder, dependencies: new Dependencies(outDir)
            }))
            .filter(({ dependencies }) => !dependencies.isInstalled);
        this.repo.refuseLostModules(waiting.map(({ folder }) => folder));
        for (const { name, folder, dependencies } of waiting) {
            console.log(dim(`  Installing ${name} dependencies...`));
            dependencies.install();
            this.repo.addModules(folder);
        }
    }

    writeSourceCommit() {
        const commit = tryGit(['rev-parse', 'HEAD'], this.appDir);
        if (!commit) {
            return;
        }
        fs.writeFileSync(
            path.join(this.repo.dir, 'source-commit'), `${commit}\n`
        );
        const dirty = countUncommitted(this.appDir);
        if (dirty) {
            console.log(red(`  ${dirty} uncommitted path(s) went into this `
                + 'build: source-commit does not describe all of it.'));
        }
    }

    sayStart() {
        console.log('');
        console.log(green.bold('=== umpordez build ==='));
        console.log('');
        console.log(`  ${chalk.bold('Source:')}  ${cyan(this.appDir)}`);
        console.log(`  ${chalk.bold('Output:')}  ${cyan(this.repo.dir)}`);
        console.log('');
    }

    sayDone() {
        console.log('');
        console.log(green.bold(`=== Build #${this.number} complete ===`));
        console.log('');
        for (const { name, outDir } of this.pieces) {
            console.log(`  ${chalk.bold(`${name}:`.padEnd(10))} `
                + cyan(outDir));
        }
        console.log('');
    }

    sayNext() {
        const script = DEPLOY_SCRIPTS
            .find(rel => fs.existsSync(path.join(this.appDir, rel)));
        if (!script) {
            this.sayNextWithoutScript();
            return;
        }
        const deploy = `./${script}${this.only ? ` --only ${this.only}` : ''}`;
        if (!this.isRelease) {
            console.log(dim(`  Next, on the server: ${deploy}`));
            return;
        }
        this.sayRelease(deploy);
    }

    sayNextWithoutScript() {
        console.log(dim('  Next, on the server: pull the builds and restart '
            + 'the services.'));
    }

    sayRelease(deploy) {
        const waiting = unpushedWork(this.appDir);
        if (waiting) {
            console.log(red(`  The project has ${waiting}: the server pulls `
                + 'it for scripts/ and misc/.'));
        }
        const { slug } = readManifest(this.appDir).details;
        console.log(`  ${chalk.bold('On the server:')}`);
        console.log(`    cd /apps/${slug}/app && git pull && ${deploy}`);
    }
}

export async function buildProject(
    appDir, buildsDir, { only, isRelease = false } = {}
) {
    await new ProjectBuild(appDir, buildsDir, { only, isRelease }).run();
}

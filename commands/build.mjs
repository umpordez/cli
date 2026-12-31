import chalk from 'chalk';
import fs from 'node:fs';
import path from 'node:path';
import { BuildsRepo } from '../core/builds/builds-repo.mjs';
import { piecesToBuild } from '../core/builds/pieces-to-build.mjs';
import {
    folderOf, serverPieces, siteFolderOf
} from '../core/builds/project-pieces.mjs';
import { rememberRepo } from '../core/builds/saved-builds.mjs';
import { cyan, dim, green, red } from '../core/colors.mjs';
import { countUncommitted, hasCommits, tryGit } from '../core/git.mjs';
import { readManifest } from '../core/manifest.mjs';

const DEPLOY_SCRIPTS = ['scripts/deploy/deploy.sh', 'scripts/deploy.sh'];

function refuse(message, ...hints) {
    console.log(red(message));
    for (const hint of hints) {
        console.log(dim(`  ${hint}`));
    }
    process.exit(1);
}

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
        this.changedFolders = this.findChangedDependencies();

        for (const [i, piece] of this.pieces.entries()) {
            console.log(green(`[${i + 1}/${this.pieces.length}]`)
                + ` Building ${piece.name}...`);
            piece.build();
        }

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
            refuse(`App directory not found: ${this.appDir}`);
        }
        const pieces = piecesToBuild(this.appDir, this.repo.dir);
        if (!pieces.length) {
            refuse(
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
        refuse(
            `No piece called ${this.only} to build in ${this.appDir}.`,
            names.length
                ? `--only takes: ${names.join(', ')}`
                : 'It has no piece that runs on a server.'
        );
    }

    findChangedDependencies() {
        const folders = ['server', siteFolderOf(this.appDir), 'mcp'];
        return this.pieces
            .filter(({ folder }) => folders.includes(folder))
            .filter(({ sourceDir, outDir }) => {
                const [source, built] = [sourceDir, outDir]
                    .map(dir => path.join(dir, 'package-lock.json'));
                return fs.existsSync(source) && fs.existsSync(built)
                    && !fs.readFileSync(source)
                        .equals(fs.readFileSync(built));
            })
            .map(({ folder }) => folder);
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
        if (this.changedFolders.length) {
            console.log(red('  Dependencies changed in: '
                + this.changedFolders.join(', ')));
        }
    }

    sayNext() {
        const script = DEPLOY_SCRIPTS
            .find(rel => fs.existsSync(path.join(this.appDir, rel)));
        if (!script) {
            this.sayNextWithoutScript();
            return;
        }
        const deploy = `./${script}${this.only ? ` --only ${this.only}` : ''}`;
        const installs = this.changedFolders.length
            ? ' (it installs them)'
            : '';
        if (!this.isRelease) {
            console.log(dim(`  Next, on the server: ${deploy}${installs}`));
            return;
        }
        this.sayRelease(deploy, installs);
    }

    sayNextWithoutScript() {
        console.log(dim(this.changedFolders.length
            ? '  Run umpordez build-deps on the server BEFORE the\n'
                + '  restart, or it starts with the old node_modules.'
            : '  Next: run umpordez build-deps on the target machine'));
    }

    sayRelease(deploy, installs) {
        const waiting = unpushedWork(this.appDir);
        if (waiting) {
            console.log(red(`  The project has ${waiting}: the server pulls `
                + 'it for scripts/ and misc/.'));
        }
        const { slug } = readManifest(this.appDir).details;
        console.log(`  ${chalk.bold('On the server:')}${dim(installs)}`);
        console.log(`    cd /apps/${slug}/app && git pull && ${deploy}`);
    }
}

export async function buildProject(
    appDir, buildsDir, { only, isRelease = false } = {}
) {
    await new ProjectBuild(appDir, buildsDir, { only, isRelease }).run();
}

import fs from 'node:fs';
import path from 'node:path';
import { dim, red, stop } from '../terminal.mjs';
import { git, hasCommits, isGitOk, showGit, tryGit } from '../git.mjs';

const IGNORED_FILES = ['.env', '.DS_Store'];
const FIRST_FILES = ['.gitignore', 'README.md', 'build-number'];

const README = name => `# ${name} builds

What runs in production: the compiled output of the project, one
commit and one tag per build. Nobody edits this by hand.

- \`umpordez build <app> <builds>\` on your machine writes a build
  here, commits it as \`build: #<n>\`, tags it \`<n>\` and pushes.
- \`node_modules\` is part of the build: the production dependencies,
  installed by \`umpordez build\` when the lockfile changed.
- \`./scripts/deploy/deploy.sh\` of the project, on the server, pulls it,
  restarts the services and checks them. It installs nothing.
- \`build-number\` is the last build. To go back, check out its tag.
- \`.env\` files live on the server only and are ignored here.
`;

export class BuildsRepo {
    constructor(dir) {
        this.dir = path.resolve(dir);
        this.numberFile = path.join(this.dir, 'build-number');
    }

    get isRepo() {
        return fs.existsSync(path.join(this.dir, '.git'));
    }

    get hasBuilds() {
        return this.isRepo && hasCommits(this.dir);
    }

    get origin() {
        return tryGit(['remote', 'get-url', 'origin'], this.dir);
    }

    get number() {
        return parseInt(fs.readFileSync(this.numberFile, 'utf8'), 10) || 0;
    }

    init(remote) {
        fs.mkdirSync(this.dir, { recursive: true });
        if (!this.isRepo) {
            showGit(['init', '-q', '-b', 'main'], this.dir);
            console.log(dim(`  git repository created in ${this.dir}`));
        }
        if (remote) {
            this.connect(remote);
        }
        if (!hasCommits(this.dir) && this.origin) {
            this.takeRemoteBuilds();
        }
        this.ignoreEnvFiles();
        this.writeFirstFiles();
        this.commitFirstFiles();
    }

    connect(remote) {
        const { origin } = this;
        if (!origin) {
            showGit(['remote', 'add', 'origin', remote], this.dir);
            return;
        }
        if (origin !== remote) {
            console.log(red(`  origin is ${origin}, not ${remote}.`));
            console.log(dim(
                '  To change it: git remote set-url origin <git url>'
            ));
        }
    }

    takeRemoteBuilds() {
        const heads = tryGit(['ls-remote', '--heads', 'origin'], this.dir);
        const [first] = (heads ?? '').split('\n').filter(Boolean);
        if (!first) {
            return;
        }
        const branch = first.split('refs/heads/')[1];
        showGit(['pull', '-q', 'origin', branch], this.dir);
        showGit(['branch', '-q', '-M', branch], this.dir);
        console.log(dim(
            `  Took the builds that were on the remote (${branch}).`
        ));
    }

    ignoreEnvFiles() {
        const file = path.join(this.dir, '.gitignore');
        const lines = fs.existsSync(file)
            ? fs.readFileSync(file, 'utf8').split('\n')
            : [];
        const missing = IGNORED_FILES
            .filter(name => !lines.some(line => line.trim() === name));
        if (!missing.length) {
            return;
        }
        const kept = lines.join('\n').trimEnd();
        fs.writeFileSync(
            file, `${kept ? `${kept}\n` : ''}${missing.join('\n')}\n`
        );
    }

    writeFirstFiles() {
        const readme = path.join(this.dir, 'README.md');
        if (!fs.existsSync(readme)) {
            fs.writeFileSync(
                readme, README(path.basename(path.dirname(this.dir)))
            );
        }
        if (!fs.existsSync(this.numberFile)) {
            fs.writeFileSync(this.numberFile, '0');
        }
    }

    commitFirstFiles() {
        if (!git(['status', '--porcelain', ...FIRST_FILES], this.dir)) {
            return;
        }
        const what = hasCommits(this.dir)
            ? 'what every builds repository has'
            : 'start';
        showGit(['add', ...FIRST_FILES], this.dir);
        showGit(
            ['commit', '-q', '-m', `builds: ${what}`, ...FIRST_FILES], this.dir
        );
    }

    pull() {
        const isTracking = this.hasBuilds && tryGit(
            ['rev-parse', '--abbrev-ref', '@{u}'], this.dir
        ) !== null;
        if (!isTracking) {
            return;
        }
        console.log(dim('  Pulling builds repo...'));
        git(['pull', '--ff-only'], this.dir);
    }

    commit(message) {
        showGit(['add', '-A', '.'], this.dir);
        if (isGitOk(['diff', '--cached', '--quiet'], this.dir)) {
            return false;
        }
        showGit(['commit', '-q', '-m', message], this.dir);
        return true;
    }

    commitBuild(number) {
        fs.writeFileSync(this.numberFile, String(number));
        this.commit(`build: #${number}`);
        if (tryGit(['rev-parse', `refs/tags/${number}`], this.dir) === null) {
            showGit(
                ['tag', '-a', String(number), '-m', `#${number}`], this.dir
            );
        }
    }

    addModules(folder) {
        showGit(['add', '-A', '-f', `${folder}/node_modules`], this.dir);
    }

    refuseLostModules(reinstalled) {
        showGit(['add', '-A', '.'], this.dir);
        const lost = git(
            ['diff', '--cached', '--name-only', '--diff-filter=D'], this.dir
        ).split('\n')
            .filter(file => file.includes('node_modules/'))
            .filter(file => !reinstalled.some(
                folder => file.startsWith(`${folder}/node_modules/`)
            ));
        if (!lost.length) {
            return;
        }
        showGit(['reset', '-q'], this.dir);
        stop(
            `  This build would delete ${lost.length} file(s) under `
                + 'node_modules. Nothing was committed.',
            `To put them back: git -C ${this.dir} checkout -- .`
        );
    }

    push() {
        if (!this.origin) {
            console.log(dim(
                '  No remote yet, so nothing was pushed. Add one:'
            ));
            console.log(dim(`  umpordez builds ${this.dir} <git url>`));
            return false;
        }
        const branch = tryGit(['symbolic-ref', '--short', 'HEAD'], this.dir)
            || 'main';
        isGitOk(['push', '--follow-tags', '-u', 'origin', branch], this.dir);
        if (this.isOnRemote(branch)) {
            return true;
        }
        console.log(red(`  ${branch} did not reach the remote.`));
        console.log(dim('  Fix the access and run: umpordez push builds'));
        return false;
    }

    isOnRemote(branch) {
        const [remote] = (tryGit(
            ['ls-remote', 'origin', `refs/heads/${branch}`], this.dir
        ) ?? '').split(/\s/);
        return remote === git(['rev-parse', 'HEAD'], this.dir);
    }
}

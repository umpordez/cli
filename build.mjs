import chalk from 'chalk';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { cyan, dim, green, red } from './colors.mjs';

function run(cmd, cwd) {
    execSync(cmd, { cwd, stdio: 'inherit' });
}

function runSilent(cmd, cwd) {
    execSync(cmd, { cwd, stdio: 'ignore' });
}

// `git add .` runs in the builds repo, on the server too, where the
// real .env lives: it must never be committed. Nor what a Mac leaves,
// nor the note scripts/deploy.sh keeps of the lockfile it installed.
const IGNORED = ['.env', '.DS_Store', '.deployed-lock-sha'];

function ignoreEnvFiles(buildDir) {
    const file = path.join(buildDir, '.gitignore');
    const lines = fs.existsSync(file)
        ? fs.readFileSync(file, 'utf-8').split('\n')
        : [];
    const missing = IGNORED
        .filter(name => !lines.some(line => line.trim() === name));
    if (missing.length === 0) {
        return;
    }
    const kept = lines.join('\n').trimEnd();
    fs.writeFileSync(
        file, `${kept ? `${kept}\n` : ''}${missing.join('\n')}\n`
    );
}

// The packages whose lockfile is not the one of the last build: their
// node_modules, kept from one build to the next, are now stale.
function changedDeps(appDir, buildDir) {
    return [['server', 'server'], ['ui/site', 'ui/site']]
        .filter(([from, to]) => {
            const source = path.join(appDir, from, 'package-lock.json');
            const built = path.join(buildDir, to, 'package-lock.json');
            return fs.existsSync(source) && fs.existsSync(built)
                && !fs.readFileSync(source).equals(fs.readFileSync(built));
        })
        .map(([from]) => from);
}

// Which commit of the project a build came from, in the builds.
function writeSource(appDir, buildDir) {
    const commit = tryGit('rev-parse HEAD', appDir);
    if (!commit) {
        return;
    }
    fs.writeFileSync(path.join(buildDir, 'source-commit'), `${commit}\n`);
    const dirty = (tryGit('status --porcelain', appDir) || '')
        .split('\n').filter(Boolean).length;
    if (dirty) {
        console.log(red(`  ${dirty} uncommitted path(s) went into this `
            + 'build: source-commit does not describe all of it.'));
    }
}

// ─── builds ──────────────────────────────────────────────────────────────────
// The builds repository: its own git repository next to the project,
// which the server pulls. Every command here goes through it.

function git(args, cwd) {
    return execSync(`git ${args}`, {
        cwd, stdio: ['ignore', 'pipe', 'ignore'],
        // A build can stage thousands of paths.
        maxBuffer: 64 * 1024 * 1024
    }).toString().trim();
}

function tryGit(args, cwd) {
    try {
        return git(args, cwd);
    } catch {
        // Not a repository, no such ref, no remote: the caller asks.
        return null;
    }
}

const isRepo = dir => fs.existsSync(path.join(dir, '.git'));
const hasCommits = dir => tryGit('rev-parse --verify HEAD', dir) !== null;
const originOf = dir => tryGit('remote get-url origin', dir);
const branchOf = dir => tryGit('symbolic-ref --short HEAD', dir) || 'main';

const BUILDS_README = name => `# ${name} builds

What runs in production: the compiled output of the project, one
commit and one tag per build. Nobody edits this by hand.

- \`umpordez build <app> <builds>\` on your machine writes a build
  here, commits it as \`build: #<n>\`, tags it \`<n>\` and pushes.
- \`./scripts/deploy.sh\` of the project, on the server, pulls it,
  installs the production dependencies when they changed, restarts
  the services and checks them. (\`umpordez build-deps <builds>\`
  only installs them, for a server with no clone of the project.)
- \`build-number\` is the last build. To go back, check out its tag.
- \`.env\` files live on the server only and are ignored here.
`;

// A pull only when there is something to pull from: a new repository
// has no upstream, and `git pull` fails on it.
function pullBuilds(buildDir) {
    if (!isRepo(buildDir) || !hasCommits(buildDir)) {
        return;
    }
    if (tryGit('rev-parse --abbrev-ref @{u}', buildDir) === null) {
        return;
    }
    console.log(dim('  Pulling builds repo...'));
    runSilent('git pull --ff-only', buildDir);
}

// One push with the branch and its tags. A push can be refused while
// the remote already has the commit, so the remote is what is asked.
function pushBuilds(buildDir) {
    if (!originOf(buildDir)) {
        console.log(dim('  No remote yet, so nothing was pushed. Add one:'));
        console.log(dim(`  umpordez builds ${buildDir} <git url>`));
        return false;
    }
    const branch = branchOf(buildDir);
    try {
        run(`git push --follow-tags -u origin "${branch}"`, buildDir);
    } catch {
        // Asked below.
    }
    const local = git('rev-parse HEAD', buildDir);
    const remote = (tryGit(
        `ls-remote origin "refs/heads/${branch}"`, buildDir
    ) || '').split(/\s/)[0];
    if (local !== remote) {
        console.log(red(`  ${branch} did not reach the remote.`));
        console.log(dim(`  Fix the access and run: git push -u origin ${branch}`));
        return false;
    }
    return true;
}

/**
 * Makes `buildDir` a builds repository: the folder, git, the remote,
 * and a first commit with what every builds repository has. Safe to
 * run again: what is there stays.
 */
export async function initBuilds(buildDir, remote, { quiet = false } = {}) {
    buildDir = path.resolve(buildDir);
    const say = quiet ? () => {} : text => console.log(text);

    fs.mkdirSync(buildDir, { recursive: true });
    if (!isRepo(buildDir)) {
        run('git init -q -b main', buildDir);
        say(dim(`  git repository created in ${buildDir}`));
    }

    const origin = originOf(buildDir);
    if (remote && !origin) {
        run(`git remote add origin "${remote}"`, buildDir);
    } else if (remote && origin !== remote) {
        say(red(`  origin is ${origin}, not ${remote}.`));
        say(dim('  To change it: git remote set-url origin <git url>'));
    }

    // Builds that are already on the remote come first: a first commit
    // made here would not go on top of them.
    if (!hasCommits(buildDir) && originOf(buildDir)) {
        const heads = tryGit('ls-remote --heads origin', buildDir);
        const [first] = (heads || '').split('\n').filter(Boolean);
        if (first) {
            const branch = first.split('refs/heads/')[1];
            run(`git pull -q origin "${branch}"`, buildDir);
            run(`git branch -q -M "${branch}"`, buildDir);
            say(dim(`  Took the builds that were on the remote (${branch}).`));
        }
    }

    ignoreEnvFiles(buildDir);
    const readme = path.join(buildDir, 'README.md');
    if (!fs.existsSync(readme)) {
        const name = path.basename(path.dirname(buildDir));
        fs.writeFileSync(readme, BUILDS_README(name));
    }
    const number = path.join(buildDir, 'build-number');
    if (!fs.existsSync(number)) {
        fs.writeFileSync(number, '0');
    }

    if (git('status --porcelain', buildDir)) {
        run('git add .', buildDir);
        run(`git commit -q -m "builds: ${hasCommits(buildDir)
            ? 'what every builds repository has'
            : 'start'}"`, buildDir);
    }
    return buildDir;
}

/** `umpordez builds <dir> [git url]` */
export async function startBuilds(buildDir, remote) {
    console.log('');
    console.log(green.bold('=== umpordez builds ==='));
    console.log('');
    buildDir = await initBuilds(buildDir, remote);
    const pushed = pushBuilds(buildDir);
    console.log('');
    console.log(`  ${chalk.bold('Builds:')}  ${cyan(buildDir)}`);
    console.log(`  ${chalk.bold('Remote:')}  `
        + (originOf(buildDir) ? cyan(originOf(buildDir)) : dim('none yet')));
    console.log('');
    console.log(dim(pushed
        ? '  Ready. Next: umpordez build <app> ' + buildDir
        : '  Ready here. It reaches the server once it is pushed.'));
    console.log('');
}

// ─── build ───────────────────────────────────────────────────────────────────
// Run locally. Compiles TypeScript + Vite, moves artifacts to builds repo.
// Does NOT install node_modules — that's build-deps on the target machine.

export async function buildProject(appDir, buildDir) {
    appDir = path.resolve(appDir);
    buildDir = path.resolve(buildDir);

    if (!fs.existsSync(appDir)) {
        console.log(red(`App directory not found: ${appDir}`));
        process.exit(1);
    }

    // What this project has to build. A mobile app goes to the stores,
    // not to the builds.
    const PARTS = [
        ['Admin UI', 'ui/admin'], ['Site UI', 'ui/site'], ['Server', 'server']
    ].filter(([, dir]) => fs.existsSync(path.join(appDir, dir)));
    if (PARTS.length === 0) {
        console.log(red(`Nothing to build in ${appDir}.`));
        console.log(dim('  A build takes ui/admin, ui/site and server, and '
            + 'this project has none.'));
        console.log(dim('  To add one: umpordez add site (or server, admin). '
            + 'The mobile app ships through the stores.'));
        process.exit(1);
    }

    console.log('');
    console.log(green.bold('=== umpordez build ==='));
    console.log('');
    console.log(`  ${chalk.bold('Source:')}  ${cyan(appDir)}`);
    console.log(`  ${chalk.bold('Output:')}  ${cyan(buildDir)}`);
    console.log('');

    // A first build starts the repository; then what the remote has.
    await initBuilds(buildDir);
    pullBuilds(buildDir);

    const depsChanged = changedDeps(appDir, buildDir);

    // Bump build number
    const buildNumberFile = path.join(buildDir, 'build-number');
    let number = 0;
    if (fs.existsSync(buildNumberFile)) {
        number = parseInt(
            fs.readFileSync(buildNumberFile, 'utf-8').trim(),
            10,
        ) || 0;
    }
    const nextNumber = number + 1;

    // ─── Admin UI ────────────────────────────────────────────────
    // Static files (HTML/CSS/JS) — no node_modules needed at runtime

    const adminDir = path.join(appDir, 'ui', 'admin');
    if (fs.existsSync(adminDir)) {
        console.log(green('[1/3]') + ' Building Admin UI...');

        const distDir = path.join(adminDir, 'dist');
        if (fs.existsSync(distDir)) {
            fs.rmSync(distDir, { recursive: true });
        }

        run('npm run build', adminDir);

        const buildAdminOut = path.join(buildDir, 'ui', 'admin');
        if (fs.existsSync(buildAdminOut)) {
            fs.rmSync(buildAdminOut, { recursive: true });
        }
        fs.mkdirSync(buildAdminOut, { recursive: true });

        run(`rsync -av dist/* "${buildAdminOut}"`, adminDir);
    }

    // ─── Site UI ─────────────────────────────────────────────────
    // Express + EJS — needs node_modules at runtime (installed by build-deps)

    const siteDir = path.join(appDir, 'ui', 'site');
    if (fs.existsSync(siteDir)) {
        console.log(green('[2/3]') + ' Building Site UI...');

        const siteBuildDir = path.join(siteDir, 'build');
        if (fs.existsSync(siteBuildDir)) {
            fs.rmSync(siteBuildDir, { recursive: true });
        }

        run('npm run build', siteDir);

        const buildSiteOut = path.join(buildDir, 'ui', 'site');

        // Preserve node_modules + .env from previous build-deps
        const tmpModules = `/tmp/_umpordez_site_modules_${nextNumber}`;
        const siteModules = path.join(buildSiteOut, 'node_modules');
        if (fs.existsSync(siteModules)) {
            fs.renameSync(siteModules, tmpModules);
        }

        const tmpEnv = `/tmp/_umpordez_site_env_${nextNumber}`;
        const siteEnv = path.join(buildSiteOut, '.env');
        if (fs.existsSync(siteEnv)) {
            fs.renameSync(siteEnv, tmpEnv);
        }

        if (fs.existsSync(buildSiteOut)) {
            fs.rmSync(buildSiteOut, { recursive: true });
        }
        fs.mkdirSync(buildSiteOut, { recursive: true });

        run(`rsync -av build/ "${buildSiteOut}/"`, siteDir);

        const viewsDir = path.join(siteDir, 'views');
        if (fs.existsSync(viewsDir)) {
            run(`rsync -av views "${buildSiteOut}/"`, siteDir);
        }

        const publicDir = path.join(siteDir, 'public');
        if (fs.existsSync(publicDir)) {
            run(`rsync -av public "${buildSiteOut}/"`, siteDir);
        }

        fs.copyFileSync(
            path.join(siteDir, 'package.json'),
            path.join(buildSiteOut, 'package.json'),
        );

        const lockFile = path.join(siteDir, 'package-lock.json');
        if (fs.existsSync(lockFile)) {
            fs.copyFileSync(
                lockFile,
                path.join(buildSiteOut, 'package-lock.json'),
            );
        }

        // Restore .env and node_modules from previous build-deps
        if (fs.existsSync(tmpEnv)) {
            fs.renameSync(tmpEnv, path.join(buildSiteOut, '.env'));
        }
        if (fs.existsSync(tmpModules)) {
            fs.renameSync(
                tmpModules,
                path.join(buildSiteOut, 'node_modules'),
            );
        }
    }

    // ─── Server ──────────────────────────────────────────────────
    // Node.js — needs node_modules at runtime (installed by build-deps)

    const serverDir = path.join(appDir, 'server');
    if (fs.existsSync(serverDir)) {
        console.log(green('[3/3]') + ' Building Server...');

        const serverBuildDir = path.join(serverDir, 'build');
        if (fs.existsSync(serverBuildDir)) {
            fs.rmSync(serverBuildDir, { recursive: true });
        }

        run('npm run build', serverDir);

        fs.copyFileSync(
            path.join(serverDir, 'package.json'),
            path.join(serverBuildDir, 'package.json'),
        );

        const serverLock = path.join(serverDir, 'package-lock.json');
        if (fs.existsSync(serverLock)) {
            fs.copyFileSync(
                serverLock,
                path.join(serverBuildDir, 'package-lock.json'),
            );
        }

        // Files the server reads at runtime; tsc only emits code.
        for (const dir of ['emails', 'content']) {
            const source = path.join(serverDir, dir);
            if (fs.existsSync(source)) {
                fs.cpSync(source, path.join(serverBuildDir, dir), {
                    recursive: true
                });
            }
        }

        // Remove .ts and .map from compiled migrations
        const migrationsDir = path.join(serverBuildDir, 'migrations');
        if (fs.existsSync(migrationsDir)) {
            for (const f of fs.readdirSync(migrationsDir)) {
                if (f.endsWith('.ts') || f.endsWith('.map')) {
                    fs.unlinkSync(path.join(migrationsDir, f));
                }
            }
        }

        const buildServerOut = path.join(buildDir, 'server');

        // Preserve node_modules and .env from previous build-deps
        const tmpServerModules = `/tmp/_umpordez_server_modules_${nextNumber}`;
        const serverModules = path.join(buildServerOut, 'node_modules');
        if (fs.existsSync(serverModules)) {
            fs.renameSync(serverModules, tmpServerModules);
        }

        const tmpServerEnv = `/tmp/_umpordez_server_env_${nextNumber}`;
        const serverEnv = path.join(buildServerOut, '.env');
        if (fs.existsSync(serverEnv)) {
            fs.renameSync(serverEnv, tmpServerEnv);
        }

        if (fs.existsSync(buildServerOut)) {
            fs.rmSync(buildServerOut, { recursive: true });
        }
        fs.mkdirSync(buildServerOut, { recursive: true });

        run(`rsync -av build/* "${buildServerOut}"`, serverDir);

        // Write knex.sh for the build repo (local knex + .js knexfile)
        const knexSh = '#!/bin/bash\n'
            + 'node ./node_modules/knex/bin/cli.js \\\n'
            + '    --knexfile core/knexfile.js \\\n'
            + '    --migrations-directory ../migrations $@\n';
        fs.writeFileSync(
            path.join(buildServerOut, 'knex.sh'),
            knexSh,
            { mode: 0o755 }
        );

        // Restore node_modules and .env
        if (fs.existsSync(tmpServerEnv)) {
            fs.renameSync(tmpServerEnv, path.join(buildServerOut, '.env'));
        }
        if (fs.existsSync(tmpServerModules)) {
            fs.renameSync(
                tmpServerModules,
                path.join(buildServerOut, 'node_modules')
            );
        }
    }

    // ─── Version & Git ───────────────────────────────────────────

    fs.writeFileSync(buildNumberFile, String(nextNumber), 'utf-8');
    writeSource(appDir, buildDir);

    if (fs.existsSync(path.join(buildDir, '.git'))) {
        console.log(dim('  Committing build...'));

        run('git add -A .', buildDir);
        // The dependencies the server installed are in the builds: a
        // build that takes them away leaves production without them.
        const gone = git(
            'diff --cached --name-only --diff-filter=D', buildDir
        ).split('\n').filter(file => file.includes('node_modules/'));
        if (gone.length) {
            run('git reset -q', buildDir);
            console.log(red(`  This build would delete ${gone.length} `
                + 'file(s) under node_modules. Nothing was committed.'));
            console.log(dim(`  To put them back: git -C ${buildDir} `
                + 'checkout -- .'));
            process.exit(1);
        }

        try {
            run(
                `git commit -m "build: #${nextNumber}"`,
                buildDir,
            );
        } catch {
            // nothing to commit
        }

        if (tryGit(`rev-parse "refs/tags/${nextNumber}"`, buildDir) === null) {
            run(
                `git tag -a "${nextNumber}" -m "#${nextNumber}"`,
                buildDir,
            );
        }

        pushBuilds(buildDir);
    }

    console.log('');
    console.log(green.bold(`=== Build #${nextNumber} complete ===`));
    console.log('');
    for (const [name, dir] of PARTS) {
        console.log(`  ${chalk.bold(`${name}:`.padEnd(10))} `
            + cyan(path.join(buildDir, dir)));
    }
    console.log('');
    // A project with the deploy kit installs them in its deploy.sh.
    const kit = fs.existsSync(path.join(appDir, 'scripts', 'deploy.sh'));
    if (depsChanged.length) {
        console.log(red(`  Dependencies changed in: ${depsChanged.join(', ')}`));
    }
    if (kit) {
        console.log(dim('  Next, on the server: ./scripts/deploy.sh'
            + (depsChanged.length ? ' (it installs them)' : '')));
    } else if (depsChanged.length) {
        console.log(dim('  Run umpordez build-deps on the server BEFORE the'));
        console.log(dim('  restart, or it starts with the old node_modules.'));
    } else {
        console.log(dim('  Next: run umpordez build-deps on the target machine'));
    }
    console.log('');
}

// ─── build-deps ──────────────────────────────────────────────────────────────
// Run on prod/staging. Installs production node_modules in the builds repo
// so native bindings match the target OS. After this, the repo is ready to run.

export async function buildDeps(buildDir) {
    buildDir = path.resolve(buildDir);

    if (!fs.existsSync(buildDir)) {
        console.log(red(`Build directory not found: ${buildDir}`));
        console.log(dim('Run umpordez build first.'));
        process.exit(1);
    }

    console.log('');
    console.log(green.bold('=== umpordez build-deps ==='));
    console.log('');
    console.log(`  ${chalk.bold('Output:')}  ${cyan(buildDir)}`);
    console.log('');

    pullBuilds(buildDir);
    ignoreEnvFiles(buildDir);

    let step = 1;
    const parts = [];

    const buildServerOut = path.join(buildDir, 'server');
    const buildSiteOut = path.join(buildDir, 'ui', 'site');

    if (fs.existsSync(buildServerOut)) {
        parts.push('server');
    }
    if (fs.existsSync(buildSiteOut)) {
        parts.push('site');
    }

    if (parts.length === 0) {
        console.log(red('No build output found.'));
        console.log(dim('Run umpordez build first.'));
        process.exit(1);
    }

    const total = parts.length;

    // ─── Server deps ─────────────────────────────────────────────

    if (parts.includes('server')) {
        console.log(
            green(`[${step}/${total}]`)
            + ' Installing server dependencies...',
        );

        const serverModules = path.join(buildServerOut, 'node_modules');
        if (fs.existsSync(serverModules)) {
            fs.rmSync(serverModules, { recursive: true });
        }

        try {
            run('npm ci --omit=dev', buildServerOut);
        } catch {
            run('npm install --omit=dev', buildServerOut);
        }

        step++;
    }

    // ─── Site UI deps ────────────────────────────────────────────

    if (parts.includes('site')) {
        console.log(
            green(`[${step}/${total}]`)
            + ' Installing site dependencies...',
        );

        const siteModules = path.join(buildSiteOut, 'node_modules');
        if (fs.existsSync(siteModules)) {
            fs.rmSync(siteModules, { recursive: true });
        }

        try {
            run('npm ci --omit=dev', buildSiteOut);
        } catch {
            run('npm install --omit=dev', buildSiteOut);
        }

        step++;
    }

    // ─── Git commit ──────────────────────────────────────────────

    if (fs.existsSync(path.join(buildDir, '.git'))) {
        console.log(dim('  Committing dependencies...'));

        try {
            run('git add .', buildDir);
            run(
                'git commit -m "deps: update node_modules"',
                buildDir,
            );
            run('git push', buildDir);
        } catch {
            console.log(dim('  No dependency changes to commit.'));
        }
    }

    console.log('');
    console.log(green.bold('=== Dependencies ready ==='));
    console.log('');
    console.log(dim('  Restart the services. A project with scripts/deploy.sh'));
    console.log(dim('  does this and the restart in one step.'));
    console.log('');
}

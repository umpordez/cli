import chalk from 'chalk';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, execSync, spawnSync } from 'node:child_process';
import { cyan, dim, green, red } from '../core/colors.mjs';
import { ADOPTED } from './adopt.mjs';
import { VALIDATORS } from '../core/details.mjs';
import { hasDeploy } from '../core/layers.mjs';
import {
    detailsFromManifest, readManifest, saveDetails
} from '../core/manifest.mjs';

function run(cmd, cwd) {
    execSync(cmd, { cwd, stdio: 'inherit' });
}

const installOf = dir =>
    fs.existsSync(path.join(dir, 'package-lock.json'))
        ? 'npm ci --omit=dev'
        : 'npm install --omit=dev';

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

function hasMcpPackage(appDir) {
    return isPackage(path.join(appDir, 'mcp'))
        && !fs.existsSync(path.join(appDir, 'server', 'apps', 'mcp'));
}

const has = (appDir, dir) => fs.existsSync(path.join(appDir, dir));

const SITE_FOLDERS = ['ui/site', 'site'];

function runsOnServer(dir) {
    if (!isPackage(dir)) {
        return false;
    }
    const { scripts = {} } = manifestOf(dir);
    return Boolean(scripts.build && scripts.start);
}

function siteFolderOf(appDir) {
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
    const built = piecesOnDisk(appDir);
    const said = piecesOfManifest(appDir);
    return Object.keys(built).filter(piece => built[piece] && said[piece]);
}

function folderOf(appDir, piece) {
    const folders = {
        admin: 'ui/admin', site: siteFolderOf(appDir), api: 'server'
    };
    return folders[piece] ?? (hasMcpPackage(appDir) ? 'mcp' : 'server');
}

function refusePiece(appDir, only) {
    const pieces = serverPieces(appDir);
    if (pieces.includes(only)) {
        return;
    }
    console.log(red(`No piece called ${only} to build in ${appDir}.`));
    console.log(dim(pieces.length
        ? `  --only takes: ${pieces.join(', ')}`
        : '  It has no piece that runs on a server.'));
    process.exit(1);
}

function unpushed(appDir) {
    if (tryGit(['rev-parse', '--verify', 'HEAD'], appDir) === null) {
        return '';
    }
    const dirty = tryGit(['status', '--porcelain'], appDir)
        .split('\n').filter(Boolean).length;
    const ahead = tryGit(['rev-list', '--count', '@{u}..HEAD'], appDir);
    return [
        ahead === null ? 'a branch that is on no remote' : '',
        Number(ahead) ? `${ahead} commit(s) not pushed` : '',
        dirty ? `${dirty} uncommitted path(s)` : ''
    ].filter(Boolean).join(' and ');
}

const DEPLOY_SCRIPTS = ['scripts/deploy/deploy.sh', 'scripts/deploy.sh'];

function sayNext(appDir, { only, isRelease, depsChanged }) {
    const script = DEPLOY_SCRIPTS
        .find(rel => fs.existsSync(path.join(appDir, rel)));
    const deploy = `./${script}${only ? ` --only ${only}` : ''}`;
    const installs = depsChanged.length ? ' (it installs them)' : '';
    if (!script) {
        console.log(dim(depsChanged.length
            ? '  Run umpordez build-deps on the server BEFORE the\n'
                + '  restart, or it starts with the old node_modules.'
            : '  Next: run umpordez build-deps on the target machine'));
        return;
    }
    if (!isRelease) {
        console.log(dim(`  Next, on the server: ${deploy}${installs}`));
        return;
    }
    const waiting = unpushed(appDir);
    if (waiting) {
        console.log(red(`  The project has ${waiting}: the server pulls it `
            + 'for scripts/ and misc/.'));
    }
    const { slug } = readManifest(appDir).details;
    console.log(`  ${chalk.bold('On the server:')}${dim(installs)}`);
    console.log(`    cd /apps/${slug}/app && git pull && ${deploy}`);
}

function changedDeps(appDir, buildDir) {
    return ['server', siteFolderOf(appDir), 'mcp'].filter(dir => {
        const source = path.join(appDir, dir, 'package-lock.json');
        const built = path.join(buildDir, dir, 'package-lock.json');
        return fs.existsSync(source) && fs.existsSync(built)
            && !fs.readFileSync(source).equals(fs.readFileSync(built));
    });
}

function writeSource(appDir, buildDir) {
    const commit = tryGit(['rev-parse', 'HEAD'], appDir);
    if (!commit) {
        return;
    }
    fs.writeFileSync(path.join(buildDir, 'source-commit'), `${commit}\n`);
    const dirty = (tryGit(['status', '--porcelain'], appDir) || '')
        .split('\n').filter(Boolean).length;
    if (dirty) {
        console.log(red(`  ${dirty} uncommitted path(s) went into this `
            + 'build: source-commit does not describe all of it.'));
    }
}

const QUIET = {
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 64 * 1024 * 1024
};

function git(args, cwd) {
    return execFileSync('git', args, { cwd, ...QUIET }).toString().trim();
}

function tryGit(args, cwd) {
    const { status, stdout } = spawnSync('git', args, { cwd, ...QUIET });
    return status === 0 ? stdout.toString().trim() : null;
}

function gitShown(args, cwd) {
    execFileSync('git', args, { cwd, stdio: 'inherit' });
}

function isGitOk(args, cwd) {
    return spawnSync('git', args, { cwd, stdio: 'inherit' }).status === 0;
}

const hasStaged = dir => !isGitOk(['diff', '--cached', '--quiet'], dir);

const isRepo = dir => fs.existsSync(path.join(dir, '.git'));
const hasCommits = dir =>
    tryGit(['rev-parse', '--verify', 'HEAD'], dir) !== null;
const originOf = dir => tryGit(['remote', 'get-url', 'origin'], dir);
const branchOf = dir =>
    tryGit(['symbolic-ref', '--short', 'HEAD'], dir) || 'main';

const BUILDS_README = name => `# ${name} builds

What runs in production: the compiled output of the project, one
commit and one tag per build. Nobody edits this by hand.

- \`umpordez build <app> <builds>\` on your machine writes a build
  here, commits it as \`build: #<n>\`, tags it \`<n>\` and pushes.
- \`./scripts/deploy/deploy.sh\` of the project, on the server, pulls it,
  installs the production dependencies when they changed, restarts
  the services and checks them. (\`umpordez build-deps <builds>\`
  only installs them, for a server with no clone of the project.)
- \`build-number\` is the last build. To go back, check out its tag.
- \`.env\` files live on the server only and are ignored here.
`;

function pullBuilds(buildDir) {
    if (!isRepo(buildDir) || !hasCommits(buildDir)) {
        return;
    }
    if (tryGit(['rev-parse', '--abbrev-ref', '@{u}'], buildDir) === null) {
        return;
    }
    console.log(dim('  Pulling builds repo...'));
    git(['pull', '--ff-only'], buildDir);
}

function pushBuilds(buildDir) {
    if (!originOf(buildDir)) {
        console.log(dim('  No remote yet, so nothing was pushed. Add one:'));
        console.log(dim(`  umpordez builds ${buildDir} <git url>`));
        return false;
    }
    const branch = branchOf(buildDir);
    isGitOk(['push', '--follow-tags', '-u', 'origin', branch], buildDir);
    const local = git(['rev-parse', 'HEAD'], buildDir);
    const remote = (tryGit(
        ['ls-remote', 'origin', `refs/heads/${branch}`], buildDir
    ) || '').split(/\s/)[0];
    if (local !== remote) {
        console.log(red(`  ${branch} did not reach the remote.`));
        console.log(dim('  Fix the access and run: umpordez push builds'));
        return false;
    }
    return true;
}

export function sendBuilds(buildDir) {
    buildDir = path.resolve(buildDir);
    if (!isRepo(buildDir) || !hasCommits(buildDir)) {
        console.log(red(`No build in ${buildDir} yet.`));
        console.log(dim('  umpordez build makes one, and pushes it.'));
        return 1;
    }
    const number = fs.readFileSync(
        path.join(buildDir, 'build-number'), 'utf-8'
    ).trim();
    console.log(dim(`  Pushing build #${number} of ${buildDir}...`));
    if (!pushBuilds(buildDir)) {
        return 1;
    }
    console.log(green(`  Build #${number} is on ${originOf(buildDir)}.`));
    return 0;
}

export async function initBuilds(buildDir, remote, { quiet = false } = {}) {
    buildDir = path.resolve(buildDir);
    const say = quiet ? () => {} : text => console.log(text);

    fs.mkdirSync(buildDir, { recursive: true });
    if (!isRepo(buildDir)) {
        gitShown(['init', '-q', '-b', 'main'], buildDir);
        say(dim(`  git repository created in ${buildDir}`));
    }

    const origin = originOf(buildDir);
    if (remote && !origin) {
        gitShown(['remote', 'add', 'origin', remote], buildDir);
    } else if (remote && origin !== remote) {
        say(red(`  origin is ${origin}, not ${remote}.`));
        say(dim('  To change it: git remote set-url origin <git url>'));
    }

    if (!hasCommits(buildDir) && originOf(buildDir)) {
        const heads = tryGit(['ls-remote', '--heads', 'origin'], buildDir);
        const [first] = (heads || '').split('\n').filter(Boolean);
        if (first) {
            const branch = first.split('refs/heads/')[1];
            gitShown(['pull', '-q', 'origin', branch], buildDir);
            gitShown(['branch', '-q', '-M', branch], buildDir);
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

    if (git(['status', '--porcelain'], buildDir)) {
        gitShown(['add', '.'], buildDir);
        gitShown(['commit', '-q', '-m', `builds: ${hasCommits(buildDir)
            ? 'what every builds repository has'
            : 'start'}`], buildDir);
    }
    return buildDir;
}

const HAS_PASSWORD = /^https?:\/\/[^/]*@/;
export const isGitUrl = text =>
    /^(\w+:\/\/|[\w.-]+@[^/]+:)/.test(text ?? '');

async function rememberBuilds(projectDir, buildDir, { folder = false } = {}) {
    const manifest = projectDir && readManifest(projectDir);
    if (!manifest?.details) {
        return;
    }
    const saved = detailsFromManifest(manifest);
    const found = {};
    const origin = tryGit(['config', '--get', 'remote.origin.url'], buildDir);
    if (isGitUrl(origin) && !saved.buildsRepo) {
        if (HAS_PASSWORD.test(origin)) {
            console.log(dim('  The remote has a password or token in it, so '
                + 'its address was not saved in the project.'));
        } else {
            found.buildsRepo = origin;
        }
    } else if (isGitUrl(origin) && origin !== saved.buildsRepo) {
        console.log(red(`  The project says ${saved.buildsRepo}, `
            + `and ${buildDir} has ${origin}.`));
        console.log(dim('  To change it: umpordez set builds-repo <git url>'));
    }
    const relative = path.relative(
        fs.realpathSync(projectDir), fs.realpathSync(buildDir)
    );
    if (folder && relative !== saved.buildsDir
        && VALIDATORS.buildsDir(relative) === true) {
        found.buildsDir = relative;
    }
    if (Object.keys(found).length) {
        await saveDetails(projectDir, found);
        console.log(dim(`  Saved in .umpordez/manifest.json, to commit: ${
            Object.values(found).join(', ')}`));
    }
}

export function savedBuilds(projectDir) {
    const manifest = projectDir && readManifest(projectDir);
    if (!manifest?.details) {
        return {};
    }
    const { buildsDir, buildsRepo } = detailsFromManifest(manifest);
    return { dir: path.resolve(projectDir, buildsDir), repo: buildsRepo };
}

export async function startBuilds(buildDir, remote, projectDir) {
    console.log('');
    console.log(green.bold('=== umpordez builds ==='));
    console.log('');
    buildDir = await initBuilds(buildDir, remote);
    const pushed = pushBuilds(buildDir);
    await rememberBuilds(projectDir, buildDir, { folder: true });
    console.log('');
    console.log(`  ${chalk.bold('Builds:')}  ${cyan(buildDir)}`);
    console.log(`  ${chalk.bold('Remote:')}  `
        + (originOf(buildDir) ? cyan(originOf(buildDir)) : dim('none yet')));
    console.log('');
    console.log(dim(pushed
        ? '  Ready. Next: umpordez build'
            + (projectDir ? '' : ` <app> ${buildDir}`)
        : '  Ready here. It reaches the server once it is pushed.'));
    console.log('');
}

const manifestOf = dir => JSON.parse(
    fs.readFileSync(path.join(dir, 'package.json'), 'utf-8')
);

const isPackage = dir => fs.existsSync(path.join(dir, 'package.json'));

function buildPackage(sourceDir, outDir) {
    run('npm run build', sourceDir);

    const stays = ['node_modules', '.env', '.deployed-lock-sha'];
    fs.mkdirSync(outDir, { recursive: true });
    for (const name of fs.readdirSync(outDir)) {
        if (!stays.includes(name)) {
            fs.rmSync(path.join(outDir, name), { recursive: true });
        }
    }

    for (const name of [
        ...manifestOf(sourceDir).files, 'package.json', 'package-lock.json'
    ]) {
        const source = path.join(sourceDir, name);
        if (fs.existsSync(source)) {
            fs.cpSync(source, path.join(outDir, name), { recursive: true });
        }
    }
}

export async function buildProject(
    appDir, buildDir, { only, isRelease = false } = {}
) {
    appDir = path.resolve(appDir);
    buildDir = path.resolve(buildDir);

    if (!fs.existsSync(appDir)) {
        console.log(red(`App directory not found: ${appDir}`));
        process.exit(1);
    }

    const siteFolder = siteFolderOf(appDir);
    const PARTS = [
        ['Admin UI', 'ui/admin'], ['Site UI', siteFolder],
        ['Server', 'server'], ['MCP', 'mcp']
    ].filter(([, dir]) => dir === 'mcp'
        ? hasMcpPackage(appDir)
        : fs.existsSync(path.join(appDir, dir)));
    if (PARTS.length === 0) {
        console.log(red(`Nothing to build in ${appDir}.`));
        console.log(dim('  A build takes ui/admin, ui/site, server and mcp, '
            + 'and this project has none.'));
        console.log(dim('  To add one: umpordez add site (or server, admin, '
            + 'mcp). '
            + 'The mobile app ships through the stores.'));
        process.exit(1);
    }
    if (only !== undefined) {
        refusePiece(appDir, only);
    }
    const built = PARTS.filter(([, dir]) =>
        only === undefined || dir === folderOf(appDir, only));
    const builds = dir => built.some(([, part]) => part === dir);

    console.log('');
    console.log(green.bold('=== umpordez build ==='));
    console.log('');
    console.log(`  ${chalk.bold('Source:')}  ${cyan(appDir)}`);
    console.log(`  ${chalk.bold('Output:')}  ${cyan(buildDir)}`);
    console.log('');

    await initBuilds(buildDir);
    pullBuilds(buildDir);

    const depsChanged = changedDeps(appDir, buildDir).filter(builds);

    const buildNumberFile = path.join(buildDir, 'build-number');
    let number = 0;
    if (fs.existsSync(buildNumberFile)) {
        number = parseInt(
            fs.readFileSync(buildNumberFile, 'utf-8').trim(),
            10,
        ) || 0;
    }
    const nextNumber = number + 1;

    const adminDir = path.join(appDir, 'ui', 'admin');
    if (builds('ui/admin')) {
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

    const siteDir = path.join(appDir, siteFolder);
    if (builds(siteFolder)) {
        console.log(green('[2/3]') + ' Building Site UI...');

        const siteBuildDir = path.join(siteDir, 'build');
        if (fs.existsSync(siteBuildDir)) {
            fs.rmSync(siteBuildDir, { recursive: true });
        }

        run('npm run build', siteDir);

        const buildSiteOut = path.join(buildDir, siteFolder);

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

    const serverDir = path.join(appDir, 'server');
    const isServerPackage = isPackage(serverDir)
        && !!manifestOf(serverDir).files;
    if (builds('server') && isServerPackage) {
        console.log(green('[3/3]') + ' Building Server...');
        buildPackage(serverDir, path.join(buildDir, 'server'));
    } else if (builds('server')) {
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

        for (const dir of ['emails', 'content']) {
            const source = path.join(serverDir, dir);
            if (fs.existsSync(source)) {
                fs.cpSync(source, path.join(serverBuildDir, dir), {
                    recursive: true
                });
            }
        }

        const migrationsDir = path.join(serverBuildDir, 'migrations');
        if (fs.existsSync(migrationsDir)) {
            for (const f of fs.readdirSync(migrationsDir)) {
                if (f.endsWith('.ts') || f.endsWith('.map')) {
                    fs.unlinkSync(path.join(migrationsDir, f));
                }
            }
        }

        const buildServerOut = path.join(buildDir, 'server');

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

        const knexSh = '#!/bin/bash\n'
            + 'node ./node_modules/knex/bin/cli.js \\\n'
            + '    --knexfile core/knexfile.js \\\n'
            + '    --migrations-directory ../migrations $@\n';
        fs.writeFileSync(
            path.join(buildServerOut, 'knex.sh'),
            knexSh,
            { mode: 0o755 }
        );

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

    const mcpDir = path.join(appDir, 'mcp');
    if (builds('mcp')) {
        console.log(green('[mcp]') + ' Building MCP server...');
        buildPackage(mcpDir, path.join(buildDir, 'mcp'));
    }

    fs.writeFileSync(buildNumberFile, String(nextNumber), 'utf-8');
    writeSource(appDir, buildDir);

    if (fs.existsSync(path.join(buildDir, '.git'))) {
        console.log(dim('  Committing build...'));

        gitShown(['add', '-A', '.'], buildDir);
        const gone = git(
            ['diff', '--cached', '--name-only', '--diff-filter=D'], buildDir
        ).split('\n').filter(file => file.includes('node_modules/'));
        if (gone.length) {
            gitShown(['reset', '-q'], buildDir);
            console.log(red(`  This build would delete ${gone.length} `
                + 'file(s) under node_modules. Nothing was committed.'));
            console.log(dim(`  To put them back: git -C ${buildDir} `
                + 'checkout -- .'));
            process.exit(1);
        }

        if (hasStaged(buildDir)) {
            gitShown(['commit', '-m', `build: #${nextNumber}`], buildDir);
        }

        const tag = String(nextNumber);
        if (tryGit(['rev-parse', `refs/tags/${tag}`], buildDir) === null) {
            gitShown(['tag', '-a', tag, '-m', `#${tag}`], buildDir);
        }

        pushBuilds(buildDir);
    }
    await rememberBuilds(appDir, buildDir);

    console.log('');
    console.log(green.bold(`=== Build #${nextNumber} complete ===`));
    console.log('');
    for (const [name, dir] of built) {
        console.log(`  ${chalk.bold(`${name}:`.padEnd(10))} `
            + cyan(path.join(buildDir, dir)));
    }
    console.log('');
    if (depsChanged.length) {
        console.log(red(`  Dependencies changed in: ${depsChanged.join(', ')}`));
    }
    sayNext(appDir, { only, isRelease, depsChanged });
    console.log('');
}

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
    const buildSiteOut = path.join(buildDir, SITE_FOLDERS.find(
        dir => isPackage(path.join(buildDir, dir))
    ) ?? SITE_FOLDERS[0]);
    const buildMcpOut = path.join(buildDir, 'mcp');

    if (fs.existsSync(buildServerOut)) {
        parts.push('server');
    }
    if (fs.existsSync(buildSiteOut)) {
        parts.push('site');
    }
    if (isPackage(buildMcpOut)) {
        parts.push('mcp');
    }

    if (parts.length === 0) {
        console.log(red('No build output found.'));
        console.log(dim('Run umpordez build first.'));
        process.exit(1);
    }

    const total = parts.length;

    if (parts.includes('server')) {
        console.log(
            green(`[${step}/${total}]`)
            + ' Installing server dependencies...',
        );

        const serverModules = path.join(buildServerOut, 'node_modules');
        if (fs.existsSync(serverModules)) {
            fs.rmSync(serverModules, { recursive: true });
        }

        run(installOf(buildServerOut), buildServerOut);

        step++;
    }

    if (parts.includes('site')) {
        console.log(
            green(`[${step}/${total}]`)
            + ' Installing site dependencies...',
        );

        const siteModules = path.join(buildSiteOut, 'node_modules');
        if (fs.existsSync(siteModules)) {
            fs.rmSync(siteModules, { recursive: true });
        }

        run(installOf(buildSiteOut), buildSiteOut);

        step++;
    }

    if (parts.includes('mcp')) {
        console.log(
            green(`[${step}/${total}]`)
            + ' Installing MCP server dependencies...',
        );

        const mcpModules = path.join(buildMcpOut, 'node_modules');
        if (fs.existsSync(mcpModules)) {
            fs.rmSync(mcpModules, { recursive: true });
        }

        try {
            run('npm ci --omit=dev', buildMcpOut);
        } catch {
            run('npm install --omit=dev', buildMcpOut);
        }

        step++;
    }

    if (fs.existsSync(path.join(buildDir, '.git'))) {
        console.log(dim('  Committing dependencies...'));

        gitShown(['add', '.'], buildDir);
        if (hasStaged(buildDir)) {
            gitShown(
                ['commit', '-m', 'deps: update node_modules'], buildDir
            );
            pushBuilds(buildDir);
        } else {
            console.log(dim('  No dependency changes to commit.'));
        }
    }

    console.log('');
    console.log(green.bold('=== Dependencies ready ==='));
    console.log('');
    console.log(dim('  Restart the services. In a project,'));
    console.log(dim('  scripts/deploy/deploy.sh does both in one step.'));
    console.log('');
}

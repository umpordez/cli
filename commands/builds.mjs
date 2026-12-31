import chalk from 'chalk';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { BuildsRepo } from '../core/builds/builds-repo.mjs';
import { SITE_FOLDERS, isPackage } from '../core/builds/project-pieces.mjs';
import { rememberBuilds } from '../core/builds/saved-builds.mjs';
import { cyan, dim, green, red } from '../core/colors.mjs';

function sayBuilds({ dir, origin }, projectDir, isPushed) {
    console.log('');
    console.log(`  ${chalk.bold('Builds:')}  ${cyan(dir)}`);
    console.log(`  ${chalk.bold('Remote:')}  `
        + (origin ? cyan(origin) : dim('none yet')));
    console.log('');
    console.log(dim(isPushed
        ? `  Ready. Next: umpordez build${projectDir ? '' : ` <app> ${dir}`}`
        : '  Ready here. It reaches the server once it is pushed.'));
    console.log('');
}

export async function startBuilds(dir, remote, projectDir) {
    console.log('');
    console.log(green.bold('=== umpordez builds ==='));
    console.log('');
    const repo = new BuildsRepo(dir);
    repo.init(remote);
    const isPushed = repo.push();
    await rememberBuilds(projectDir, repo.dir);
    sayBuilds(repo, projectDir, isPushed);
}

export function sendBuilds(dir) {
    const repo = new BuildsRepo(dir);
    if (!repo.hasBuilds) {
        console.log(red(`No build in ${repo.dir} yet.`));
        console.log(dim('  umpordez build makes one, and pushes it.'));
        return 1;
    }
    console.log(dim(`  Pushing build #${repo.number} of ${repo.dir}...`));
    if (!repo.push()) {
        return 1;
    }
    console.log(green(`  Build #${repo.number} is on ${repo.origin}.`));
    return 0;
}

function piecesWithDependencies(buildsDir) {
    const siteFolder = SITE_FOLDERS
        .find(folder => isPackage(path.join(buildsDir, folder)));
    return [['server', 'server'], ['site', siteFolder], ['MCP server', 'mcp']]
        .filter(([, folder]) => folder)
        .map(([name, folder]) => ({
            name, dir: path.join(buildsDir, folder)
        }))
        .filter(({ dir }) => isPackage(dir));
}

function installDependencies(dir) {
    const command = fs.existsSync(path.join(dir, 'package-lock.json'))
        ? 'npm ci --omit=dev'
        : 'npm install --omit=dev';
    fs.rmSync(path.join(dir, 'node_modules'), { recursive: true, force: true });
    execSync(command, { cwd: dir, stdio: 'inherit' });
}

function commitDependencies(repo) {
    console.log(dim('  Committing dependencies...'));
    if (repo.commit('deps: update node_modules')) {
        repo.push();
        return;
    }
    console.log(dim('  No dependency changes to commit.'));
}

export function buildDeps(dir) {
    const repo = new BuildsRepo(dir);
    if (!fs.existsSync(repo.dir)) {
        console.log(red(`Build directory not found: ${repo.dir}`));
        console.log(dim('Run umpordez build first.'));
        process.exit(1);
    }

    console.log('');
    console.log(green.bold('=== umpordez build-deps ==='));
    console.log('');
    console.log(`  ${chalk.bold('Output:')}  ${cyan(repo.dir)}`);
    console.log('');

    repo.pull();
    repo.ignoreEnvFiles();

    const pieces = piecesWithDependencies(repo.dir);
    if (!pieces.length) {
        console.log(red('No build output found.'));
        console.log(dim('Run umpordez build first.'));
        process.exit(1);
    }
    for (const [i, piece] of pieces.entries()) {
        console.log(green(`[${i + 1}/${pieces.length}]`)
            + ` Installing ${piece.name} dependencies...`);
        installDependencies(piece.dir);
    }
    if (repo.isRepo) {
        commitDependencies(repo);
    }

    console.log('');
    console.log(green.bold('=== Dependencies ready ==='));
    console.log('');
    console.log(dim('  Restart the services. In a project,'));
    console.log(dim('  scripts/deploy/deploy.sh does both in one step.'));
    console.log('');
}

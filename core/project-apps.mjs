import path from 'node:path';
import { mobileApps } from './components.mjs';
import { dim, green, red } from './terminal.mjs';
import { findProject, readManifest } from './manifest.mjs';

function splitAppFlag(args) {
    const at = args.indexOf('--app');
    return at === -1
        ? { wanted: null, rest: args }
        : { wanted: args[at + 1] ?? '', rest: args.toSpliced(at, 2) };
}

function appsOf(projectDir) {
    return mobileApps(readManifest(projectDir).details ?? {});
}

function appsHere(projectDir) {
    const apps = appsOf(projectDir);
    if (apps.length === 1) {
        return apps;
    }
    const here = path.relative(projectDir, process.cwd())
        .split(path.sep).join('/');
    return apps.filter(({ dir }) => `${here}/`.startsWith(`${dir}/`));
}

function chooseApps(projectDir, wanted) {
    if (wanted === null) {
        return appsHere(projectDir);
    }
    return appsOf(projectDir)
        .filter(({ name }) => wanted === 'all' || name === wanted);
}

export function isOfNoApp(projectDir, args) {
    return splitAppFlag(args).wanted === null && !appsHere(projectDir).length;
}

function appEnv({ name, dir, changelog }, isOneOfMany) {
    return {
        ...process.env,
        UMPORDEZ_APP: dir,
        ...(isOneOfMany ? { UMPORDEZ_APP_NAME: name } : {}),
        ...(changelog ? { UMPORDEZ_CHANGELOG: changelog } : {})
    };
}

function sayWhichApps(all, wanted) {
    console.log(red(wanted === null
        ? 'This project has more than one app. Which one?'
        : `No app called ${wanted || '(nothing)'} here.`));
    for (const { name, dir } of all) {
        console.log(`  --app ${name}  ${dim(dir)}`);
    }
    console.log('  --app all');
}

function sayResults(apps, failed) {
    console.log('');
    for (const app of apps) {
        console.log(failed.includes(app)
            ? red(`  ${app.name}: failed`)
            : green(`  ${app.name}: done`));
    }
}

export function eachApp(args, work) {
    const projectDir = findProject('.');
    if (!projectDir) {
        console.log(red('Not inside an umpordez project.'));
        return 1;
    }
    const { wanted, rest } = splitAppFlag(args);
    const all = appsOf(projectDir);
    const isOneOfMany = all.length > 1;
    if (rest.includes('--help') || rest.includes('-h')) {
        return work(rest, appEnv(all[0], isOneOfMany));
    }
    const apps = chooseApps(projectDir, wanted);
    if (!apps.length) {
        sayWhichApps(all, wanted);
        return 1;
    }
    if (!isOneOfMany) {
        return work(rest, appEnv(apps[0], false));
    }
    const failed = apps.filter(app => {
        console.log(green.bold(`\n=== ${app.name}`) + dim(` ${app.dir}`));
        return work(rest, appEnv(app, true)) !== 0;
    });
    if (apps.length > 1) {
        sayResults(apps, failed);
    }
    return failed.length ? 1 : 0;
}

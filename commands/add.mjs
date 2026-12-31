import chalk from 'chalk';
import inquirer from 'inquirer';
import { presetName, resolveDetails } from '../core/details.mjs';
import { LANGUAGES } from '../core/languages.mjs';
import {
    hasDeploy, hasMcp, hasMcpApp, hasMcpServer, hasWorker, isFullApp,
    isLocalApp, isLocalWeb
} from '../core/layers.mjs';
import { detailsFromManifest, readManifest } from '../core/manifest.mjs';
import { updateProject } from './update.mjs';
import { cyan, dim, green, red, yellow } from '../core/colors.mjs';

const withComponents = extra => d => ({
    components: { ...d.components, ...extra }
});

const LOCAL_WEB_PIECES = ['worker', 'mcp'];
const LOCAL_WEB_ONLY = ['worker'];
const FULL_APP_ONLY = ['apple', 'google', 'iap'];

export const PIECES = {
    server: {
        label: 'server API (Express + PostgreSQL)',
        has: d => d.components.server,
        change: withComponents({ server: true })
    },
    admin: {
        label: 'admin webapp (+ server API if missing)',
        has: d => d.components.adminUi,
        change: withComponents({ server: true, adminUi: true })
    },
    site: {
        label: 'public site',
        has: d => d.components.site,
        change: d => ({
            ...withComponents({ site: true })(d),
            appLanding: undefined
        })
    },
    mobile: {
        label: 'mobile app',
        has: d => d.components.mobile,
        change: d => ({
            ...withComponents({ mobile: true })(d),
            mobileStarter: d.components.server ? 'full' : 'local'
        })
    },
    store: {
        label: 'store launch kit (listing, screenshots, releases)',
        has: d => !d.components.mobile || d.storeKit !== false,
        change: () => ({ storeKit: true })
    },
    apple: {
        label: 'sign-in with Apple (app with a login)',
        has: d => d.authApple !== false,
        change: () => ({ authApple: true })
    },
    google: {
        label: 'sign-in with Google (app with a login)',
        has: d => d.authGoogle !== false,
        change: () => ({ authGoogle: true })
    },
    iap: {
        label: 'in-app purchases (app with a login)',
        has: d => d.iap !== false,
        change: () => ({ iap: true })
    },
    worker: {
        label: 'background worker (local web app only)',
        has: hasWorker,
        change: () => ({ worker: true })
    },
    mcp: {
        label: 'MCP server: tools for AI apps',
        has: d => hasMcp(d) || hasMcpServer(d),
        change: d => isLocalWeb(d)
            ? { mcp: true }
            : withComponents({ mcp: true })(d)
    },
    ...Object.fromEntries(Object.entries(LANGUAGES).map(
        ([code, { name }]) => [code, {
            label: `${name} in every app`,
            has: d => d.locales.includes(code),
            change: d => ({ locales: [...d.locales, code] })
        }]
    ))
};

export function grow(details, piece) {
    return resolveDetails({
        ...details,
        ...PIECES[piece].change(details)
    });
}

export async function addToProject(piece, projectDir, { yes = false } = {}) {
    if (!Object.hasOwn(PIECES, piece ?? '')) {
        console.log(red('Usage: umpordez add <piece> [path] [--yes]'));
        console.log('');
        for (const [name, p] of Object.entries(PIECES)) {
            console.log(`  ${green(name.padEnd(8))} ${dim(p.label)}`);
        }
        process.exitCode = 1;
        return;
    }

    const manifest = readManifest(projectDir);
    if (!manifest?.details) {
        console.log(red(
            `${projectDir} is not an umpordez project `
            + '(no .umpordez/manifest.json).'
        ));
        process.exitCode = 1;
        return;
    }

    const current = detailsFromManifest(manifest);
    if (piece === 'store' && !current.components.mobile) {
        console.log(red('The store kit needs a mobile app first.'));
        process.exitCode = 1;
        return;
    }
    if (LOCAL_WEB_ONLY.includes(piece) && !isLocalWeb(current)) {
        console.log(red(`${piece} is a piece of a local web app.`));
        process.exitCode = 1;
        return;
    }
    if (isLocalWeb(current) && !LOCAL_WEB_PIECES.includes(piece)
        && !Object.hasOwn(LANGUAGES, piece)) {
        console.log(red(
            'A local web app is a single package: only languages, '
            + `${LOCAL_WEB_PIECES.join(' and ')} can be added.`
        ));
        process.exitCode = 1;
        return;
    }
    if (FULL_APP_ONLY.includes(piece) && !isFullApp(current)) {
        console.log(red(
            `${piece} is a piece of a mobile app with a login.`
        ));
        process.exitCode = 1;
        return;
    }
    if (PIECES[piece].has(current)) {
        console.log(`Nothing to do: the project already has ${piece}.`);
        return;
    }

    if (!yes) {
        const { ok } = await inquirer.prompt([{
            type: 'confirm',
            name: 'ok',
            message: `Add ${PIECES[piece].label} to `
                + `"${current.name}"? Files you edited are kept.`,
            default: true
        }]);
        if (!ok) {
            console.log(yellow('Aborted.'));
            return;
        }
    }

    const details = grow(current, piece);
    const { kept } = await updateProject(projectDir, {
        details,
        preset: presetName(details),
        keepEdited: true
    });

    if (kept.length) {
        console.log(yellow(
            '  You edited these, so they stayed as they were. The '
            + 'template\n  has a new version of each: merge by hand '
            + 'if you need it:'
        ));
        for (const rel of kept) {
            console.log(`    ${rel}`);
        }
        console.log('');
    }

    console.log(chalk.bold('  Next steps:'));
    if (isLocalWeb(details)) {
        console.log(`  ${green('>')} npm run dev`);
        if (piece === 'mcp') {
            console.log(`  ${green('>')} npm run build && npm link   ${dim(
                `(then: ${details.slug} mcp --help)`
            )}`);
        }
        console.log('');
        return;
    }
    console.log(`  ${green('>')} ./install.sh`);
    if (piece === 'mcp') {
        const command = hasMcpApp(details)
            ? 'cd server && npm run migrate:latest'
            : 'cd server && npm test';
        console.log(`  ${green('>')} ${command}   ${dim(
            '(then README.md: "MCP server")'
        )}`);
    }
    if (hasMcpServer(current) && !hasMcpApp(current)
        && hasMcpApp(details)) {
        console.log(dim(
            '  server/.env was of the MCP server alone: add what '
            + 'server/.env.sample has.\n  A tool of yours in '
            + 'server/apps/mcp/tools/ is now made with userTool.'
        ));
    }
    if (details.components.server && !current.components.server) {
        console.log(`  ${green('>')} ./seed.sh   ${dim(
            `(creates the "${details.dbName}" PostgreSQL db)`
        )}`);
        if (isLocalApp(details)) {
            console.log(dim(
                '  The app keeps working offline. Call the API with '
                + 'fetchApi()\n  from src/services/fetch-api.ts: it '
                + 'points at the public Site API\n  '
            ) + cyan(`(http://<your machine>:${details.siteApiPort})`));
        }
    }
    console.log(`  ${green('>')} ./dev.sh`);
    if (hasDeploy(details) && !hasDeploy(current)) {
        console.log(dim(
            '  Production: README.md (misc/, scripts/deploy/setup.sh and '
            + 'scripts/deploy/deploy.sh came with it)'
        ));
    }
    console.log('');
}

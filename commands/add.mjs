import chalk from 'chalk';
import inquirer from 'inquirer';
import { cyan, dim, green, red, yellow } from '../core/colors.mjs';
import { APP_OPTIONS, presetName, resolveDetails } from '../core/details.mjs';
import { LANGUAGES } from '../core/languages.mjs';
import {
    hasDeploy, hasMcp, hasMcpApp, hasMcpServer, hasWorker, isFullApp,
    isLocalApp, isLocalWeb
} from '../core/flags.mjs';
import { openProject } from '../core/manifest.mjs';
import { updateProject } from '../core/project-update.mjs';
import { refuse } from '../core/refuse.mjs';

const withComponents = extra => d => ({
    components: { ...d.components, ...extra }
});

const LOCAL_WEB_PIECES = ['worker', 'mcp'];
const LOCAL_WEB_ONLY = ['worker'];
const APP_OPTION_LABELS = {
    apple: 'sign-in with Apple (app with a login)',
    google: 'sign-in with Google (app with a login)',
    iap: 'in-app purchases (app with a login)'
};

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
    ...Object.fromEntries(Object.entries(APP_OPTIONS).map(
        ([option, detail]) => [option, {
            label: APP_OPTION_LABELS[option],
            has: d => d[detail] !== false,
            change: () => ({ [detail]: true })
        }]
    )),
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

function showPieces() {
    console.log(red('Usage: umpordez add <piece> [path] [--yes]'));
    console.log('');
    for (const [name, { label }] of Object.entries(PIECES)) {
        console.log(`  ${green(name.padEnd(8))} ${dim(label)}`);
    }
    process.exitCode = 1;
}

function whyNot(piece, current) {
    if (piece === 'store' && !current.components.mobile) {
        return 'The store kit needs a mobile app first.';
    }
    if (LOCAL_WEB_ONLY.includes(piece) && !isLocalWeb(current)) {
        return `${piece} is a piece of a local web app.`;
    }
    if (isLocalWeb(current) && !LOCAL_WEB_PIECES.includes(piece)
        && !Object.hasOwn(LANGUAGES, piece)) {
        return 'A local web app is a single package: only languages, '
            + `${LOCAL_WEB_PIECES.join(' and ')} can be added.`;
    }
    if (Object.hasOwn(APP_OPTIONS, piece) && !isFullApp(current)) {
        return `${piece} is a piece of a mobile app with a login.`;
    }
    return null;
}

async function confirmPiece(piece, { name }) {
    const { ok } = await inquirer.prompt([{
        type: 'confirm',
        name: 'ok',
        message: `Add ${PIECES[piece].label} to "${name}"? `
            + 'Files you edited are kept.',
        default: true
    }]);
    return ok;
}

function sayKept(kept) {
    if (!kept.length) {
        return;
    }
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

function sayStep(command, note = '') {
    console.log(`  ${green('>')} ${command}${note && `   ${dim(note)}`}`);
}

function sayLocalWebSteps(piece, { slug }) {
    sayStep('npm run dev');
    if (piece === 'mcp') {
        sayStep('npm run build && npm link', `(then: ${slug} mcp --help)`);
    }
}

function sayMcpStep(details) {
    sayStep(
        hasMcpApp(details)
            ? 'cd server && npm run migrate:latest'
            : 'cd server && npm test',
        '(then README.md: "MCP server")'
    );
}

function sayServerSteps(details) {
    sayStep('./seed.sh', `(creates the "${details.dbName}" PostgreSQL db)`);
    if (isLocalApp(details)) {
        console.log(dim(
            '  The app keeps working offline. Call the API with '
            + 'fetchApi()\n  from src/services/fetch-api.ts: it '
            + 'points at the public Site API\n  '
        ) + cyan(`(http://<your machine>:${details.siteApiPort})`));
    }
}

function saySteps(piece, before, details) {
    sayStep('./install.sh');
    if (piece === 'mcp') {
        sayMcpStep(details);
    }
    if (hasMcpServer(before) && !hasMcpApp(before) && hasMcpApp(details)) {
        console.log(dim(
            '  server/.env was of the MCP server alone: add what '
            + 'server/.env.sample has.\n  A tool of yours in '
            + 'server/apps/mcp/tools/ is now made with userTool.'
        ));
    }
    if (details.components.server && !before.components.server) {
        sayServerSteps(details);
    }
    sayStep('./dev.sh');
    if (hasDeploy(details) && !hasDeploy(before)) {
        console.log(dim(
            '  Production: README.md (misc/, scripts/deploy/setup.sh and '
            + 'scripts/deploy/deploy.sh came with it)'
        ));
    }
}

export async function addToProject(piece, projectDir, { yes = false } = {}) {
    if (!Object.hasOwn(PIECES, piece ?? '')) {
        showPieces();
        return;
    }
    const current = openProject(projectDir);
    if (!current) {
        return;
    }
    const reason = whyNot(piece, current);
    if (reason) {
        refuse(reason);
        return;
    }
    if (PIECES[piece].has(current)) {
        console.log(`Nothing to do: the project already has ${piece}.`);
        return;
    }
    if (!yes && !await confirmPiece(piece, current)) {
        console.log(yellow('Aborted.'));
        return;
    }

    const details = resolveDetails({
        ...current,
        ...PIECES[piece].change(current)
    });
    const { kept } = await updateProject(projectDir, {
        details,
        preset: presetName(details),
        keepEdited: true
    });

    sayKept(kept);
    console.log(chalk.bold('  Next steps:'));
    if (isLocalWeb(details)) {
        sayLocalWebSteps(piece, details);
    } else {
        saySteps(piece, current, details);
    }
    console.log('');
}

import chalk from 'chalk';
import { cyan, dim, green } from '../terminal.mjs';
import {
    hasDeploy, hasMcp, hasMcpApp, hasWorker, isLocalApp
} from '../flags.mjs';

function sayRow(label, value) {
    console.log(`  ${chalk.bold(`${label}:`.padEnd(13))} ${value}`);
}

function joinThose(pairs) {
    return pairs.filter(([ships]) => ships)
        .map(([, text]) => text)
        .join(' + ');
}

function sayLocalWeb(details) {
    sayRow('Database', details.dbName);
    sayRow('Port', details.webPort);
    sayRow('Worker', hasWorker(details)
        ? `yes, on port ${details.workerPort}`
        : 'no');
    sayRow('MCP', hasMcp(details)
        ? `yes, with --http on port ${details.mcpPort}`
        : 'no');
}

function sayServer(details) {
    const c = details.components;
    if (c.server) {
        sayRow('Database',
            `${details.dbName} ${dim(`(role ${details.dbUser})`)}`);
        sayRow('Admin', details.adminEmail);
    }
    if (c.server || c.site) {
        sayRow('Ports', joinThose([
            [c.server, `API ${details.apiPort} + ${details.siteApiPort}`],
            [c.adminUi, `admin ${details.adminUiPort}`],
            [c.site, `site ${details.sitePort}`]
        ]));
    }
    if (c.mcp) {
        sayRow('MCP', hasMcpApp(details)
            ? `an app of the server, port ${details.mcpPort}`
            : `stdio, and HTTP on 127.0.0.1:${details.mcpPort}`);
    }
}

function sayMobile(details) {
    sayRow('App ids', `${details.iosBundleId} ${dim('(iOS)')}, `
        + `${details.androidPackage} ${dim('(Android)')}`);
    sayRow('App data', isLocalApp(details)
        ? 'on the device (SQLite, no login)'
        : joinThose([
            [true, 'login by email'],
            [details.authApple, 'Apple'],
            [details.authGoogle, 'Google'],
            [details.iap, 'in-app purchases']
        ]));
    sayRow('Store kit', details.storeKit ? 'yes' : 'no');
}

export function showSummary(details) {
    const c = details.components;
    console.log('');
    console.log(green.bold('  Project Summary'));
    console.log(chalk.hex('#2c2c2c')(`  ${'─'.repeat(40)}`));
    console.log('');
    sayRow('Components', cyan(joinThose([
        [c.server, 'server API'],
        [c.adminUi, 'admin webapp'],
        [c.site, details.appLanding ? 'app landing page' : 'site'],
        [c.mobile, 'mobile'],
        [c.localWeb, 'local web app'],
        [c.mcp, 'MCP server']
    ])));
    sayRow('Name', cyan(details.name));
    sayRow('Description', details.description || dim('(none)'));
    sayRow('Output', details.outputDir);
    if (c.localWeb) {
        sayLocalWeb(details);
    } else {
        sayRow('Domain', details.domain);
    }
    sayRow('Languages', details.locales
        .map((code, i) => i ? code : `${code} ${dim('(default)')}`)
        .join(', '));
    sayRow('Look', `${chalk.hex(details.primaryColor)('██')} `
        + `${details.primaryColor}, ${details.defaultTheme} theme`);
    sayServer(details);
    if (c.mobile) {
        sayMobile(details);
    }
    console.log('');
}

function stepsOf({ components: c, slug, outputDir }) {
    const enter = [`cd ${outputDir}`];
    if (c.localWeb) {
        return [
            enter,
            ['npm install'],
            ['npm run dev', '(creates the PostgreSQL db on the first run)']
        ];
    }
    return [
        enter,
        ['./install.sh'],
        ...(c.server ? [['./seed.sh', '(creates the PostgreSQL db)']] : []),
        c.server || c.site || !c.mobile
            ? ['./dev.sh']
            : [`cd mobile/${slug} && npm run ios`, '(or: npm run android)']
    ];
}

const localUrl = port => cyan(`http://localhost:${port}`);

function linksOf(details) {
    const { components: c, slug } = details;
    const command = c.server ? '' : `, or the command ${slug}-mcp`;
    return [
        [c.adminUi, 'Admin', localUrl(details.adminUiPort)],
        [c.server, 'API', localUrl(details.apiPort)],
        [c.site, 'Site', localUrl(details.sitePort)],
        [c.localWeb, 'App', localUrl(details.webPort)],
        [c.mcp, 'MCP', `${localUrl(details.mcpPort)}/mcp${command}: `
            + 'README.md has what to paste in an AI app'],
        [c.mobile, 'Mobile', `cd mobile/${slug} && npm run ios | android`],
        [c.mobile && details.storeKit, 'First release',
            'STORE.md, a checklist up to the stores'],
        [hasDeploy(details), 'Production',
            'README.md: nginx and systemd in misc/, then '
            + 'scripts/deploy/setup.sh and deploy.sh on the server'],
        [true, 'Docs', 'README.md, ROADMAP.md to fill in, and '
            + 'AGENTS.md for coding agents'],
        [!c.server && !c.localWeb, 'Grow later', cyan('umpordez add server')]
    ].filter(([shows]) => shows);
}

export function showNextSteps(details) {
    console.log(chalk.bold('  Next steps:'));
    for (const [i, [command, note = '']] of stepsOf(details).entries()) {
        console.log(`  ${green(`${i + 1}.`)} ${command} ${dim(note)}`);
    }
    console.log('');
    for (const [, label, value] of linksOf(details)) {
        console.log(dim(`  ${`${label}:`.padEnd(12)} ${value}`));
    }
    console.log('');
    console.log(dim('  Happy hacking! - ') + cyan('umpordez.com'));
    console.log('');
}

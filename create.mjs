import inquirer from 'inquirer';
import chalk from 'chalk';
import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';
import {
    PRESETS,
    VALIDATORS,
    isMcpOnly,
    presetName,
    resolveDetails
} from './details.mjs';
import {
    DEFAULT_LOCALES,
    LANGUAGES,
    parseLocales
} from './languages.mjs';
import {
    hasDeploy, hasMcp, hasMcpApp, hasWorker, isLocalApp, isLocalWeb
} from './layers.mjs';
import { renderTemplate, writeProjectFile } from './render.mjs';
import { linkSkills } from './skills.mjs';
import {
    BRAND_GLYPHS,
    generateBrand,
    initialsOf
} from './brand.mjs';
import { writeInitialManifest } from './update.mjs';
import { cyan, dim, green, red, yellow } from './colors.mjs';

async function promptComponents() {
    const { mobile, server, adminUi = false, site, mcp, ...rest } =
        await inquirer.prompt([
            confirm('mobile', 'Mobile app? (Expo + SQLite)'),
            confirm('server', 'Server API? (Express + PostgreSQL: login, '
                + 'accounts, files)'),
            {
                ...confirm('adminUi', 'Admin webapp? (React + shadcn/ui)'),
                when: a => a.server
            },
            confirm('site', 'Public site? (landing page with SEO)'),
            confirm('mcp', 'MCP server? (tools for AI apps: Claude, '
                + 'ChatGPT, Cursor...)', false),
            {
                type: 'select',
                name: 'appLanding',
                message: 'Landing page:',
                choices: [
                    { name: 'SaaS (buttons go to the signup)', value: false },
                    { name: 'App store (download buttons + pricing)',
                        value: true }
                ],
                when: a => a.site && a.mobile && a.adminUi
            },
            {
                type: 'select',
                name: 'mobileStarter',
                message: 'Where does the app data live?',
                choices: [
                    { name: 'Only on the device (SQLite, no login)',
                        value: 'local' },
                    { name: 'Device + an API of mine (login, sync)',
                        value: 'full' }
                ],
                when: a => a.mobile && !a.server
            }
        ]);

    if (!mobile && !server && !site && !mcp) {
        console.log(red('  Pick at least one piece.'));
        return promptComponents();
    }

    const extras = mobile && rest.mobileStarter !== 'local'
        ? await inquirer.prompt(MOBILE_EXTRAS)
        : {};
    return {
        components: { server, adminUi, site, mobile, mcp },
        ...rest,
        ...extras
    };
}

function confirm(name, message, value = true) {
    return { type: 'confirm', name, message, default: value };
}

const WORKER = confirm(
    'worker',
    'Background worker? (a second process for what runs on its own)',
    false
);

const MCP = confirm(
    'mcp',
    'MCP server? (your AI app works on the data: Claude, ChatGPT, Cursor...)',
    false
);

const MOBILE_EXTRAS = [
    confirm('authApple', 'Sign-in with Apple?'),
    confirm('authGoogle', 'Sign-in with Google?'),
    confirm('iap', 'In-app purchases?')
];

function ask(details, name, message, extra = {}) {
    return {
        type: 'input',
        name,
        message,
        default: details[name],
        validate: VALIDATORS[name],
        ...extra,
    };
}

const hasBrand = d => d.components.mobile || d.components.site
    || d.components.adminUi;

const OWN_LETTERS = 'letters';

export const LOOK = {
    color: d => [ask(d, 'primaryColor', 'Primary color (hex):')],
    brand: d => [{
        type: 'select',
        name: 'brandStyle',
        message: 'Style of the icon and logo:',
        choices: [
            { name: 'Monogram: the initials over a gradient',
                value: 'monogram' },
            { name: 'Tile: a colored tile on a light background',
                value: 'tile' },
            { name: 'Wordmark: lowercase and a dot, on black',
                value: 'wordmark' },
            { name: 'Serif: an emblem on paper',
                value: 'serif' },
        ],
        default: d.brandStyle,
    }],
    mark: d => {
        const letters = !!d.brandMark && !BRAND_GLYPHS.includes(d.brandMark);
        return [{
            type: 'select',
            name: 'brandMark',
            message: 'What the icon shows:',
            pageSize: 15,
            choices: [
                { name: `The initials: ${initialsOf(d.name)}`, value: '' },
                { name: 'Other letters, up to 3', value: OWN_LETTERS },
                ...BRAND_GLYPHS.map(glyph => ({
                    name: `A drawing: ${glyph}`, value: glyph
                })),
            ],
            default: letters ? OWN_LETTERS : d.brandMark,
        }, ask(d, 'brandMark', 'Letters:', {
            default: letters ? d.brandMark : initialsOf(d.name),
            askAnswered: true,
            when: a => a.brandMark === OWN_LETTERS,
        })];
    },
};

const GROUPS = {
    identity: {
        label: 'Names & output (slug, description, domain, directory)',
        when: () => true,
        questions: d => [
            ask(d, 'slug', 'Project slug:'),
            ask(d, 'description', 'Short description:'),
            ...(isLocalWeb(d) ? [] : [
                ask(d, 'domain', 'Domain (e.g. "mycompany.com"):'),
            ]),
            ask(d, 'outputDir', 'Output directory:', {
                default: undefined,
                message: `Output directory (empty = ${d.outputDir}):`,
                validate: () => true,
                filter: v => v.trim() || undefined,
            }),
        ],
    },
    look: {
        label: 'Look (primary color, icon and logo, theme, splash)',
        when: () => true,
        questions: d => [
            ...LOOK.color(d),
            ...(hasBrand(d) ? [...LOOK.brand(d), ...LOOK.mark(d)] : []),
            {
                type: 'select',
                name: 'defaultTheme',
                message: 'Default theme:',
                choices: [
                    { name: 'Light', value: 'light' },
                    { name: 'Dark', value: 'dark' },
                    { name: 'System (follows OS preference)',
                        value: 'system' },
                ],
                default: d.defaultTheme,
            },
            ...(!d.components.mobile || isLocalApp(d) ? [] : [{
                type: 'select',
                name: 'splashStyle',
                message: 'Splash screen:',
                choices: [
                    { name: 'Instant show-up (recommended)',
                        value: 'instant' },
                    { name: 'Animated (glow + logo + pulse)',
                        value: 'animated' },
                ],
                default: d.splashStyle,
            }]),
        ],
    },
    mobile: {
        label: 'Mobile ids (bundle id, Android package, URL scheme)',
        when: d => d.components.mobile,
        questions: d => [
            ask(d, 'iosBundleId', 'iOS bundle identifier:'),
            ask(d, 'androidPackage', 'Android package:'),
            ask(d, 'mobileScheme', 'Mobile URL scheme (deep links):'),
        ],
    },
    features: {
        label: 'Mobile extras (store kit, sign-in, purchases)',
        when: d => d.components.mobile,
        questions: d => [
            confirm('storeKit',
                'Store launch kit? (listing, screenshots, release '
                + 'scripts)'),
            ...(isLocalApp(d) ? [] : MOBILE_EXTRAS),
        ].map(question => ({ ...question, default: d[question.name] })),
    },
    database: {
        label: 'Database & admin user',
        when: d => d.components.server,
        questions: d => [
            ask(d, 'dbName', 'Database name:'),
            ask(d, 'dbUser', 'PostgreSQL user:'),
            ask(d, 'adminEmail', 'Admin email:'),
        ],
    },
    localWeb: {
        label: 'Database name, port, worker & MCP',
        when: isLocalWeb,
        questions: d => [
            ask(d, 'dbName', 'Database name:'),
            ask(d, 'webPort', 'Port:'),
            { ...WORKER, default: d.worker },
            ask(d, 'workerPort', 'Worker port:', {
                default: a => a.webPort === d.webPort
                    ? d.workerPort
                    : String(+a.webPort + 1),
                when: a => a.worker,
            }),
            { ...MCP, default: d.mcp },
            ask(d, 'mcpPort', 'MCP port (for --http):', {
                default: a => a.webPort === d.webPort
                    ? d.mcpPort
                    : String(+a.webPort + 2),
                when: a => a.mcp,
            }),
        ],
    },
    ports: {
        label: 'Ports',
        when: d => d.components.server || d.components.site
            || d.components.mcp,
        questions: d => [
            ...(!d.components.mcp ? [] : [
                ask(d, 'mcpPort', 'MCP port:'),
            ]),
            ...(!d.components.server ? [] : [
                ask(d, 'apiPort', 'Admin API port:'),
                ask(d, 'siteApiPort', 'Site API port:'),
            ]),
            ...(!d.components.adminUi ? [] : [
                ask(d, 'adminUiPort', 'Admin panel port:'),
            ]),
            ...(!d.components.site ? [] : [
                ask(d, 'sitePort', 'Public site port:'),
            ]),
        ],
    },
    production: {
        label: 'Production server (user, node path, builds repository)',
        when: hasDeploy,
        questions: d => [
            ask(d, 'serverUser', 'User the services run as:'),
            ask(d, 'nodePath', 'Path of node on the server:'),
            ask(d, 'buildsRepo',
                'Builds repository, git URL (empty = decide later):'),
            ...(d.components.site ? [ask(d, 'prodSitePort',
                'Site port in production (empty = the development one):'
            )] : []),
            ...(d.components.server ? [
                ask(d, 'prodApiPort',
                    'API port in production (empty = the same):'),
                ask(d, 'prodSiteApiPort',
                    'Site API port in production (empty = the same):'),
            ] : []),
            ...(d.components.mcp ? [ask(d, 'prodMcpPort',
                'MCP port in production (empty = the same):'
            )] : []),
        ],
    },
};

async function promptKind() {
    const { kind } = await inquirer.prompt([{
        type: 'select',
        name: 'kind',
        message: 'What are you building?',
        choices: [
            ...Object.entries(PRESETS).map(([value, p]) => ({
                name: p.label, value
            })),
            { name: 'Custom: pick the pieces one by one',
                value: 'custom' },
        ],
    }]);
    return kind === 'custom'
        ? promptComponents()
        : PRESETS[kind].details;
}

async function customize(answers) {
    const current = resolveDetails(answers);
    const { groups } = await inquirer.prompt([{
        type: 'checkbox',
        name: 'groups',
        message: 'What do you want to change?',
        choices: Object.entries(GROUPS)
            .filter(([, g]) => g.when(current))
            .map(([value, g]) => ({ name: g.label, value })),
    }]);

    let next = answers;
    for (const key of groups) {
        const details = resolveDetails(next);
        const replies = await inquirer.prompt(
            GROUPS[key].questions(details)
        );
        const changed = Object.entries(replies).filter(
            ([k, v]) => v !== undefined && v !== details[k]
        );
        next = { ...next, ...Object.fromEntries(changed) };
    }
    return next;
}

async function promptLocales(current = DEFAULT_LOCALES) {
    const choice = code => ({ name: LANGUAGES[code].name, value: code });
    const { locales } = await inquirer.prompt([{
        type: 'checkbox',
        name: 'locales',
        message: 'Languages:',
        choices: Object.keys(LANGUAGES).map(code => ({
            ...choice(code), checked: current.includes(code)
        })),
        validate: picked => picked.length > 0 || 'Pick at least one',
    }]);
    if (locales.length === 1) {
        return locales;
    }
    const { first } = await inquirer.prompt([{
        type: 'select',
        name: 'first',
        message: 'Default language:',
        choices: locales.map(choice),
        default: current.find(code => locales.includes(code)),
    }]);
    return parseLocales([first, ...locales]);
}

async function promptProjectDetails(given) {
    let answers = given.components
        ? given
        : { ...await promptKind(), ...given };

    if (!answers.name) {
        const { name } = await inquirer.prompt([{
            type: 'input',
            name: 'name',
            message: 'Project name (e.g. "My Company"):',
            validate: VALIDATORS.name,
        }]);
        answers = { ...answers, name: name.trim() };
    }
    if (!answers.locales && !isMcpOnly(answers.components)) {
        answers = { ...answers, locales: await promptLocales() };
    }
    if (answers.components.localWeb) {
        answers = {
            ...answers,
            ...await inquirer.prompt([WORKER, MCP].filter(
                ({ name }) => answers[name] === undefined
            ))
        };
    }

    for (;;) {
        const details = resolveDetails(answers);
        showSummary(details);
        const { next } = await inquirer.prompt([{
            type: 'select',
            name: 'next',
            message: 'Look good?',
            choices: [
                { name: 'Create it', value: 'create' },
                { name: 'Customize something first',
                    value: 'customize' },
                { name: 'Cancel', value: 'cancel' },
            ],
        }]);
        if (next === 'create') {
            return details;
        }
        if (next === 'cancel') {
            return null;
        }
        answers = await customize(answers);
    }
}

const NON_NATIVE_FS = new Set([
    'exfat', 'msdos', 'fat32', 'vfat',
    'ntfs', 'ntfs-3g', 'fuseblk',
    'smbfs', 'cifs', 'nfs', 'afpfs', 'webdav',
]);

function volumeInfo(targetPath) {
    if (process.platform !== 'darwin') {
        return null;
    }

    let dir = path.resolve(targetPath);
    while (dir !== path.dirname(dir) && !fs.existsSync(dir)) {
        dir = path.dirname(dir);
    }

    const { status, stdout: mounts } = spawnSync(
        'mount', { encoding: 'utf-8' }
    );
    if (status !== 0) {
        return null;
    }

    let best = null;
    for (const line of mounts.split('\n')) {
        const m = line.match(/ on (.+?) \(([^,)]+)/);
        if (!m) {
            continue;
        }
        const mountPoint = m[1];
        const fsType = m[2].trim().toLowerCase();
        const prefix = mountPoint.endsWith('/') ? mountPoint : mountPoint + '/';
        if (dir === mountPoint || dir.startsWith(prefix)) {
            if (!best || mountPoint.length > best.mountPoint.length) {
                best = { mountPoint, fsType };
            }
        }
    }
    return best;
}

async function confirmFilesystem(outputDir, components, yes) {
    if (!components.mobile) {
        return true;
    }
    const vol = volumeInfo(outputDir);
    if (!vol || !NON_NATIVE_FS.has(vol.fsType)) {
        return true;
    }

    console.log('');
    console.log(red.bold(
        `  ⚠  ${vol.mountPoint} is a ${vol.fsType} volume.`
    ));
    console.log(dim(
        '     macOS can\'t store extended attributes or symlinks there,'
    ));
    console.log(dim(
        '     so it scatters AppleDouble `._*` files next to everything'
    ));
    console.log(dim(
        '     npm installs. `expo prebuild` then fails when CocoaPods'
    ));
    console.log(dim(
        '     tries to parse a `._Foo.podspec`, and node_modules'
    ));
    console.log(dim('     symlinks break.'));
    console.log('');
    console.log(dim(
        '     Recommended: generate on your internal drive (e.g. ~/dev),'
    ));
    console.log(dim('     an APFS / Mac OS Extended volume.'));
    console.log('');

    if (yes) {
        return true;
    }
    const { proceed } = await inquirer.prompt([{
        type: 'confirm',
        name: 'proceed',
        message: `Generate on the ${vol.fsType} volume anyway?`,
        default: false,
    }]);
    return proceed;
}

function showSummary(details) {
    const c = details.components;
    const row = (label, value) => console.log(
        `  ${chalk.bold(`${label}:`.padEnd(13))} ${value}`
    );
    const list = pairs => pairs
        .filter(([ships]) => ships).map(([, text]) => text).join(' + ');

    console.log('');
    console.log(green.bold('  Project Summary'));
    console.log(chalk.hex('#2c2c2c')('  ' + '─'.repeat(40)));
    console.log('');
    row('Components', cyan(list([
        [c.server, 'server API'],
        [c.adminUi, 'admin webapp'],
        [c.site, details.appLanding ? 'app landing page' : 'site'],
        [c.mobile, 'mobile'],
        [c.localWeb, 'local web app'],
        [c.mcp, 'MCP server']
    ])));
    row('Name', cyan(details.name));
    row('Description', details.description || dim('(none)'));
    row('Output', details.outputDir);
    if (c.localWeb) {
        row('Database', details.dbName);
        row('Port', details.webPort);
        row('Worker', hasWorker(details)
            ? `yes, on port ${details.workerPort}`
            : 'no');
        row('MCP', hasMcp(details)
            ? `yes, with --http on port ${details.mcpPort}`
            : 'no');
    } else {
        row('Domain', details.domain);
    }
    row('Languages', details.locales
        .map((code, i) => i ? code : `${code} ${dim('(default)')}`)
        .join(', '));
    row('Look', `${chalk.hex(details.primaryColor)('██')} `
        + `${details.primaryColor}, ${details.defaultTheme} theme`);
    if (c.server) {
        row('Database', `${details.dbName} ${dim(`(role ${details.dbUser})`)}`);
        row('Admin', details.adminEmail);
    }
    if (c.server || c.site) {
        row('Ports', list([
            [c.server, `API ${details.apiPort} + ${details.siteApiPort}`],
            [c.adminUi, `admin ${details.adminUiPort}`],
            [c.site, `site ${details.sitePort}`]
        ]));
    }
    if (c.mcp) {
        row('MCP', hasMcpApp(details)
            ? `an app of the server, port ${details.mcpPort}`
            : `stdio, and HTTP on 127.0.0.1:${details.mcpPort}`);
    }
    if (c.mobile) {
        row('App ids', `${details.iosBundleId} ${dim('(iOS)')}, `
            + `${details.androidPackage} ${dim('(Android)')}`);
        row('App data', isLocalApp(details)
            ? 'on the device (SQLite, no login)'
            : list([
                [true, 'login by email'],
                [details.authApple, 'Apple'],
                [details.authGoogle, 'Google'],
                [details.iap, 'in-app purchases']
            ]));
        row('Store kit', details.storeKit ? 'yes' : 'no');
    }
    console.log('');
}

export async function scaffoldProject(resolved) {
    const details = { ...resolved };
    const projectDir = path.resolve(details.outputDir);

    console.log('');
    const files = await renderTemplate(details);
    for (const [rel, content] of files) {
        await writeProjectFile(projectDir, rel, content);
    }
    linkSkills(projectDir);
    console.log(
        green('[1/3]') + ` Template files... ${dim(`(${files.size})`)}`
    );

    const brand = await generateBrand({ projectDir, details });
    console.log(brand.length
        ? green('[2/3]') + ` Brand: icons, logo, images... ${
            dim(`(${brand.length}, ${details.brandStyle})`)}`
        : green('[2/3]') + dim(' No brand files for this kind'));

    await writeInitialManifest({
        projectDir,
        preset: presetName(details),
        details,
        files: [...files.keys(), ...brand],
        brand
    });
    execSync('git init', { cwd: projectDir, stdio: 'ignore' });
    console.log(green('[3/3]') + ' Manifest + git init...');
}

export async function createProject(given = {}, { yes = false } = {}) {
    const details = yes
        ? resolveDetails(given.components
            ? given
            : { ...PRESETS.local.details, ...given })
        : await promptProjectDetails(given);

    if (!details) {
        console.log(yellow('Aborted. No files were created.'));
        return;
    }

    const projectDir = path.resolve(details.outputDir);
    if (fs.existsSync(projectDir)
        && fs.readdirSync(projectDir).length > 0) {
        if (yes) {
            console.log(red(`${projectDir} is not empty. Aborted.`));
            process.exitCode = 1;
            return;
        }
        const { overwrite } = await inquirer.prompt([{
            type: 'confirm',
            name: 'overwrite',
            message: `${projectDir} is not empty. Files with the same `
                + 'name will be overwritten. Continue?',
            default: false,
        }]);
        if (!overwrite) {
            console.log(yellow('Aborted.'));
            return;
        }
    }

    if (!await confirmFilesystem(projectDir, details.components, yes)) {
        console.log(yellow('Aborted. No files were created.'));
        return;
    }

    await scaffoldProject(details);

    console.log('');
    console.log(green.bold(`  ✓ "${details.name}" created successfully!`));
    console.log('');
    showNextSteps(details);
}

function showNextSteps({
    components: c, slug, outputDir, storeKit,
    adminUiPort, apiPort, sitePort, webPort, mcpPort
}) {
    const steps = [[`cd ${outputDir}`]];
    if (c.localWeb) {
        steps.push(
            ['npm install'],
            ['npm run dev', '(creates the PostgreSQL db on the first run)']
        );
    } else {
        steps.push(['./install.sh']);
        if (c.server) {
            steps.push(['./seed.sh', '(creates the PostgreSQL db)']);
        }
        steps.push(c.server || c.site || !c.mobile
            ? ['./dev.sh']
            : [`cd mobile/${slug} && npm run ios`, '(or: npm run android)']);
    }
    console.log(chalk.bold('  Next steps:'));
    steps.forEach(([command, note = ''], i) => {
        console.log(`  ${green(`${i + 1}.`)} ${command} ${dim(note)}`);
    });
    console.log('');

    const url = port => cyan(`http://localhost:${port}`);
    for (const [shows, label, value] of [
        [c.adminUi, 'Admin', url(adminUiPort)],
        [c.server, 'API', url(apiPort)],
        [c.site, 'Site', url(sitePort)],
        [c.localWeb, 'App', url(webPort)],
        [c.mcp, 'MCP', `${url(mcpPort)}/mcp${c.server
            ? ''
            : `, or the command ${slug}-mcp`}: README.md has what to `
            + 'paste in an AI app'],
        [c.mobile, 'Mobile', `cd mobile/${slug} && npm run ios | android`],
        [c.mobile && storeKit, 'First release',
            'STORE.md, a checklist up to the stores'],
        [c.server || c.adminUi || c.site || c.mcp, 'Production',
            'README.md: nginx and systemd in misc/, then '
            + 'scripts/setup.sh and deploy.sh on the server'],
        [true, 'Docs', 'README.md, ROADMAP.md to fill in, and '
            + 'AGENTS.md for coding agents'],
        [!c.server && !c.localWeb, 'Grow later', cyan('umpordez add server')]
    ]) {
        if (shows) {
            console.log(dim(`  ${`${label}:`.padEnd(12)} ${value}`));
        }
    }
    console.log('');
    console.log(dim('  Happy hacking! - ') + cyan('umpordez.com'));
    console.log('');
}

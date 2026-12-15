import inquirer from 'inquirer';
import chalk from 'chalk';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { buildReplacements } from './template-variables.mjs';
import {
    PRESETS,
    VALIDATORS,
    presetName,
    resolveDetails
} from './details.mjs';
import {
    DEFAULT_LOCALES,
    LANGUAGES,
    parseLocales
} from './languages.mjs';
import { isLocalApp } from './layers.mjs';
import { renderTemplate, writeProjectFile } from './render.mjs';
import { generateIcons } from './icons.mjs';
import { writeInitialManifest } from './update.mjs';

// umpordez.com design tokens
const green = chalk.hex('#02e027');
const cyan = chalk.hex('#00fff9');
const red = chalk.hex('#ff3c00');
const dim = chalk.hex('#a0a0a0');

// ─── Questions ───────────────────────────────────────────────────────────────
// The flow is gradual: what to build → name → summary. Everything else
// has a default and is only asked when the user picks "Customize".

// Ask for each component one-by-one instead of a fixed preset list.
// The questions adapt to earlier answers:
//   - the server API pitch changes when a mobile app was picked (a
//     mobile-only backend for auth / IAP validation / file serving
//     is a first-class use case, not "everything minus stuff")
//   - the admin webapp is only offered when there's an API for it
//   - the landing-page flavor is only asked when it's genuinely
//     ambiguous (site + mobile + admin webapp)
async function promptComponents() {
    const { mobile } = await inquirer.prompt([{
        type: 'confirm',
        name: 'mobile',
        message: 'Mobile app? (Expo + React Native + offline SQLite '
            + '+ IAP)',
        default: true,
    }]);

    const { server } = await inquirer.prompt([{
        type: 'confirm',
        name: 'server',
        message: mobile
            ? 'Server API? (Express + PostgreSQL — powers auth, '
                + 'IAP validation, file serving and backups for the '
                + 'app)'
            : 'Server API? (Express + PostgreSQL, multi-tenant auth)',
        default: true,
    }]);

    let adminUi = false;
    if (server) {
        ({ adminUi } = await inquirer.prompt([{
            type: 'confirm',
            name: 'adminUi',
            message: 'Admin webapp? (React SPA + shadcn/ui, '
                + 'role-based)',
            default: true,
        }]));
    } else {
        console.log(dim(
            '    (admin webapp skipped — it needs the server API)'
        ));
    }

    const { site } = await inquirer.prompt([{
        type: 'confirm',
        name: 'site',
        message: 'Public site? (EJS + i18n + SEO landing page)',
        default: true,
    }]);

    const components = { server, adminUi, site, mobile };

    if (!server && !adminUi && !site && !mobile) {
        console.log(red('  Pick at least one component.'));
        console.log('');
        return promptComponents();
    }

    // Landing flavor. Only ambiguous when the site coexists with
    // both an app to advertise and an admin webapp to sign up into.
    let appLanding = false;
    if (site && mobile && !adminUi) {
        appLanding = true;
        console.log(dim(
            '    (landing page: app-store flavor — download CTAs, '
            + 'no signup to point at)'
        ));
    } else if (site && mobile && adminUi) {
        const { landing } = await inquirer.prompt([{
            type: 'select',
            name: 'landing',
            message: 'Landing page flavor:',
            choices: [
                { name: 'SaaS (CTAs → admin signup)', value: 'saas' },
                { name: 'App store (download buttons + pricing)',
                    value: 'app' },
            ],
            default: 'saas',
        }]);
        appLanding = landing === 'app';
    }

    // Sign-in providers for the mobile app. Email+password always
    // ships; Apple and Google are opt-out. Disabling Apple also
    // strips the entitlement + config plugin from app.json so local
    // iOS builds don't require the capability on the provisioning
    // profile.
    let authApple = true;
    let authGoogle = true;
    let iap = true;
    let mobileStarter = 'full';
    if (mobile && !server) {
        ({ mobileStarter } = await inquirer.prompt([{
            type: 'select',
            name: 'mobileStarter',
            message: 'Where does the app data live?',
            choices: [
                { name: 'Only on the device (SQLite, no login)',
                    value: 'local' },
                { name: 'Device + an API of mine (login, sync, IAP)',
                    value: 'full' },
            ],
            default: 'local',
        }]));
    }
    if (mobileStarter === 'local') {
        authApple = false;
        authGoogle = false;
        iap = false;
    } else if (mobile) {
        ({ authApple } = await inquirer.prompt([{
            type: 'confirm',
            name: 'authApple',
            message: 'Mobile sign-in with Apple? (email+password '
                + 'always included)',
            default: true,
        }]));
        ({ authGoogle } = await inquirer.prompt([{
            type: 'confirm',
            name: 'authGoogle',
            message: 'Mobile sign-in with Google? (server-side '
                + 'OAuth flow)',
            default: true,
        }]));
        // Disabling IAP strips the expo-iap dependency, its config
        // plugin and the Android BILLING permission — PremiumGate
        // then renders everything unlocked (a fully free app).
        ({ iap } = await inquirer.prompt([{
            type: 'confirm',
            name: 'iap',
            message: 'In-app purchases? (premium subscriptions via '
                + 'expo-iap + server receipt validation)',
            default: true,
        }]));
    }

    return {
        components, appLanding, mobileStarter,
        authApple, authGoogle, iap
    };
}

// Input question for one detail, defaulting to its current value.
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

function confirm(details, name, message) {
    return { type: 'confirm', name, message, default: details[name] };
}

// "Customize" menu. Each group asks only about what the project ships.
const GROUPS = {
    identity: {
        label: 'Names & output (slug, description, domain, directory)',
        when: () => true,
        questions: d => [
            ask(d, 'slug', 'Project slug:'),
            ask(d, 'description', 'Short description:'),
            ask(d, 'domain', 'Domain (e.g. "minhaempresa.com.br"):'),
            ask(d, 'outputDir', 'Output directory:', {
                default: undefined,
                message: `Output directory (empty = ${d.outputDir}):`,
                validate: () => true,
                filter: v => v.trim() || undefined,
            }),
        ],
    },
    look: {
        label: 'Look (primary color, theme, splash)',
        when: () => true,
        questions: d => [
            ask(d, 'primaryColor', 'Primary color (hex):'),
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
            confirm(d, 'storeKit',
                'Store launch kit? (listing, screenshots, release '
                + 'scripts)'),
            ...(isLocalApp(d) ? [] : [
                confirm(d, 'authApple', 'Sign-in with Apple?'),
                confirm(d, 'authGoogle', 'Sign-in with Google?'),
                confirm(d, 'iap', 'In-app purchases?'),
            ]),
        ],
    },
    database: {
        label: 'Database & admin user',
        when: d => d.components.server,
        questions: d => [
            ask(d, 'dbName', 'Database name:'),
            ask(d, 'dbUser', 'PostgreSQL user:'),
            ask(d, 'dbPassword', 'PostgreSQL password:'),
            ask(d, 'adminEmail', 'Admin email:'),
            ask(d, 'adminPassword', 'Admin password:'),
        ],
    },
    ports: {
        label: 'Ports',
        when: d => d.components.server || d.components.site,
        questions: d => [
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
};

// What to build. Returns the part of the details a preset decides.
async function promptKind() {
    const { kind } = await inquirer.prompt([{
        type: 'select',
        name: 'kind',
        message: 'What are you building?',
        choices: [
            ...Object.entries(PRESETS).map(([value, p]) => ({
                name: p.label, value
            })),
            { name: 'Custom — pick the pieces one by one',
                value: 'custom' },
        ],
    }]);
    return kind === 'custom'
        ? promptComponents()
        : PRESETS[kind].details;
}

// Asks one menu round of customizations. Keeps only what actually
// changed, so untouched values keep following the slug / domain.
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

// Every app ships translated; the first language is the default.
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

/**
 * Interactive flow. `given` are the answers that came as flags; those
 * questions are skipped. Returns null when the user cancels.
 */
async function promptProjectDetails(given) {
    let answers = given.components
        ? given
        : { ...await promptKind(), ...given };

    if (!answers.name) {
        const { name } = await inquirer.prompt([{
            type: 'input',
            name: 'name',
            message: 'Project name (e.g. "Minha Empresa"):',
            validate: VALIDATORS.name,
        }]);
        answers = { ...answers, name: name.trim() };
    }
    if (!answers.locales) {
        answers = { ...answers, locales: await promptLocales() };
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

// Filesystems that can't store extended attributes or symlinks. On
// macOS these make the OS scatter AppleDouble `._*` sidecar files next
// to everything npm installs — CocoaPods then fails parsing a
// `._Foo.podspec` during `expo prebuild`, and node_modules symlinks
// break. Generating an Expo project on one of these is a trap, so we
// warn before doing it.
const NON_NATIVE_FS = new Set([
    'exfat', 'msdos', 'fat32', 'vfat',
    'ntfs', 'ntfs-3g', 'fuseblk',
    'smbfs', 'cifs', 'nfs', 'afpfs', 'webdav',
]);

// Resolve the filesystem type backing `targetPath`. The output dir
// usually doesn't exist yet, so we walk up to the nearest existing
// ancestor, then match it against the longest mount point in `mount`.
// Returns { mountPoint, fsType } or null (non-darwin, or undetectable).
function volumeInfo(targetPath) {
    if (process.platform !== 'darwin') {
        return null;
    }

    let dir = path.resolve(targetPath);
    while (dir !== path.dirname(dir) && !fs.existsSync(dir)) {
        dir = path.dirname(dir);
    }

    let mounts;
    try {
        mounts = execSync('mount', { encoding: 'utf-8' });
    } catch {
        return null;
    }

    // Lines look like: `/dev/disk10s1 on /Volumes/big (exfat, local, …)`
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

// Warn (and confirm) before generating a mobile project onto a
// filesystem macOS can't build native code on. Returns true to
// proceed, false to abort. Only meaningful when a mobile app is part
// of the project — the acute failure is CocoaPods + `expo prebuild`.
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

function componentsLabel(c) {
    const parts = [];
    if (c.server)  parts.push('server API');
    if (c.adminUi) parts.push('admin webapp');
    if (c.site)    parts.push('site');
    if (c.mobile)  parts.push('mobile');
    return parts.join(' + ');
}

function showSummary(details) {
    const c = details.components;
    console.log('');
    console.log(green.bold('  Project Summary'));
    console.log(chalk.hex('#2c2c2c')('  ' + '─'.repeat(40)));
    console.log('');
    console.log(`  ${chalk.bold('Components:')}   ${cyan(componentsLabel(c))}`);
    console.log(`  ${chalk.bold('Name:')}         ${cyan(details.name)}`);
    console.log(`  ${chalk.bold('Slug:')}         ${details.slug}`);
    console.log(`  ${chalk.bold('Description:')}  ${details.description || dim('(none)')}`);
    console.log(`  ${chalk.bold('Domain:')}       ${cyan(details.domain)}`);
    if (c.server) {
        console.log(`  ${chalk.bold('Database:')}     ${details.dbName} ${dim(`(role ${details.dbUser})`)}`);
        console.log(`  ${chalk.bold('Admin:')}        ${details.adminEmail}`);
    }
    console.log(`  ${chalk.bold('Output:')}       ${details.outputDir}`);
    const ports = [];
    if (c.server)  ports.push(`API ${cyan(details.apiPort)} | Site API ${cyan(details.siteApiPort)}`);
    if (c.adminUi) ports.push(`Admin ${cyan(details.adminUiPort)}`);
    if (c.site)    ports.push(`Site ${cyan(details.sitePort)}`);
    if (ports.length) {
        console.log(`  ${chalk.bold('Ports:')}        ${ports.join(' | ')}`);
    }
    console.log(`  ${chalk.bold('Languages:')}    ${details.locales.join(', ')} ${dim(`(default: ${details.locales[0]})`)}`);
    console.log(`  ${chalk.bold('Color:')}        ${chalk.hex(details.primaryColor)('██')} ${details.primaryColor}`);
    console.log(`  ${chalk.bold('Theme:')}        ${details.defaultTheme}`);
    if (c.site) {
        console.log(`  ${chalk.bold('Landing:')}      ${cyan(
            details.appLanding ? 'app store (download)' : 'SaaS (signup)'
        )}`);
    }
    if (c.mobile) {
        console.log(`  ${chalk.bold('iOS:')}          ${details.iosBundleId}`);
        console.log(`  ${chalk.bold('Android:')}      ${details.androidPackage}`);
        console.log(`  ${chalk.bold('Scheme:')}       ${details.mobileScheme}://`);
    }
    if (isLocalApp(details)) {
        console.log(`  ${chalk.bold('Data:')}         ${cyan(
            'on the device (SQLite, no login)'
        )}`);
    } else if (c.mobile) {
        console.log(`  ${chalk.bold('Splash:')}       ${details.splashStyle === 'animated'
            ? 'animated (glow + logo)'
            : 'instant show-up'}`);
        const providers = ['email+password'];
        if (details.authApple)  providers.push('Apple');
        if (details.authGoogle) providers.push('Google');
        console.log(`  ${chalk.bold('Sign-in:')}      ${providers.join(' | ')}`);
        console.log(`  ${chalk.bold('IAP:')}          ${details.iap
            ? 'premium subscriptions (expo-iap)'
            : 'none (all features unlocked)'}`);
    }
    console.log('');
    console.log(dim('  Generates:'));
    if (c.server)  console.log(dim(`  ${green('>')} Admin API + Site API (Express + TS)`));
    if (c.adminUi) console.log(dim(`  ${green('>')} React admin panel (Vite + shadcn/ui)`));
    if (c.site)    console.log(dim(`  ${green('>')} ${details.appLanding
        ? 'App landing page (store buttons + pricing)'
        : 'Public site (EJS + Tailwind)'}`));
    if (c.mobile)  console.log(dim(`  ${green('>')} ${isLocalApp(details)
        ? 'Mobile app (Expo + TS + SQLite)'
        : 'Mobile app (Expo + TS + auth + theme)'}`));
    if (c.mobile && details.storeKit) console.log(dim(`  ${green('>')} Store launch kit (listing, copy, changelog, screenshots)`));
    if (c.server)  console.log(dim(`  ${green('>')} PostgreSQL migrations + seed`));
    console.log('');
}

/**
 * Generate a project on disk. No prompts — this is what the
 * interactive flow, `--yes` and the tests all end up calling.
 */
export async function scaffoldProject(resolved) {
    const details = { ...resolved };
    const projectDir = path.resolve(details.outputDir);

    // Lift the random secrets into details so the manifest persists
    // them — otherwise `umpordez update` would mint fresh ones and
    // overwrite working .env values on every run.
    const replacements = buildReplacements(details);
    details.contentSecret = replacements['{{CONTENT_SECRET}}'];
    details.jwtTokenSecret = replacements['{{JWT_TOKEN_SECRET}}'];

    console.log('');
    const files = await renderTemplate(details);
    for (const [rel, content] of files) {
        await writeProjectFile(projectDir, rel, content);
    }
    console.log(
        green('[1/3]') + ` Template files... ${dim(`(${files.size})`)}`
    );

    // The template ships NO icon PNGs — they're produced per project
    // from the primary color + first letter of the name. Without them
    // expo prebuild and the splash break, so a failure here is fatal.
    const written = [...files.keys()];
    if (details.components.mobile) {
        const icons = await generateIcons({
            outDir: path.join(
                projectDir, 'mobile', details.slug, 'assets'
            ),
            primaryColor: details.primaryColor,
            letter: details.name.charAt(0).toUpperCase()
        });
        written.push(...icons.map(p => path.relative(projectDir, p)));
        console.log(green('[2/3]') + ' Branded icons...');
    } else {
        console.log(green('[2/3]') + dim(' Skipping icons (no mobile)'));
    }

    // `umpordez update` / `add` read the manifest to know which files
    // are user-edited vs untouched.
    await writeInitialManifest({
        projectDir,
        preset: presetName(details),
        details,
        files: written
    });
    execSync('git init', { cwd: projectDir, stdio: 'ignore' });
    console.log(green('[3/3]') + ' Manifest + git init...');
}

/**
 * `umpordez create`.
 *
 * @param {object} [given] - answers that came as flags
 * @param {object} [opts]
 * @param {boolean} [opts.yes] - no prompts: defaults for the rest
 */
export async function createProject(given = {}, { yes = false } = {}) {
    const details = yes
        ? resolveDetails(given.components
            ? given
            : { ...PRESETS.local.details, ...given })
        : await promptProjectDetails(given);

    if (!details) {
        console.log(chalk.yellow('Aborted. No files were created.'));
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
            console.log(chalk.yellow('Aborted.'));
            return;
        }
    }

    if (!await confirmFilesystem(projectDir, details.components, yes)) {
        console.log(chalk.yellow('Aborted. No files were created.'));
        return;
    }

    await scaffoldProject(details);

    console.log('');
    console.log(green.bold(`  ✓ "${details.name}" created successfully!`));
    console.log('');
    showNextSteps(details);
}

function showNextSteps(details) {
    const c = details.components;
    console.log(chalk.bold('  Next steps:'));
    console.log(`  ${green('1.')} cd ${details.outputDir}`);
    console.log(`  ${green('2.')} ./install.sh`);
    if (c.server) {
        console.log(`  ${green('3.')} ./seed.sh   ${dim('(creates + migrates the local PostgreSQL db)')}`);
        console.log(`  ${green('4.')} ./dev.sh`);
    } else if (!c.site) {
        console.log(`  ${green('3.')} cd mobile/${details.slug} && npm run ios ${dim('(or: npm run android)')}`);
    } else {
        console.log(`  ${green('3.')} ./dev.sh`);
    }
    console.log('');
    if (c.adminUi) {
        console.log(dim(`  Admin panel:  ${cyan(`http://localhost:${details.adminUiPort}`)}`));
    }
    if (c.server) {
        console.log(dim(`  Admin API:    ${cyan(`http://localhost:${details.apiPort}`)}`));
    }
    if (c.site) {
        console.log(dim(`  Site:         ${cyan(`http://localhost:${details.sitePort}`)}`));
    }
    if (c.mobile) {
        console.log(dim(`  Mobile:       cd mobile/${details.slug} && npm run ios | android`));
    }
    if (c.mobile && details.storeKit) {
        console.log(dim(`  Store kit:    mobile/${details.slug}/docs/ (listing, copy, screenshots) + CHANGELOG.md`));
    }
    if (!c.server) {
        console.log(dim(`  Grow later:   ${cyan('umpordez add server')} (also: admin, site, store)`));
    }
    console.log('');
    console.log(dim('  Happy hacking! - ') + cyan('youtube.com/ligeiro'));
    console.log('');
}

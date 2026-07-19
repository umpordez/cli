import inquirer from 'inquirer';
import chalk from 'chalk';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
    buildReplacements,
    APP_LANDING_SWAPS,
    SITE_VARIANT_DIR,
    includesForComponents,
    rootFilesForComponents,
    presetNameForComponents
} from './template-variables.mjs';
import { generateIcons } from './icons.mjs';
import { writeInitialManifest } from './update.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = path.join(__dirname, 'template');

// umpordez.com design tokens
const green = chalk.hex('#02e027');
const cyan = chalk.hex('#00fff9');
const red = chalk.hex('#ff3c00');
const dim = chalk.hex('#a0a0a0');

const BINARY_EXTENSIONS = new Set([
    '.png', '.jpg', '.jpeg', '.gif', '.ico', '.svg',
    '.woff', '.woff2', '.ttf', '.eot', '.otf',
    '.zip', '.tar', '.gz', '.br',
    '.pdf', '.mp3', '.mp4', '.webm', '.ogg',
]);

// A project is any combination of four components picked one-by-one
// at create time (see template-variables.mjs for the component →
// template-paths mapping shared with `umpordez update`). The CLI
// copies the whole template then scrubs what wasn't picked — keeps
// the template structure unconditional and the create-time logic
// dead simple.

function slugify(text) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

function toDbName(slug) {
    return slug.replace(/-/g, '_');
}

function toReverseDomain(domain) {
    // "minhaempresa.com.br" → "br.com.minhaempresa"
    const parts = domain.toLowerCase().split('.').filter(Boolean);
    return parts.reverse().join('.');
}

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
    if (mobile) {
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

    return { components, appLanding, authApple, authGoogle, iap };
}

async function promptProjectDetails() {
    console.log(green.bold('  Project Setup'));
    console.log(chalk.hex('#2c2c2c')('  ' + '─'.repeat(40)));
    console.log('');

    const {
        components, appLanding, authApple, authGoogle, iap
    } = await promptComponents();
    const preset = presetNameForComponents(components);

    const { name } = await inquirer.prompt([{
        type: 'input',
        name: 'name',
        message: 'Project name (e.g. "Minha Empresa"):',
        validate: (v) => v.trim() ? true : 'Project name is required',
    }]);

    const suggestedSlug = slugify(name);
    const suggestedDb = toDbName(suggestedSlug);

    const baseQuestions = [
        {
            type: 'input',
            name: 'slug',
            message: 'Project slug:',
            default: suggestedSlug,
            validate: (v) => /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(v) || v.length === 1 && /^[a-z0-9]$/.test(v)
                ? true
                : 'Slug must be lowercase alphanumeric with hyphens (no leading/trailing hyphens)',
        },
        {
            type: 'input',
            name: 'description',
            message: 'Short description:',
            default: '',
        },
        {
            type: 'input',
            name: 'domain',
            message: 'Domain (e.g. "minhaempresa.com.br"):',
            validate: (v) => v.trim() ? true : 'Domain is required',
        },
    ];

    const serverQuestions = !components.server ? [] : [
        {
            type: 'input',
            name: 'dbName',
            message: 'Database name:',
            default: suggestedDb,
            validate: (v) => /^[a-z_][a-z0-9_]*$/.test(v)
                ? true
                : 'Database name must be lowercase with underscores',
        },
        {
            type: 'input',
            name: 'adminEmail',
            message: 'Admin email:',
            default: 'admin@localhost.com',
            validate: (v) => v.includes('@') ? true : 'Must be a valid email',
        },
        {
            type: 'password',
            name: 'adminPassword',
            message: 'Admin password:',
            validate: (v) => v.length >= 6 ? true : 'Password must be at least 6 characters',
        },
        {
            type: 'input',
            name: 'apiPort',
            message: 'Admin API port:',
            default: '4000',
            validate: validatePort,
        },
        {
            type: 'input',
            name: 'siteApiPort',
            message: 'Site API port:',
            default: '4001',
            validate: validatePort,
        },
    ];

    const webUiQuestions = !components.adminUi ? [] : [
        {
            type: 'input',
            name: 'adminUiPort',
            message: 'Admin panel port:',
            default: '5173',
            validate: validatePort,
        },
    ];

    const siteQuestions = !components.site ? [] : [
        {
            type: 'input',
            name: 'sitePort',
            message: 'Public site port:',
            default: '3000',
            validate: validatePort,
        },
    ];

    const styleQuestions = [
        {
            type: 'input',
            name: 'outputDir',
            message: 'Output directory:',
            default: `./${suggestedSlug}`,
        },
        {
            type: 'input',
            name: 'primaryColor',
            message: 'Primary color (hex):',
            default: '#2563eb',
            validate: (v) => /^#?([0-9a-fA-F]{6})$/.test(v.trim())
                ? true
                : 'Must be a valid hex color (e.g. #2563eb)',
            filter: (v) => v.trim().startsWith('#') ? v.trim() : `#${v.trim()}`,
        },
        {
            type: 'select',
            name: 'defaultTheme',
            message: 'Default theme:',
            choices: [
                { name: 'Light', value: 'light' },
                { name: 'Dark', value: 'dark' },
                { name: 'System (follows OS preference)', value: 'system' },
            ],
            default: 'light',
        },
    ];

    const mobileQuestions = !components.mobile ? [] : [
        {
            type: 'input',
            name: 'iosBundleId',
            message: 'iOS bundle identifier:',
            default: ({ domain }) => `${toReverseDomain(domain || '')}.app`,
            validate: (v) => /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/i.test(v)
                ? true
                : 'Must be reverse-DNS (e.g. com.brand.app)',
        },
        {
            type: 'input',
            name: 'androidPackage',
            message: 'Android package:',
            default: ({ iosBundleId }) =>
                iosBundleId ? iosBundleId.replace(/\.app$/, '') : '',
            validate: (v) => /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i.test(v)
                ? true
                : 'Must be reverse-DNS using underscores (e.g. br.com.brand)',
        },
        {
            type: 'input',
            name: 'mobileScheme',
            message: 'Mobile URL scheme (deep links):',
            default: ({ slug }) => slug,
            validate: (v) => /^[a-z][a-z0-9-]*$/.test(v)
                ? true
                : 'Lowercase alphanumeric, dashes allowed',
        },
        {
            type: 'select',
            name: 'splashStyle',
            message: 'Splash screen:',
            choices: [
                { name: 'Instant show-up (recommended)', value: 'instant' },
                { name: 'Animated (glow + logo + pulse)', value: 'animated' },
            ],
            default: 'instant',
        },
    ];

    const answers = await inquirer.prompt([
        ...baseQuestions,
        ...serverQuestions,
        ...webUiQuestions,
        ...siteQuestions,
        ...styleQuestions,
        ...mobileQuestions,
    ]);

    return {
        preset,
        components,
        appLanding,
        authApple,
        authGoogle,
        iap,
        name: name.trim(),
        // Defaults for the parts the user didn't see — they're still
        // referenced by replacements (some unconditionally), so we fill
        // safe placeholders.
        dbName:        answers.dbName        ?? suggestedDb,
        adminEmail:    answers.adminEmail    ?? 'admin@localhost.com',
        adminPassword: answers.adminPassword ?? 'admin123',
        apiPort:       answers.apiPort       ?? '4000',
        siteApiPort:   answers.siteApiPort   ?? '4001',
        adminUiPort:   answers.adminUiPort   ?? '5173',
        sitePort:      answers.sitePort      ?? '3000',
        iosBundleId:    answers.iosBundleId
            ?? `${toReverseDomain(answers.domain)}.app`,
        androidPackage: answers.androidPackage
            ?? toReverseDomain(answers.domain),
        mobileScheme:   answers.mobileScheme ?? answers.slug,
        splashStyle:    answers.splashStyle  ?? 'instant',
        ...answers,
    };
}

function validatePort(v) {
    return /^\d+$/.test(v) && +v > 0 && +v < 65536
        ? true
        : 'Must be a valid port number';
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
async function confirmFilesystem(outputDir, components) {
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
        console.log(`  ${chalk.bold('Database:')}     ${details.dbName}`);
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
    if (c.mobile)  console.log(dim(`  ${green('>')} Mobile app (Expo + TS + auth + theme)`));
    if (c.mobile)  console.log(dim(`  ${green('>')} Store launch kit (listing, copy, changelog, screenshots)`));
    if (c.server)  console.log(dim(`  ${green('>')} PostgreSQL migrations + seed`));
    console.log('');
}

async function getAllFiles(dir) {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            files.push(...await getAllFiles(fullPath));
        } else {
            files.push(fullPath);
        }
    }

    return files;
}

function isBinaryFile(filePath) {
    return BINARY_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function replacePlaceholders(content, replacements) {
    let result = content;
    for (const [placeholder, value] of Object.entries(replacements)) {
        result = result.replaceAll(placeholder, value);
    }
    return result;
}

// Copies the parts of the template the preset asks for. We always
// recursively copy the whole template tree first then prune what the
// preset doesn't want — simpler than walking with a filter function and
// keeps the template layout flat in source.
// Top-level directories that ship with every preset regardless of
// what the user picked. Project-level config (Claude rules, editor
// config, git ignore) doesn't belong to any single sub-app.
const ALWAYS_KEEP = new Set(['.claude']);

// Top-level files kept for every preset (not tied to any sub-app).
// The gitignore ships under a dot-less name because npm strips any
// file literally named `.gitignore` from published tarballs — it is
// renamed back to `.gitignore` during the file-rename pass below.
const ALWAYS_KEEP_FILES = new Set(['gitignore', '.editorconfig']);

export async function copyTemplate(outputDir, components, appLanding) {
    const includes = includesForComponents(components);
    await fs.promises.cp(TEMPLATE_DIR, outputDir, { recursive: true });

    // Top-level dirs to keep
    const keep = new Set([...includes, ...ALWAYS_KEEP]);
    const entries = await fs.promises.readdir(outputDir, { withFileTypes: true });

    for (const entry of entries) {
        if (!entry.isDirectory()) {
            continue;
        }
        // Special-case ui/: keep only the requested children
        if (entry.name === 'ui') {
            const wantedChildren = includes
                .filter(p => p.startsWith('ui/'))
                .map(p => p.slice('ui/'.length));
            if (wantedChildren.length === 0) {
                await fs.promises.rm(
                    path.join(outputDir, 'ui'),
                    { recursive: true, force: true }
                );
                continue;
            }
            const uiEntries = await fs.promises.readdir(
                path.join(outputDir, 'ui'),
                { withFileTypes: true }
            );
            for (const uiEntry of uiEntries) {
                if (!wantedChildren.includes(uiEntry.name)) {
                    await fs.promises.rm(
                        path.join(outputDir, 'ui', uiEntry.name),
                        { recursive: true, force: true }
                    );
                }
            }
            continue;
        }
        if (!keep.has(entry.name)) {
            await fs.promises.rm(
                path.join(outputDir, entry.name),
                { recursive: true, force: true }
            );
        }
    }

    // Top-level files: drop dev.sh / seed.sh etc. when not relevant
    const allowedFiles = new Set(rootFilesForComponents(components));
    const rootEntries = await fs.promises.readdir(outputDir, {
        withFileTypes: true
    });
    for (const entry of rootEntries) {
        if (entry.isDirectory()) {
            continue;
        }
        if (!allowedFiles.has(entry.name)
            && !ALWAYS_KEEP_FILES.has(entry.name)) {
            await fs.promises.rm(path.join(outputDir, entry.name));
        }
    }

    // Landing-page variant swap. App-focused projects replace the SaaS
    // landing with the app-marketing one before placeholder replacement
    // runs (so the swapped files get their placeholders filled too). The
    // _variants staging dir is always removed — it never ships.
    if (appLanding) {
        for (const [variant, canonical] of APP_LANDING_SWAPS) {
            const from = path.join(outputDir, variant);
            const to = path.join(outputDir, canonical);
            if (fs.existsSync(from)) {
                await fs.promises.rm(to, { force: true });
                await fs.promises.rename(from, to);
            }
        }
    }
    await fs.promises.rm(
        path.join(outputDir, SITE_VARIANT_DIR),
        { recursive: true, force: true }
    );
}

export async function createProject() {
    const details = await promptProjectDetails();

    showSummary(details);

    const { confirm } = await inquirer.prompt([{
        type: 'confirm',
        name: 'confirm',
        message: 'Look good? Let\'s go!',
        default: true,
    }]);

    if (!confirm) {
        console.log(chalk.yellow('Aborted. No files were created.'));
        return;
    }

    const outputDir = path.resolve(details.outputDir);

    if (!await confirmFilesystem(outputDir, details.components)) {
        console.log(chalk.yellow('Aborted. No files were created.'));
        return;
    }

    if (fs.existsSync(outputDir)) {
        const { overwrite } = await inquirer.prompt([{
            type: 'confirm',
            name: 'overwrite',
            message: `Directory ${outputDir} already exists. Continue anyway?`,
            default: false,
        }]);

        if (!overwrite) {
            console.log(chalk.yellow('Aborted.'));
            return;
        }
    }

    const replacements = buildReplacements(details);
    // Lift the random secrets into details so the manifest persists
    // them — otherwise `umpordez update` would mint fresh ones and
    // overwrite working .env values on every run.
    details.contentSecret = replacements['{{CONTENT_SECRET}}'];
    details.jwtTokenSecret = replacements['{{JWT_TOKEN_SECRET}}'];

    console.log('');

    // [1/5] Copy template (component-aware pruning)
    console.log(green('[1/5]') + ' Copying template files...');
    await copyTemplate(
        outputDir, details.components, details.appLanding
    );

    // [2/5] Replace placeholders
    const files = await getAllFiles(outputDir);
    let replacedCount = 0;

    for (const filePath of files) {
        if (isBinaryFile(filePath)) {
            continue;
        }

        const content = await fs.promises.readFile(filePath, 'utf-8');
        const replaced = replacePlaceholders(content, replacements);

        if (replaced !== content) {
            await fs.promises.writeFile(filePath, replaced, 'utf-8');
            replacedCount++;
        }
    }

    console.log(green('[2/5]') + ` Replacing placeholders... ${dim(`(${replacedCount} files updated)`)}`);

    // [3/5] Rename files (path-name placeholders)
    const allEntries = await getAllFiles(outputDir);
    for (const filePath of allEntries) {
        const dir = path.dirname(filePath);
        const basename = path.basename(filePath);

        if (basename.includes('{{PROJECT_SLUG}}')) {
            const newName = basename.replaceAll('{{PROJECT_SLUG}}', details.slug);
            const newPath = path.join(dir, newName);
            await fs.promises.rename(filePath, newPath);
        }

        // Restore the dot on gitignore files. They ship dot-less because
        // npm strips any file named `.gitignore` from published packages.
        if (basename === 'gitignore') {
            await fs.promises.rename(filePath, path.join(dir, '.gitignore'));
        }
    }

    // Path-segment renames (e.g. mobile/{{PROJECT_SLUG}}/)
    await renameDirs(outputDir, details.slug);

    console.log(green('[3/5]') + ' Renaming template files...');

    // [4/6] Generate branded icons (mobile only). The template ships
    // NO icon PNGs — they're produced fresh per project from the
    // primary color + first letter of the project name. A failure
    // here is fatal (without these files, expo prebuild + the app
    // splash both break), so we surface the error instead of swallowing.
    if (details.components.mobile) {
        const mobileAssets = path.join(
            outputDir, 'mobile', details.slug, 'assets'
        );
        await generateIcons({
            outDir: mobileAssets,
            primaryColor: details.primaryColor,
            letter: details.name.charAt(0).toUpperCase()
        });
        console.log(
            green('[4/6]')
            + ' Generating branded icons...'
            + dim(' (icon, splash, favicon, store)')
        );
    } else {
        console.log(green('[4/6]') + dim(' Skipping icons (no mobile)'));
    }

    // [5/6] Make scripts executable
    const scripts = [
        'dev.sh',
        'install.sh',
        'seed.sh',
        'server/knex.sh',
    ];
    if (details.components.mobile) {
        scripts.push(
            'scripts/bump-version.sh',
            'scripts/clean-appledouble.sh',
            'scripts/prebuild.sh',
            'scripts/run-ios.sh',
            'scripts/release-android.sh',
            'scripts/generate-icons.sh',
            'scripts/install-native.sh',
            'scripts/appstore-resize.sh',
            'scripts/screenshots-capture.sh'
        );
    }
    if (details.components.server) {
        scripts.push('misc/build-local.sh');
    }

    for (const script of scripts) {
        const scriptPath = path.join(outputDir, script);
        if (fs.existsSync(scriptPath)) {
            await fs.promises.chmod(scriptPath, 0o755);
        }
    }

    console.log(green('[5/6]') + ' Making scripts executable...');

    // [6/6] Manifest + git init
    // Manifest captures sha256 of every file as it was generated +
    // the user's prompt answers. `umpordez update <path>` reads it
    // to know which files are user-edited vs untouched.
    await writeInitialManifest({
        projectDir: outputDir,
        preset: details.preset,
        details
    });

    execSync('git init', { cwd: outputDir, stdio: 'ignore' });
    console.log(green('[6/6]') + ' Manifest + git init...');

    // Done!
    console.log('');
    console.log(green.bold(`  ✓ "${details.name}" created successfully!`));
    console.log('');
    showNextSteps(details);
}

// Recursively rename any directory whose basename contains
// {{PROJECT_SLUG}}. Walks bottom-up so renames don't invalidate the
// queue.
async function renameDirs(root, slug) {
    const stack = [];
    async function walk(dir) {
        const entries = await fs.promises.readdir(dir, {
            withFileTypes: true,
        });
        for (const entry of entries) {
            if (!entry.isDirectory()) {
                continue;
            }
            const fullPath = path.join(dir, entry.name);
            await walk(fullPath);
            stack.push(fullPath);
        }
    }
    await walk(root);
    for (const dirPath of stack) {
        const basename = path.basename(dirPath);
        if (basename.includes('{{PROJECT_SLUG}}')) {
            const newPath = path.join(
                path.dirname(dirPath),
                basename.replaceAll('{{PROJECT_SLUG}}', slug)
            );
            await fs.promises.rename(dirPath, newPath);
        }
    }
}

function showNextSteps(details) {
    const c = details.components;
    console.log(chalk.bold('  Next steps:'));
    console.log(`  ${green('1.')} cd ${details.outputDir}`);
    if (c.server) {
        console.log(`  ${green('2.')} ./install.sh`);
        console.log(`  ${green('3.')} ./seed.sh`);
        console.log(`  ${green('4.')} ./dev.sh`);
    } else {
        // No DB to seed, but install.sh + dev.sh still orchestrate the
        // site + mobile (they guard on directory existence).
        console.log(`  ${green('2.')} ./install.sh`);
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
        console.log(dim(`  Mobile:       cd mobile/${details.slug} && npm run ios | android | web`));
        console.log(dim(`  Store kit:    mobile/${details.slug}/docs/ (listing, copy, screenshots) + CHANGELOG.md`));
    }
    console.log('');
    console.log(dim('  Happy hacking! - ') + cyan('youtube.com/ligeiro'));
    console.log('');
}

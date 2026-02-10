import inquirer from 'inquirer';
import chalk from 'chalk';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildReplacements } from './template-variables.mjs';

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

function slugify(text) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

function toDbName(slug) {
    return slug.replace(/-/g, '_');
}

async function promptProjectDetails() {
    console.log(green.bold('  Project Setup'));
    console.log(chalk.hex('#2c2c2c')('  ' + '\u2500'.repeat(40)));
    console.log('');

    const { name } = await inquirer.prompt([{
        type: 'input',
        name: 'name',
        message: 'Project name (e.g. "Minha Empresa"):',
        validate: (v) => v.trim() ? true : 'Project name is required',
    }]);

    const suggestedSlug = slugify(name);
    const suggestedDb = toDbName(suggestedSlug);

    const answers = await inquirer.prompt([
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
            name: 'outputDir',
            message: 'Output directory:',
            default: `./${suggestedSlug}`,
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
            validate: (v) => /^\d+$/.test(v) && +v > 0 && +v < 65536
                ? true
                : 'Must be a valid port number',
        },
        {
            type: 'input',
            name: 'siteApiPort',
            message: 'Site API port:',
            default: '4001',
            validate: (v) => /^\d+$/.test(v) && +v > 0 && +v < 65536
                ? true
                : 'Must be a valid port number',
        },
        {
            type: 'input',
            name: 'adminUiPort',
            message: 'Admin panel port:',
            default: '5173',
            validate: (v) => /^\d+$/.test(v) && +v > 0 && +v < 65536
                ? true
                : 'Must be a valid port number',
        },
        {
            type: 'input',
            name: 'sitePort',
            message: 'Public site port:',
            default: '3000',
            validate: (v) => /^\d+$/.test(v) && +v > 0 && +v < 65536
                ? true
                : 'Must be a valid port number',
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
            type: 'list',
            name: 'defaultTheme',
            message: 'Default theme:',
            choices: [
                { name: 'Light', value: 'light' },
                { name: 'Dark', value: 'dark' },
                { name: 'System (follows OS preference)', value: 'system' },
            ],
            default: 'light',
        },
    ]);

    return { name: name.trim(), ...answers };
}

function showSummary(details) {
    console.log('');
    console.log(green.bold('  Project Summary'));
    console.log(chalk.hex('#2c2c2c')('  ' + '\u2500'.repeat(40)));
    console.log('');
    console.log(`  ${chalk.bold('Name:')}         ${cyan(details.name)}`);
    console.log(`  ${chalk.bold('Slug:')}         ${details.slug}`);
    console.log(`  ${chalk.bold('Description:')}  ${details.description || dim('(none)')}`);
    console.log(`  ${chalk.bold('Domain:')}       ${cyan(details.domain)}`);
    console.log(`  ${chalk.bold('Database:')}     ${details.dbName}`);
    console.log(`  ${chalk.bold('Output:')}       ${details.outputDir}`);
    console.log(`  ${chalk.bold('Admin:')}        ${details.adminEmail}`);
    console.log(`  ${chalk.bold('Ports:')}        API ${cyan(details.apiPort)} | Site API ${cyan(details.siteApiPort)} | Admin ${cyan(details.adminUiPort)} | Site ${cyan(details.sitePort)}`);
    console.log(`  ${chalk.bold('Color:')}        ${chalk.hex(details.primaryColor)('\u2588\u2588')} ${details.primaryColor}`);
    console.log(`  ${chalk.bold('Theme:')}        ${details.defaultTheme}`);
    console.log('');
    console.log(dim('  What gets generated:'));
    console.log(dim(`  ${green('>')} Admin API (Express + TypeScript)`));
    console.log(dim(`  ${green('>')} Site API (Express + TypeScript)`));
    console.log(dim(`  ${green('>')} React admin panel (Vite + shadcn/ui)`));
    console.log(dim(`  ${green('>')} Public site (EJS + Tailwind)`));
    console.log(dim(`  ${green('>')} PostgreSQL migrations + seed`));
    console.log(dim(`  ${green('>')} S3 file uploads`));
    console.log(dim(`  ${green('>')} Console task runner`));
    console.log(dim(`  ${green('>')} Production build system`));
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

    console.log('');

    // [1/5] Copy template
    console.log(green('[1/5]') + ' Copying template files...');
    await fs.promises.cp(TEMPLATE_DIR, outputDir, { recursive: true });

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

    // [3/5] Rename files
    const allEntries = await getAllFiles(outputDir);
    for (const filePath of allEntries) {
        const dir = path.dirname(filePath);
        const basename = path.basename(filePath);

        if (basename.includes('{{PROJECT_SLUG}}')) {
            const newName = basename.replaceAll('{{PROJECT_SLUG}}', details.slug);
            const newPath = path.join(dir, newName);
            await fs.promises.rename(filePath, newPath);
        }
    }

    console.log(green('[3/5]') + ' Renaming template files...');

    // [4/5] Make scripts executable
    const scripts = [
        'dev.sh',
        'install.sh',
        'seed.sh',
        'server/knex.sh',
    ];

    for (const script of scripts) {
        const scriptPath = path.join(outputDir, script);
        if (fs.existsSync(scriptPath)) {
            await fs.promises.chmod(scriptPath, 0o755);
        }
    }

    console.log(green('[4/5]') + ' Making scripts executable...');

    // [5/5] Git init
    execSync('git init', { cwd: outputDir, stdio: 'ignore' });
    console.log(green('[5/5]') + ' Initializing git repository...');

    // Done!
    console.log('');
    console.log(green.bold(`  \u2713 "${details.name}" created successfully!`));
    console.log('');
    console.log(chalk.bold('  Next steps:'));
    console.log(`  ${green('1.')} cd ${details.outputDir}`);
    console.log(`  ${green('2.')} ./install.sh`);
    console.log(`  ${green('3.')} ./seed.sh`);
    console.log(`  ${green('4.')} ./dev.sh`);
    console.log('');
    console.log(dim(`  Admin panel:  ${cyan(`http://localhost:${details.adminUiPort}`)}`));
    console.log(dim(`  Admin API:    ${cyan(`http://localhost:${details.apiPort}`)}`));
    console.log(dim(`  Site:         ${cyan(`http://localhost:${details.sitePort}`)}`));
    console.log('');
    console.log(dim('  Happy hacking! - ') + cyan('youtube.com/ligeiro'));
    console.log('');
}

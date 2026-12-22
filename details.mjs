/**
 * Project details: presets, defaults and validation.
 *
 * Everything the CLI needs to know about a project derives from a
 * handful of explicit answers. resolveDetails() fills in the rest, so
 * the interactive flow, the flags, `umpordez add` and the tests all
 * share the same defaults.
 */

import { DEFAULT_LOCALES, LANGUAGES, parseLocales } from './languages.mjs';
import {
    componentsForPreset,
    presetNameForComponents
} from './template-variables.mjs';

// The first question of `umpordez create`, smallest project first.
export const PRESETS = {
    local: {
        label: 'Local app — just mobile, data in SQLite on the device',
        details: {
            components: { server: false, adminUi: false,
                          site: false, mobile: true },
            mobileStarter: 'local',
            storeKit: false
        }
    },
    'local-web': {
        label: 'Local web — UI over your PostgreSQL, opens with one command',
        details: {
            components: { server: false, adminUi: false, site: false,
                          mobile: false, localWeb: true }
        }
    },
    'mobile-api': {
        label: 'Mobile + API — app, Express and your local PostgreSQL',
        details: {
            components: componentsForPreset('mobile-and-server'),
            authApple: false,
            authGoogle: false,
            iap: false,
            storeKit: false
        }
    },
    web: {
        label: 'Web SaaS — API, admin webapp and public site',
        details: { components: componentsForPreset('web-only') }
    },
    saas: {
        label: 'Full SaaS — everything above, store kit included',
        details: { components: componentsForPreset('everything') }
    },
    mcp: {
        label: 'MCP server — tools for AI apps, over stdio and HTTP',
        details: {
            components: { server: false, adminUi: false, site: false,
                          mobile: false, mcp: true }
        }
    }
};

export function isMcpOnly(c) {
    return !!c.mcp && !c.server && !c.adminUi && !c.site && !c.mobile;
}

export function slugify(text) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

// "minhaempresa.com.br" → "br.com.minhaempresa". Segments are made
// valid for both stores: Android rejects dashes and leading digits.
function toAppId(domain) {
    return domain
        .toLowerCase()
        .split('.')
        .map(s => s.replace(/[^a-z0-9]/g, ''))
        .filter(Boolean)
        .reverse()
        .map(s => /^\d/.test(s) ? `app${s}` : s)
        .join('.');
}

/**
 * Fill every detail the user didn't answer.
 *
 * @param {object} answers - needs at least `name` and `components`
 */
export function resolveDetails(answers) {
    const given = Object.fromEntries(
        Object.entries(answers).filter(([, v]) => v !== undefined)
    );
    const components = given.components;
    const slug = given.slug ?? (slugify(given.name) || 'app');
    const domain = given.domain ?? `${slug}.local`;
    const appId = toAppId(domain);
    const local = given.mobileStarter === 'local';
    const webPort = given.webPort ?? '5858';

    return {
        mobileStarter: 'full',
        // An app with no admin webapp to sign up into gets the
        // store-buttons landing.
        appLanding: components.site && components.mobile
            && !components.adminUi,
        authApple: true,
        authGoogle: true,
        iap: true,
        storeKit: true,
        description: '',
        dbName: slug.replace(/-/g, '_').replace(/^(?=\d)/, 'db_'),
        dbUser: 'postgres',
        dbPassword: 'postgres',
        adminEmail: 'admin@localhost.com',
        adminPassword: 'admin123',
        apiPort: '4000',
        siteApiPort: '4001',
        adminUiPort: '5173',
        sitePort: '3000',
        webPort,
        // The next one, or the one before when there is no next.
        workerPort: String(+webPort + (+webPort < 65535 ? 1 : -1)),
        // After the worker's, on the same side of the port.
        mcpPort: String(+webPort + (+webPort < 65535 ? 2 : -2)),
        // Production: who runs the services, with which node, and
        // where the builds are pulled from. They go into the systemd
        // units and scripts/setup.sh as they are.
        serverUser: 'ubuntu',
        nodePath: '/usr/bin/node',
        buildsRepo: '',
        // The ports the services listen on in production. Empty: the
        // development one. A shared box wants its own (3000 and 4000
        // are every other project's too).
        prodSitePort: '',
        prodApiPort: '',
        prodSiteApiPort: '',
        outputDir: `./${slug}`,
        defaultTheme: 'light',
        iosBundleId: `${appId}.app`,
        androidPackage: appId,
        mobileScheme: slug.replace(/^(?=\d)/, 'app-'),
        splashStyle: 'instant',
        ...given,
        // Nothing to sign in to or validate a receipt with.
        ...(local && { authApple: false, authGoogle: false, iap: false }),
        slug,
        domain,
        // A second process, only for the local web app.
        worker: !!given.worker && !!components.localWeb,
        // The app for the person's AI app, only there too.
        mcp: !!given.mcp && !!components.localWeb,
        // The first one is the default language.
        locales: parseLocales(given.locales ?? DEFAULT_LOCALES),
        primaryColor: given.primaryColor?.replace(/^#?/, '#')
            ?? '#2563eb'
    };
}

/** Flag of `umpordez create` / key of `umpordez set` → detail. */
export const FLAGS = {
    name: 'name',
    slug: 'slug',
    description: 'description',
    domain: 'domain',
    languages: 'locales',
    out: 'outputDir',
    color: 'primaryColor',
    theme: 'defaultTheme',
    'bundle-id': 'iosBundleId',
    'android-package': 'androidPackage',
    scheme: 'mobileScheme',
    'db-name': 'dbName',
    'db-user': 'dbUser',
    'db-password': 'dbPassword',
    'admin-email': 'adminEmail',
    'admin-password': 'adminPassword',
    'api-port': 'apiPort',
    'site-api-port': 'siteApiPort',
    'admin-port': 'adminUiPort',
    'site-port': 'sitePort',
    port: 'webPort',
    'worker-port': 'workerPort',
    'mcp-port': 'mcpPort',
    'server-user': 'serverUser',
    'node-path': 'nodePath',
    'builds-repo': 'buildsRepo',
    'prod-site-port': 'prodSitePort',
    'prod-api-port': 'prodApiPort',
    'prod-site-api-port': 'prodSiteApiPort',
};

/** Label stored in the manifest (informational for new projects). */
export function presetName(details) {
    if (details.components.localWeb) {
        return 'local-web';
    }
    if (isMcpOnly(details.components)) {
        return 'mcp';
    }
    return details.mobileStarter === 'local'
        ? 'local'
        : presetNameForComponents(details.components);
}

const matches = (regex, message) => v => regex.test(v) ? true : message;

// Goes straight into TS strings, JSON and shell scripts.
const plainText = v => /["'`\\$]/.test(v)
    ? 'Quotes, backslashes and $ are not supported here'
    : true;

const port = v => /^\d+$/.test(v) && +v > 0 && +v < 65536
    ? true
    : 'Must be a valid port number';

/** One validator per answer — shared by the prompts and the flags. */
export const VALIDATORS = {
    name: v => v.trim() ? plainText(v) : 'Project name is required',
    description: plainText,
    slug: matches(
        /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/,
        'Slug must be lowercase alphanumeric with hyphens '
        + '(no leading/trailing hyphens)'
    ),
    domain: matches(
        /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i,
        'Must be a domain like minhaempresa.com.br'
    ),
    locales: v => {
        const codes = parseLocales(v);
        return codes.length && codes.every(c => Object.hasOwn(LANGUAGES, c))
            ? true
            : `Pick from: ${Object.keys(LANGUAGES).join(', ')}`;
    },
    outputDir: v => v.trim() ? true : 'Output directory is required',
    primaryColor: matches(
        /^#?[0-9a-f]{6}$/i, 'Must be a hex color (e.g. #2563eb)'
    ),
    defaultTheme: matches(
        /^(light|dark|system)$/, 'Must be light, dark or system'
    ),
    dbName: matches(
        /^[a-z_][a-z0-9_]*$/,
        'Database name must be lowercase with underscores'
    ),
    dbUser: matches(/^[\w.-]+$/, 'Must be a PostgreSQL role name'),
    dbPassword: plainText,
    adminEmail: matches(/^[^\s@'"]+@[^\s@'"]+$/, 'Must be a valid email'),
    adminPassword: v => v.length >= 6
        ? plainText(v)
        : 'Password must be at least 6 characters',
    apiPort: port,
    siteApiPort: port,
    adminUiPort: port,
    sitePort: port,
    webPort: port,
    workerPort: port,
    mcpPort: port,
    prodSitePort: v => v === '' ? true : port(v),
    prodApiPort: v => v === '' ? true : port(v),
    prodSiteApiPort: v => v === '' ? true : port(v),
    serverUser: matches(
        /^[a-z_][a-z0-9_-]*$/, 'Must be a Linux user name (e.g. ubuntu)'
    ),
    nodePath: matches(
        /^\/[\w.\/-]*\/node$/,
        'Must be the full path of node (e.g. /usr/bin/node)'
    ),
    buildsRepo: matches(
        /^[\w.@:\/~+-]*$/,
        'Must be a git URL (e.g. git@github.com:me/app-builds.git)'
    ),
    iosBundleId: matches(
        /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/i,
        'Must be reverse-DNS (e.g. com.brand.app)'
    ),
    androidPackage: matches(
        /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i,
        'Must be reverse-DNS using underscores (e.g. br.com.brand)'
    ),
    mobileScheme: matches(
        /^[a-z][a-z0-9-]*$/, 'Lowercase alphanumeric, dashes allowed'
    )
};

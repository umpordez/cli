import { DEFAULT_LOCALES, LANGUAGES, parseLocales } from './languages.mjs';
import { STYLES } from '../brand/styles.mjs';
import { GLYPH_NAMES } from '../brand/marks.mjs';
import {
    componentsForPreset,
    presetNameForComponents
} from './template-variables.mjs';
import { asHexColor, withoutAccents } from './text.mjs';

export const APP_OPTIONS = {
    apple: 'authApple',
    google: 'authGoogle',
    iap: 'iap'
};

export const PRESETS = {
    local: {
        label: 'Local app: just mobile, data in SQLite on the device',
        details: {
            components: { server: false, adminUi: false,
                          site: false, mobile: true },
            mobileStarter: 'local',
            storeKit: false
        }
    },
    'local-web': {
        label: 'Local web: UI over your PostgreSQL, opens with one command',
        details: {
            components: { server: false, adminUi: false, site: false,
                          mobile: false, localWeb: true }
        }
    },
    'mobile-api': {
        label: 'Mobile + API: app, Express and your local PostgreSQL',
        details: {
            components: componentsForPreset('mobile-and-server'),
            authApple: false,
            authGoogle: false,
            iap: false,
            storeKit: false
        }
    },
    web: {
        label: 'Web SaaS: API, admin webapp and public site',
        details: { components: componentsForPreset('web-only') }
    },
    saas: {
        label: 'Full SaaS: everything above, store kit included',
        details: { components: componentsForPreset('everything') }
    },
    mcp: {
        label: 'MCP server: tools for AI apps, over stdio and HTTP',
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
    return withoutAccents(text.toLowerCase())
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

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
        appLanding: components.site && components.mobile
            && !components.adminUi,
        authApple: true,
        authGoogle: true,
        iap: true,
        storeKit: true,
        description: '',
        dbName: slug.replaceAll('-', '_').replace(/^(?=\d)/, 'db_'),
        dbUser: 'postgres',
        adminEmail: 'admin@localhost.com',
        apiPort: '4000',
        siteApiPort: '4001',
        adminUiPort: '5173',
        sitePort: '3000',
        webPort,
        workerPort: String(+webPort + (+webPort < 65535 ? 1 : -1)),
        mcpPort: String(+webPort + (+webPort < 65535 ? 2 : -2)),
        serverUser: 'ubuntu',
        nodePath: '/usr/bin/node',
        buildsRepo: '',
        buildsDir: '../builds',
        prodSitePort: '',
        prodApiPort: '',
        prodSiteApiPort: '',
        prodMcpPort: '',
        outputDir: `./${slug}`,
        defaultTheme: 'system',
        iosBundleId: `${appId}.app`,
        androidPackage: appId,
        mobileScheme: slug.replace(/^(?=\d)/, 'app-'),
        splashStyle: 'instant',
        brandStyle: 'monogram',
        brandMark: '',
        ...given,
        ...(local && { authApple: false, authGoogle: false, iap: false }),
        slug,
        domain,
        worker: !!given.worker && !!components.localWeb,
        mcp: !!given.mcp && !!components.localWeb,
        locales: parseLocales(given.locales ?? DEFAULT_LOCALES),
        primaryColor: asHexColor(given.primaryColor ?? '2563eb')
    };
}

export const FLAGS = {
    name: 'name',
    slug: 'slug',
    description: 'description',
    domain: 'domain',
    languages: 'locales',
    out: 'outputDir',
    color: 'primaryColor',
    brand: 'brandStyle',
    mark: 'brandMark',
    theme: 'defaultTheme',
    'bundle-id': 'iosBundleId',
    'android-package': 'androidPackage',
    scheme: 'mobileScheme',
    'db-name': 'dbName',
    'db-user': 'dbUser',
    'admin-email': 'adminEmail',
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
    'builds-dir': 'buildsDir',
    'prod-site-port': 'prodSitePort',
    'prod-api-port': 'prodApiPort',
    'prod-site-api-port': 'prodSiteApiPort',
    'prod-mcp-port': 'prodMcpPort',
};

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

const plainText = v => /["'`\\$]/.test(v)
    ? 'Quotes, backslashes and $ are not supported here'
    : true;

const port = v => /^\d+$/.test(v) && +v > 0 && +v < 65536
    ? true
    : 'Must be a valid port number';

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
        'Must be a domain like mycompany.com'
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
    brandStyle: v => STYLES.includes(v)
        ? true
        : `Pick from: ${STYLES.join(', ')}`,
    brandMark: v => v === '' || GLYPH_NAMES.includes(v)
        || /^[\p{L}\p{N}]{1,3}$/u.test(v)
        ? true
        : `Up to 3 letters, or one of: ${GLYPH_NAMES.join(', ')}`,
    defaultTheme: matches(
        /^(light|dark|system)$/, 'Must be light, dark or system'
    ),
    dbName: matches(
        /^[a-z_][a-z0-9_]*$/,
        'Database name must be lowercase with underscores'
    ),
    dbUser: matches(/^[\w.-]+$/, 'Must be a PostgreSQL role name'),
    adminEmail: matches(/^[^\s@'"]+@[^\s@'"]+$/, 'Must be a valid email'),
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
    prodMcpPort: v => v === '' ? true : port(v),
    serverUser: matches(
        /^[a-z_][a-z0-9_-]*$/, 'Must be a Linux user name (e.g. ubuntu)'
    ),
    nodePath: matches(
        /^\/[\w.\/-]*\/node$/,
        'Must be the full path of node (e.g. /usr/bin/node)'
    ),
    buildsRepo: matches(
        /^(?!https?:\/\/[^\/]*@)[\w.@:\/~+-]*$/,
        'Must be a git URL, with no password or token in it '
        + '(e.g. git@github.com:me/app-builds.git)'
    ),
    buildsDir: matches(
        /^(?![\/~-])[\w.\/ -]+$/,
        'Must be a path from the project (e.g. ../builds)'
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

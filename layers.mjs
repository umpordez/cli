import fs from 'node:fs';
import { LANGUAGES } from './languages.mjs';
import { STORE_DOC } from './template-variables.mjs';

const MOBILE = 'mobile/{{PROJECT_SLUG}}';
const PLAY_LISTING = `${MOBILE}/fastlane/metadata/android`;

export function isLocalApp(details) {
    return !!details.components.mobile
        && details.mobileStarter === 'local';
}

export function isLocalWeb(details) {
    return !!details.components.localWeb;
}

export function hasWorker(details) {
    return isLocalWeb(details) && !!details.worker;
}

export function hasMcp(details) {
    return isLocalWeb(details) && !!details.mcp;
}

export function hasMcpServer(details) {
    return !isLocalWeb(details) && !!details.components.mcp;
}

export function hasMcpApp(details) {
    return hasMcpServer(details) && !!details.components.server;
}

export function hasDeploy(details) {
    const c = details.components;
    return !isLocalWeb(details)
        && !!(c.server || c.adminUi || c.site || c.mcp);
}

export function docFlags(details) {
    const c = details.components;
    return {
        server: !!c.server,
        admin: !!c.adminUi,
        site: !!c.site,
        mobile: !!c.mobile,
        deploy: hasDeploy(details),
        localWeb: isLocalWeb(details),
        worker: hasWorker(details),
        mcp: hasMcp(details),
        mcpServer: hasMcpServer(details),
        mcpOnly: hasMcpServer(details) && !c.server && !c.adminUi
            && !c.site && !c.mobile,
        localApp: isLocalApp(details),
        fullApp: !!c.mobile && !isLocalApp(details),
        apple: details.authApple !== false,
        google: details.authGoogle !== false,
        iap: details.iap !== false,
        storeKit: hasStoreKit(details),
        brand: hasBrand(c),
        templateSource: false
    };
}

function hasStoreKit(details) {
    return !!details.components.mobile && details.storeKit !== false;
}

const UNITS = 'misc/systemd/{{PROJECT_SLUG}}';
const DEPLOY_SCRIPTS = ['setup.sh', 'nginx.sh', 'cert.sh', 'deploy.sh'];
const DEPLOY_KIT = [
    'misc',
    ...DEPLOY_SCRIPTS.map(name => `scripts/${name}`)
];
const SERVER_UNITS = [`${UNITS}-api.service`, `${UNITS}-site-api.service`];
const SITE_UNITS = [`${UNITS}-site.service`];
const MCP_UNITS = [`${UNITS}-mcp.service`];
const BRAND_SCRIPT = 'brand.sh';
const hasBrand = c => !!(c.mobile || c.site || c.adminUi);
const GITHUB_RELEASE_SCRIPT = 'github-release.mjs';
const MOBILE_SCRIPTS = fs
    .readdirSync(new URL('./template/scripts', import.meta.url))
    .filter(name => ![
        ...DEPLOY_SCRIPTS, BRAND_SCRIPT, GITHUB_RELEASE_SCRIPT
    ].includes(name))
    .map(name => `scripts/${name}`);

const MCP_RUNTIME_DIR = 'server/apps/mcp/runtime';
export const MCP_RUNTIME = [
    'server.ts', 'http.ts', 'tool.ts', 'call-name.ts', 'stdio.ts',
    ...[
        'access', 'command', 'door', 'files', 'openai', 'page', 'ssh', 'way'
    ].map(name => `tunnel/${name}.ts`)
];
const MCP_SDK = ['server', 'node'].map(name => `@modelcontextprotocol/${name}`);
const MCP_CLIENT = '@modelcontextprotocol/client';
const MCP_ONLY = 'server-mcp-only';
const MCP_PACKAGE = JSON.parse(fs.readFileSync(new URL(
    `./template/_layers/${MCP_ONLY}/server/package.json`, import.meta.url
), 'utf8'));
export const SHARED_CORE = [
    'dirname.ts',
    ...['logger', 'redact', 'request-log', 'package', 'state-dir']
        .map(name => `core/${name}.ts`)
];
const MCP_ONLY_KEEPS = [
    'server/.prettierrc',
    'server/eslint.config.js',
    'server/core/env.ts',
    ...SHARED_CORE.map(name => `server/${name}`),
    ...[...MCP_RUNTIME, 'errors.ts', 'terminal.ts']
        .map(name => `${MCP_RUNTIME_DIR}/${name}`),
    'server/tests/core/redact.test.ts',
    'server/tests/mcp/tunnel.test.ts'
];

const withMcp = (dependencies, names) => Object.fromEntries([
    ...Object.entries(dependencies),
    ...names.map(name => [name, MCP_PACKAGE.dependencies[name]])
].sort(([a], [b]) => a.localeCompare(b)));

const MCP_APP = [
    'server/apps/mcp',
    'server/apps/api/routes/mcp-tokens.ts',
    'server/console/tasks/mcp-token.ts',
    'server/core/models/mcp-token.ts',
    'server/migrations/20261223000002_mcp-tokens.ts',
    'server/tests/mcp',
    'ui/admin/src/hooks/queries/use-mcp-tokens.ts',
    'ui/admin/src/pages/user/mcp-tokens.tsx'
];
const MCP_SCRIPTS = {
    'dev:mcp': 'tsx watch apps/mcp/app.ts',
    'mcp:tunnel': 'tsx apps/mcp/tunnel.ts'
};
const QUIET = "NODE_OPTIONS='--disable-warning=ExperimentalWarning'";

function withMcpScripts(scripts) {
    const entries = Object.entries(scripts);
    const at = entries.findIndex(([name]) => name === 'build');
    return Object.fromEntries([
        ...entries.slice(0, at),
        ...Object.entries(MCP_SCRIPTS)
            .map(([name, command]) => [name, `${QUIET} ${command}`]),
        ...entries.slice(at)
    ]);
}

export const SKILLS_DIR = '.agents/skills';
const PIECE_SKILLS = {
    'server-feature': 'server',
    'mcp-tool': 'mcpServer',
    'admin-page': 'admin',
    'site-page': 'site',
    'mobile-screen': 'mobile',
    production: 'deploy'
};

export const LAYERS = [
    {
        name: 'skills',
        when: () => true,
        exclude: details => {
            const flags = docFlags(details);
            return Object.entries(PIECE_SKILLS)
                .filter(([, flag]) => !flags[flag])
                .map(([name]) => `${SKILLS_DIR}/${name}`);
        }
    },
    {
        name: 'deploy-kit',
        when: () => true,
        exclude: details => [
            ...(hasDeploy(details) ? [] : DEPLOY_KIT),
            ...(details.components.server ? [] : SERVER_UNITS),
            ...(details.components.site ? [] : SITE_UNITS),
            ...(hasMcpServer(details) ? [] : MCP_UNITS),
            ...(details.components.mobile ? [] : MOBILE_SCRIPTS),
            ...(hasBrand(details.components)
                ? []
                : [`scripts/${BRAND_SCRIPT}`])
        ]
    },
    {
        name: 'local-web',
        when: isLocalWeb,
        reuse: [{
            from: 'scripts',
            to: 'scripts',
            paths: [GITHUB_RELEASE_SCRIPT]
        }, {
            from: 'server',
            to: 'server',
            paths: SHARED_CORE
        }, {
            from: 'ui/admin',
            to: 'web',
            paths: [
                'index.html',
                'public/theme.js',
                'src/main.tsx',
                'src/index.css',
                'src/vite-env.d.ts',
                'src/i18n/index.ts',
                'src/lib/query-client.ts',
                'src/lib/utils.ts',
                'src/hooks/use-confirm.tsx',
                'src/hooks/use-paged-search.ts',
                'src/components/data-table.tsx',
                'src/components/field.tsx',
                'src/components/language-menu.tsx',
                'src/components/theme-provider.tsx',
                'src/components/theme-toggle.tsx',
                ...[
                    'button', 'dialog', 'dropdown-menu', 'input',
                    'label', 'skeleton', 'sonner', 'textarea'
                ].map(name => `src/components/ui/${name}.tsx`)
            ]
        }]
    },
    {
        name: 'local-web-worker',
        when: hasWorker
    },
    {
        name: 'local-web-mcp',
        when: hasMcp,
        reuse: {
            from: MCP_RUNTIME_DIR,
            to: MCP_RUNTIME_DIR,
            paths: MCP_RUNTIME
        },
        patch: {
            'tsconfig.json': json => {
                json.compilerOptions.paths['#mcp/*'] = ['./server/apps/mcp/*'];
            },
            'package.json': json => {
                json.imports['#mcp/*'] = './dist/server/apps/mcp/*';
                json.dependencies = withMcp(json.dependencies, MCP_SDK);
                json.devDependencies = withMcp(
                    json.devDependencies, [MCP_CLIENT]
                );
            }
        }
    },
    {
        name: 'local-web-worker-mcp',
        when: d => hasWorker(d) && hasMcp(d)
    },
    {
        name: 'server-without-mcp',
        when: d => !hasMcpServer(d) && !isLocalWeb(d),
        exclude: MCP_APP
    },
    {
        name: MCP_ONLY,
        when: d => hasMcpServer(d) && !d.components.server,
        exclude: ['server'],
        include: MCP_ONLY_KEEPS
    },
    {
        name: 'server-mcp',
        when: hasMcpApp,
        patch: {
            'server/tsconfig.json': json => {
                json.compilerOptions.paths['#mcp/*'] = ['./apps/mcp/*'];
            },
            'server/package.json': json => {
                json.imports['#mcp/*'] = './apps/mcp/*';
                json.scripts = withMcpScripts(json.scripts);
                json.dependencies = withMcp(json.dependencies, MCP_SDK);
                json.devDependencies = withMcp(
                    json.devDependencies, [MCP_CLIENT]
                );
            }
        }
    },
    {
        name: 'app-landing',
        when: d => !!d.components.site && !!d.appLanding
    },
    {
        name: 'local-app',
        when: isLocalApp,
        exclude: [
            'src/components/AnimatedSplash.tsx',
            'src/components/PremiumGate.tsx',
            'src/contexts/AuthContext.tsx',
            'src/pages/auth',
            'src/pages/onboarding',
            'src/pages/main',
            'src/services',
            'native',
            'plugins'
        ].map(p => `${MOBILE}/${p}`).concat([
            'scripts/install-native.sh'
        ]),
        include: [
            'splash.ts',
            'review-prompt.ts',
            'review-prompt-plan.ts',
            'review-prompt-plan.test.ts'
        ].map(p => `${MOBILE}/src/services/${p}`),
        patch: {
            [`${MOBILE}/package.json`]: (json, details) => {
                for (const dep of [
                    'expo-apple-authentication',
                    'expo-crypto',
                    'expo-file-system',
                    'expo-secure-store',
                    'expo-web-browser',
                    ...(details.components.server ? [] : ['zod'])
                ]) {
                    delete json.dependencies[dep];
                }
            },
            [`${MOBILE}/app.json`]: json => {
                json.expo.plugins = json.expo.plugins.filter(p =>
                    !['expo-web-browser', 'expo-secure-store'].includes(p));
                delete json.expo.android.allowBackup;
                const privacy = json.expo.ios.privacyManifests;
                const type = api => api.NSPrivacyAccessedAPIType
                    .replace('NSPrivacyAccessedAPICategory', '');
                privacy.NSPrivacyAccessedAPITypes =
                    privacy.NSPrivacyAccessedAPITypes
                        .filter(api => type(api) !== 'DiskSpace');
                privacy.NSPrivacyAccessedAPITypes
                    .find(api => type(api) === 'FileTimestamp')
                    .NSPrivacyAccessedAPITypeReasons = ['C617.1'];
            }
        }
    },
    {
        name: 'local-app-api',
        when: d => isLocalApp(d) && !!d.components.server,
        include: [`${MOBILE}/src/services/fetch-api.ts`]
    },
    {
        name: 'store-kit',
        when: d => !!d.components.mobile && d.storeKit !== false,
        exclude: details => Object.entries(LANGUAGES)
            .filter(([code]) => !details.locales.includes(code))
            .map(([, language]) => `${PLAY_LISTING}/${language.play}`),
        patch: {
            [`${MOBILE}/store.config.json`]: (json, details) => {
                json.apple.info = Object.fromEntries(
                    details.locales.map(code => LANGUAGES[code].apple)
                        .map(locale => [locale, json.apple.info[locale]])
                );
            },
            'scripts/shots/texts.json': (json, details) => {
                const keep = byLocale => Object.fromEntries(
                    details.locales
                        .filter(code => byLocale[code])
                        .map(code => [code, byLocale[code]])
                );
                for (const key of Object.keys(json.captions)) {
                    json.captions[key] = keep(json.captions[key]);
                }
                json.mockups.copy = keep(json.mockups.copy);
                if (json.feature?.taglines) {
                    json.feature.taglines = keep(json.feature.taglines);
                }
            }
        }
    },
    {
        name: 'no-store-kit',
        when: d => d.storeKit === false,
        exclude: [
            STORE_DOC,
            `${MOBILE}/.env.sample`,
            `${MOBILE}/eas.json`,
            `${MOBILE}/fastlane`,
            `${MOBILE}/store.config.json`,
            'scripts/app-store-pull.mjs',
            'scripts/appstore-resize.sh',
            'scripts/archive-ios.sh',
            'scripts/build-android.sh',
            'scripts/check-store.mjs',
            'scripts/extract-play-key.js',
            'scripts/frame-shots.mjs',
            'scripts/gen-mockups.mjs',
            'scripts/play-listing.mjs',
            'scripts/pre-release.mjs',
            'scripts/release-android.sh',
            'scripts/release-preflight.sh',
            'scripts/release.sh',
            'scripts/screenshots-capture.sh',
            'scripts/screenshots.flow.yaml',
            'scripts/shots',
            'scripts/shots.sh',
            'scripts/store',
            'scripts/store-creatives.mjs',
            'scripts/store-listing.mjs',
            'scripts/store-screenshots.mjs',
            'scripts/submit-review.mjs'
        ],
        patch: {
            [`${MOBILE}/package.json`]: json => {
                for (const name of Object.keys(json.scripts)) {
                    if (name === 'shots' || name.startsWith('shots:')) {
                        delete json.scripts[name];
                    }
                }
                delete json.devDependencies['@resvg/resvg-js'];
            }
        }
    }
];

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

export function isFullApp(details) {
    return !!details.components.mobile && !isLocalApp(details);
}

export function docFlags(details) {
    const c = details.components;
    const isFull = isFullApp(details);
    const apple = isFull && details.authApple !== false;
    const google = isFull && details.authGoogle !== false;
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
        fullApp: isFull,
        sync: !!c.server && isFull,
        apple,
        google,
        social: apple || google,
        iap: isFull && details.iap !== false,
        storeKit: hasStoreKit(details),
        brand: hasBrand(c),
        templateSource: false
    };
}

function hasStoreKit(details) {
    return !!details.components.mobile && details.storeKit !== false;
}

const UNITS = 'misc/systemd/{{PROJECT_SLUG}}';
const DEPLOY_KIT = ['misc', 'scripts/deploy'];
const SERVER_UNITS = [`${UNITS}-api.service`, `${UNITS}-site-api.service`];
const SITE_UNITS = [`${UNITS}-site.service`];
const MCP_UNITS = [`${UNITS}-mcp.service`];
const hasBrand = c => !!(c.mobile || c.site || c.adminUi);
const STORE_SCRIPTS = ['release', 'shots', 'store']
    .map(folder => `scripts/${folder}`);
const MOBILE_SCRIPTS = ['scripts/app', ...STORE_SCRIPTS];

const MCP_RUNTIME_DIR = 'server/apps/mcp/runtime';
export const MCP_RUNTIME = [
    'server.ts', 'http.ts', 'tool.ts', 'token.ts', 'errors.ts',
    'call-name.ts', 'call-log.ts', 'stdio.ts',
    ...[
        'command', 'files', 'grants', 'oauth', 'openai', 'page', 'share', 'ssh',
        'way'
    ].map(name => `tunnel/${name}.ts`)
];
const MCP_SDK = ['server', 'node'].map(name => `@modelcontextprotocol/${name}`);
const MCP_CLIENT = '@modelcontextprotocol/client';
const MCP_ONLY = 'server-mcp-only';
const MCP_PACKAGE = JSON.parse(fs.readFileSync(new URL(
    `../template/_layers/${MCP_ONLY}/server/package.json`, import.meta.url
), 'utf8'));
export const SHARED_CORE = [
    'dirname.ts',
    ...[
        'logger', 'redact', 'base-logger', 'base-request-logger',
        'outgoing-log', 'package', 'state-dir'
    ].map(name => `core/${name}.ts`)
];
const SHARED_CONSOLE = ['console/ask.ts', 'console/style.ts'];
const MCP_ONLY_KEEPS = [
    'server/.prettierrc',
    'server/eslint.config.js',
    'server/core/env.ts',
    ...[...SHARED_CORE, ...SHARED_CONSOLE].map(name => `server/${name}`),
    ...MCP_RUNTIME.map(name => `${MCP_RUNTIME_DIR}/${name}`),
    'server/tests/core/redact.test.ts',
    'server/tests/core/outgoing-log.test.ts',
    'server/tests/mcp/runtime.test.ts',
    'server/tests/mcp/tunnel.test.ts'
];

const withMcp = (dependencies, names) => Object.fromEntries([
    ...Object.entries(dependencies),
    ...names.map(name => [name, MCP_PACKAGE.dependencies[name]])
].sort(([a], [b]) => a.localeCompare(b)));

const MCP_APP = [
    'server/apps/mcp',
    ...SHARED_CONSOLE.map(name => `server/${name}`),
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
    onboarding: 'mobile',
    'sync-data': 'sync',
    production: 'deploy'
};

const ROUTES = 'server/apps/api/routes';
const SYNC_ONLY = [
    ...['backup', 'content', 'health'].map(name => `${ROUTES}/${name}.ts`),
    'server/content',
    'server/core/content.ts',
    'server/core/s3-backup.ts',
    'server/tests/core/content.test.ts',
    ...['backup', 'content', 'health']
        .map(name => `server/tests/api/${name}.test.ts`)
];
const APPLE_ONLY = [
    `${ROUTES}/auth-apple.ts`,
    'server/core/apple-sign-in.ts',
    'server/tests/api/auth-apple.test.ts',
    `${MOBILE}/src/pages/auth/AppleButton.tsx`,
    `${MOBILE}/src/services/sign-in/apple-sign-in.ts`
];
const GOOGLE_ONLY = [
    `${ROUTES}/auth-google.ts`,
    'server/core/google-sign-in.ts',
    'server/tests/api/auth-google.test.ts',
    `${MOBILE}/src/pages/auth/GoogleButton.tsx`,
    `${MOBILE}/src/services/sign-in/google-sign-in.ts`,
    `${MOBILE}/src/services/sign-in/pkce.ts`
];
const SOCIAL_ONLY = [
    'server/core/models/oauth.ts',
    'server/core/oauth.ts',
    'server/tests/core/oauth.test.ts',
    'server/tests/api/auth-social.test.ts',
    'server/tests/identity-provider.ts',
    ...['SocialButton.tsx', 'SocialButtons.tsx', 'useSocialSignIn.ts']
        .map(name => `${MOBILE}/src/pages/auth/${name}`),
    `${MOBILE}/src/services/sign-in`
];
const IAP_ONLY = [
    `${ROUTES}/iap.ts`,
    'server/core/iap-verify.ts',
    'server/core/models/premium.ts',
    'server/tests/api/iap.test.ts',
    ...['PremiumGate', 'PremiumStatusRefresher']
        .map(name => `${MOBILE}/src/components/${name}.tsx`),
    `${MOBILE}/src/services/iap`,
    ...['premium-session.ts', 'premium-session.test.ts']
        .map(name => `${MOBILE}/src/services/session/${name}`)
];

const without = (list, ...gone) => list.filter(item => !gone.includes(item));

function dropPackages(names, changeExpo = () => {}) {
    return {
        [`${MOBILE}/package.json`]: json => {
            for (const name of names) {
                delete json.dependencies[name];
            }
        },
        [`${MOBILE}/app.json`]: ({ expo }) => {
            expo.plugins = without(expo.plugins, ...names);
            changeExpo(expo);
        }
    };
}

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
            ...(details.components.mobile ? [] : MOBILE_SCRIPTS)
        ]
    },
    {
        name: 'local-web',
        when: isLocalWeb,
        reuse: [{
            from: 'scripts',
            to: 'scripts',
            paths: ['github-release.mjs']
        }, {
            from: 'server',
            to: 'server',
            paths: [...SHARED_CORE, ...SHARED_CONSOLE]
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
        name: 'without-sync',
        when: d => !!d.components.server && !docFlags(d).sync,
        exclude: SYNC_ONLY
    },
    {
        name: 'without-apple',
        when: d => !docFlags(d).apple,
        exclude: APPLE_ONLY,
        patch: dropPackages(['expo-apple-authentication'], expo => {
            delete expo.ios.usesAppleSignIn;
        })
    },
    {
        name: 'without-google',
        when: d => !docFlags(d).google,
        exclude: GOOGLE_ONLY,
        patch: dropPackages(['expo-web-browser'])
    },
    {
        name: 'without-social',
        when: d => !docFlags(d).social,
        exclude: SOCIAL_ONLY
    },
    {
        name: 'without-iap',
        when: d => !docFlags(d).iap,
        exclude: IAP_ONLY,
        patch: dropPackages(['expo-iap'], ({ android }) => {
            android.permissions = without(
                android.permissions, 'com.android.vending.BILLING'
            );
        })
    },
    {
        name: 'free-backup',
        when: d => isFullApp(d) && !docFlags(d).iap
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
            'src/components/ItemForm.tsx',
            'src/contexts/AuthContext.tsx',
            'src/pages/auth',
            'src/pages/onboarding',
            'src/pages/main',
            'src/services',
            'native',
            'plugins'
        ].map(p => `${MOBILE}/${p}`).concat([
            'scripts/app/install-native.sh'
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
                    'expo-crypto',
                    'expo-secure-store',
                    ...(details.components.server ? [] : ['zod'])
                ]) {
                    delete json.dependencies[dep];
                }
            },
            [`${MOBILE}/app.json`]: json => {
                json.expo.plugins = without(
                    json.expo.plugins, 'expo-secure-store'
                );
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
            ...STORE_SCRIPTS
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

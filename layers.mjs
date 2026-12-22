/**
 * Template layers — how one template produces different flavors.
 *
 * `template/` is the full product. A layer adapts it when `when()`
 * matches the project details, in these optional ways:
 *
 *   exclude  paths (files or whole dirs) that don't ship, or a
 *            function of the details that returns them
 *   include  files of the template that ship after all (inside a dir
 *            this or an earlier layer excluded)
 *   reuse    { from, to, paths } — ships files of another app in a
 *            different place, so they exist once in the template
 *   files    everything under `template/_layers/<name>/`, mirrored
 *            from the template root, replaces / adds files
 *   patch    { path: (parsedJson, details) => void } — edits a JSON
 *            file in place, so version numbers stay in ONE file
 *
 * Layers apply in order; later ones win. render.mjs is the only
 * consumer, and create / update / add all go through it, so a new
 * flavor means one entry here + (maybe) one directory. Paths use the
 * raw template names (`{{PROJECT_SLUG}}` included).
 */

import fs from 'node:fs';
import { LANGUAGES } from './languages.mjs';

const MOBILE = 'mobile/{{PROJECT_SLUG}}';
const PLAY_LISTING = `${MOBILE}/fastlane/metadata/android`;

/** Mobile app with the on-device-only starter (no login, no API). */
export function isLocalApp(details) {
    return !!details.components.mobile
        && details.mobileStarter === 'local';
}

/** One package: CLI + API + web UI over the local PostgreSQL. */
export function isLocalWeb(details) {
    return !!details.components.localWeb;
}

/** Local web app with a second process for what runs on its own. */
export function hasWorker(details) {
    return isLocalWeb(details) && !!details.worker;
}

/** Local web app that the person's AI app works on, over MCP. */
export function hasMcp(details) {
    return isLocalWeb(details) && !!details.mcp;
}

export function hasMcpServer(details) {
    return !isLocalWeb(details) && !!details.components.mcp;
}

/**
 * Something of the project runs on a server: an API, the admin's
 * static files or the site. Those get the deploy kit (`misc/`,
 * `scripts/setup.sh`, `scripts/deploy.sh`, `docs/deploy.md`).
 */
export function hasDeploy(details) {
    const c = details.components;
    return !isLocalWeb(details) && !!(c.server || c.adminUi || c.site);
}

/** What `<!-- if … -->` and `#: if …` blocks of the template can test. */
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
        mcpApi: hasMcpServer(details) && !!c.server,
        localApp: isLocalApp(details),
        fullApp: !!c.mobile && !isLocalApp(details),
        apple: details.authApple !== false,
        google: details.authGoogle !== false,
        iap: details.iap !== false,
        storeKit: hasStoreKit(details)
    };
}

function hasStoreKit(details) {
    return !!details.components.mobile && details.storeKit !== false;
}

// docs/ at the project root holds the docs of every app; each file
// ships with the piece it is about. The index and product.md always do.
const SERVER_DOCS = ['docs/api.md', 'docs/architecture.md'];
const MOBILE_DOCS = ['docs/mobile.md', 'docs/scripts.md'];
const STORE_DOCS = [
    'docs/store.md',
    'docs/store-copy.md',
    'docs/screenshots.md',
    'docs/releases'
];

// The deploy kit: what goes with which piece. `scripts/` also holds
// the mobile app's scripts, which a project with no app doesn't get.
const UNITS = 'misc/systemd/{{PROJECT_SLUG}}';
const DEPLOY_SCRIPTS = ['setup.sh', 'deploy.sh'];
const DEPLOY_KIT = [
    'misc', 'docs/deploy.md',
    ...DEPLOY_SCRIPTS.map(name => `scripts/${name}`)
];
const SERVER_UNITS = [`${UNITS}-api.service`, `${UNITS}-site-api.service`];
const SITE_UNITS = [`${UNITS}-site.service`];
const MOBILE_SCRIPTS = fs
    .readdirSync(new URL('./template/scripts', import.meta.url))
    .filter(name => !DEPLOY_SCRIPTS.includes(name))
    .map(name => `scripts/${name}`);

const MCP_PROTOCOL = fs
    .readdirSync(new URL('./template/mcp/src/protocol', import.meta.url))
    .filter(name => name.endsWith('.ts'));

export const LAYERS = [
    {
        name: 'deploy-kit',
        when: () => true,
        exclude: details => [
            ...(hasDeploy(details) ? [] : DEPLOY_KIT),
            ...(details.components.server ? [] : SERVER_UNITS),
            ...(details.components.site ? [] : SITE_UNITS),
            ...(details.components.mobile ? [] : MOBILE_SCRIPTS)
        ]
    },
    {
        name: 'docs',
        when: () => true,
        exclude: details => [
            ...(details.components.server ? [] : SERVER_DOCS),
            ...(details.components.mobile ? [] : MOBILE_DOCS),
            ...(hasStoreKit(details) ? [] : STORE_DOCS)
        ]
    },
    {
        name: 'local-web',
        when: isLocalWeb,
        reuse: {
            from: 'ui/admin',
            to: 'web',
            paths: [
                'index.html',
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
        }
    },
    {
        // Only adds files: server/extras.ts, web/src/pages/extras.ts
        // and web/src/i18n/extras.ts are how the base finds them.
        name: 'local-web-worker',
        when: hasWorker
    },
    {
        // The same, for the MCP server.
        name: 'local-web-mcp',
        when: hasMcp,
        reuse: {
            from: 'mcp/src/protocol',
            to: 'server/mcp/protocol',
            paths: MCP_PROTOCOL
        }
    },
    {
        // A layer replaces whole files: the three lists and .env.sample
        // of a project with both pieces are here.
        name: 'local-web-worker-mcp',
        when: d => hasWorker(d) && hasMcp(d)
    },
    {
        name: 'mcp-api',
        when: d => hasMcpServer(d) && !!d.components.server
    },
    {
        // App-store landing (store buttons, pricing) over the SaaS one.
        name: 'app-landing',
        when: d => !!d.components.site && !!d.appLanding
    },
    {
        // Lean app: SQLite on the device, two tabs, zero network.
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
        // The services both starters share.
        include: [
            'splash.ts',
            'review-prompt.ts',
            'review-prompt-plan.ts',
            'review-prompt-plan.test.ts'
        ].map(p => `${MOBILE}/src/services/${p}`),
        patch: {
            [`${MOBILE}/package.json`]: json => {
                for (const dep of [
                    '@noble/hashes',
                    'expo-apple-authentication',
                    'expo-file-system',
                    'expo-web-browser'
                ]) {
                    delete json.dependencies[dep];
                }
            },
            [`${MOBILE}/app.json`]: json => {
                json.expo.plugins = json.expo.plugins
                    .filter(p => p !== 'expo-web-browser');
                // Without expo-file-system nothing reads the free
                // disk space, and file dates only for the reason
                // React Native and AsyncStorage give.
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
        // Local app that gained a server: adds the typed fetch client.
        name: 'local-app-api',
        when: d => isLocalApp(d) && !!d.components.server,
        include: [`${MOBILE}/src/services/fetch-api.ts`]
    },
    {
        // Store listings, screenshot captions and mockup copy in the
        // project's languages.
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
        // Store listing, screenshots and release automation opted out.
        name: 'no-store-kit',
        when: d => d.storeKit === false,
        exclude: [
            `${MOBILE}/CHANGELOG.md`,
            `${MOBILE}/eas.json`,
            `${MOBILE}/fastlane`,
            `${MOBILE}/store.config.json`,
            'scripts/appstore-resize.sh',
            'scripts/build-android.sh',
            'scripts/check-store.mjs',
            'scripts/extract-play-key.js',
            'scripts/frame-shots.mjs',
            'scripts/gen-mockups.mjs',
            'scripts/play-listing.mjs',
            'scripts/release-android.sh',
            'scripts/release-preflight.sh',
            'scripts/release.sh',
            'scripts/screenshots-capture.sh',
            'scripts/screenshots.flow.yaml',
            'scripts/shots',
            'scripts/shots.sh',
            'scripts/store',
            'scripts/store-screenshots.mjs'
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

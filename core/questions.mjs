import { VALIDATORS } from './details.mjs';
import { hasBrand, hasDeploy, isLocalApp, isLocalWeb } from './flags.mjs';
import { initialsOf } from '../brand/brand.mjs';
import { GLYPH_NAMES } from '../brand/marks.mjs';

export function confirm(name, message, value = true) {
    return { type: 'confirm', name, message, default: value };
}

export const WORKER = confirm(
    'worker',
    'Background worker? (a second process for what runs on its own)',
    false
);

export const MCP = confirm(
    'mcp',
    'MCP server? (your AI app works on the data: Claude, ChatGPT, Cursor...)',
    false
);

export const MOBILE_EXTRAS = [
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

const OWN_LETTERS = 'letters';

export const LOOK_QUESTIONS = {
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
        const letters = !!d.brandMark && !GLYPH_NAMES.includes(d.brandMark);
        return [{
            type: 'select',
            name: 'brandMark',
            message: 'What the icon shows:',
            pageSize: 15,
            choices: [
                { name: `The initials: ${initialsOf(d.name)}`, value: '' },
                { name: 'Other letters, up to 3', value: OWN_LETTERS },
                ...GLYPH_NAMES.map(glyph => ({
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

export const GROUPS = {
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
            ...LOOK_QUESTIONS.color(d),
            ...(hasBrand(d)
                ? [...LOOK_QUESTIONS.brand(d), ...LOOK_QUESTIONS.mark(d)]
                : []),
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

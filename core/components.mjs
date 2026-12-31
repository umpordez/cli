export const STORE_DOC = 'STORE.md';
export const PROJECT_DOCS = [
    'README.md', 'AGENTS.md', 'CLAUDE.md', 'CHANGELOG.md', 'ROADMAP.md'
];

const PRESET_COMPONENTS = {
    everything: { server: true, adminUi: true, site: true, mobile: true },
    'web-only': { server: true, adminUi: true, site: true, mobile: false },
    'mobile-and-site': {
        server: false, adminUi: false, site: true, mobile: true
    },
    'mobile-and-server': {
        server: true, adminUi: false, site: false, mobile: true
    },
    'just-mobile': {
        server: false, adminUi: false, site: false, mobile: true
    }
};

export function componentsForPreset(preset) {
    return PRESET_COMPONENTS[preset] ?? PRESET_COMPONENTS.everything;
}

export function presetNameForComponents(components) {
    const found = Object.entries(PRESET_COMPONENTS).find(([, preset]) =>
        Object.keys(preset)
            .every(name => preset[name] === !!components[name]));
    return found?.[0] ?? 'custom';
}

export function isMcpOnly(c) {
    return !!c.mcp && !c.server && !c.adminUi && !c.site && !c.mobile;
}

export function includesForComponents(c) {
    if (c.localWeb) {
        return [];
    }
    return [
        ...(c.server || c.adminUi || c.site || c.mcp ? ['misc'] : []),
        'scripts',
        ...(c.server ? ['shared'] : []),
        ...(c.server || c.mcp ? ['server'] : []),
        ...(c.adminUi ? ['ui/admin'] : []),
        ...(c.site ? ['ui/site'] : []),
        ...(c.mobile ? ['mobile'] : [])
    ];
}

export function rootFilesForComponents(c) {
    if (c.localWeb) {
        return ['CLAUDE.md', 'CHANGELOG.md', 'ROADMAP.md'];
    }
    return [
        ...PROJECT_DOCS, 'install.sh', 'dev.sh',
        ...(c.mobile ? [STORE_DOC] : []),
        ...(c.server ? ['seed.sh'] : [])
    ];
}

export function wantsAppLanding(details, preset) {
    return details?.appLanding ?? preset === 'mobile-and-site';
}

export function hostsFor(details) {
    const c = details.components;
    const { domain } = details;
    return [
        ...(c.site ? [domain] : []),
        ...(c.adminUi ? [`app.${domain}`] : []),
        ...(c.server ? [`api.${domain}`, `api-site.${domain}`] : []),
        ...(c.mcp ? [`mcp.${domain}`] : [])
    ];
}

export function unitsFor(details) {
    const c = details.components;
    return [
        ...(c.server ? ['api', 'site-api'] : []),
        ...(c.site ? ['site'] : []),
        ...(c.mcp ? ['mcp'] : [])
    ].map(name => `${details.slug}-${name}`);
}

export function mobileApps({ mobileApps: apps, slug }) {
    return apps?.length ? apps : [{ name: slug, dir: `mobile/${slug}` }];
}

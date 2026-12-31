import { LANGUAGES } from './languages.mjs';
import { brandPalette } from '../brand/color.mjs';
import { FLAT } from '../brand/styles.mjs';

export const LEGACY_PRESET_COMPONENTS = {
    everything:          { server: true,  adminUi: true,
                           site: true,   mobile: true  },
    'web-only':          { server: true,  adminUi: true,
                           site: true,   mobile: false },
    'mobile-and-site':   { server: false, adminUi: false,
                           site: true,   mobile: true  },
    'mobile-and-server': { server: true,  adminUi: false,
                           site: false,  mobile: true  },
    'just-mobile':       { server: false, adminUi: false,
                           site: false,  mobile: true  }
};

export function componentsForPreset(preset) {
    return LEGACY_PRESET_COMPONENTS[preset]
        ?? LEGACY_PRESET_COMPONENTS.everything;
}

export function presetNameForComponents(c) {
    for (const [name, def] of
        Object.entries(LEGACY_PRESET_COMPONENTS)) {
        if (def.server === !!c.server
            && def.adminUi === !!c.adminUi
            && def.site === !!c.site
            && def.mobile === !!c.mobile) {
            return name;
        }
    }
    return 'custom';
}

export const STORE_DOC = 'STORE.md';
export const PROJECT_DOCS = [
    'README.md', 'AGENTS.md', 'CLAUDE.md', 'CHANGELOG.md', 'ROADMAP.md'
];

export function includesForComponents(c) {
    if (c.localWeb) {
        return [];
    }
    const includes = [];
    if (c.server || c.adminUi || c.site || c.mcp) {
        includes.push('misc', 'scripts');
    }
    if (c.server || c.mcp) {
        includes.push('server');
    }
    if (c.adminUi) {
        includes.push('ui/admin');
    }
    if (c.site) {
        includes.push('ui/site');
    }
    if (c.mobile) {
        includes.push('mobile');
        if (!includes.includes('scripts')) {
            includes.push('scripts');
        }
    }
    return includes;
}

export function rootFilesForComponents(c) {
    if (c.localWeb) {
        return ['CLAUDE.md', 'CHANGELOG.md', 'ROADMAP.md'];
    }
    const files = [...PROJECT_DOCS, 'install.sh', 'dev.sh'];
    if (c.mobile) {
        files.push(STORE_DOC);
    }
    if (c.server) {
        files.push('seed.sh');
    }
    return files;
}

export function wantsAppLanding(details, preset) {
    if (typeof details?.appLanding === 'boolean') {
        return details.appLanding;
    }
    return preset === 'mobile-and-site';
}

function hexToHsl(hex) {
    hex = hex.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16) / 255;
    const g = parseInt(hex.substring(2, 4), 16) / 255;
    const b = parseInt(hex.substring(4, 6), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h, s;
    const l = (max + min) / 2;

    if (max === min) {
        h = s = 0;
    } else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
            case g: h = ((b - r) / d + 2) / 6; break;
            case b: h = ((r - g) / d + 4) / 6; break;
        }
    }

    return {
        h: Math.round(h * 360 * 10) / 10,
        s: Math.round(s * 1000) / 10,
        l: Math.round(l * 1000) / 10,
    };
}

function hsl(h, s, l) {
    return `${h} ${s}% ${l}%`;
}

function hslToHex(h, s, l) {
    const a = s / 100 * Math.min(l / 100, 1 - l / 100);
    const channel = n => {
        const k = (n + h / 30) % 12;
        const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return Math.round(c * 255).toString(16).padStart(2, '0');
    };
    return `#${channel(0)}${channel(8)}${channel(4)}`.toUpperCase();
}

function luminance(hex) {
    const [r, g, b] = [1, 3, 5].map(i => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

function over(top, alpha, under) {
    return '#' + [1, 3, 5].map(i => {
        const t = parseInt(top.slice(i, i + 2), 16);
        const u = parseInt(under.slice(i, i + 2), 16);
        return Math.round(t * alpha + u * (1 - alpha))
            .toString(16).padStart(2, '0');
    }).join('');
}

const BRAND_LIGHT = {
    surfaces: ['#FFFFFF', '#F5F6F8', '#EBEDF0', '#E0E3E7'],
    ink: '#FFFFFF',
    tint: 0.1
};
const BRAND_DARK = {
    surfaces: ['#0C0E11', '#15181C', '#1C2026', '#22272E'],
    ink: '#0B0D0F',
    tint: 0.16
};
const AA = 4.6;

function readsAsTone(hex, mode) {
    return contrast(mode.ink, hex) >= AA
        && mode.surfaces.every(s => contrast(hex, s) >= AA
            && contrast(hex, over(hex, mode.tint, s)) >= AA);
}

function readsAsHero(hex) {
    return contrast(over('#FFFFFF', 0.85, hex), hex) >= AA
        && contrast('#FFFFFF', over('#FFFFFF', 0.16, hex)) >= AA;
}

function fitLightness(h, s, from, step, reads) {
    let l = from;
    while (l > 0 && l < 100 && !reads(hslToHex(h, s, l))) {
        l += step;
    }
    return Math.max(0, Math.min(100, l));
}

function fit(h, s, from, step, reads) {
    return hslToHex(h, s, fitLightness(h, s, from, step, reads));
}

const readsOn = (surface, ink) => hex => contrast(ink, hex) >= AA
    && contrast(hex, over(hex, 0.1, surface)) >= AA;

export function mobileTones(hex) {
    const { h, s, l } = hexToHsl(hex);
    const light = c => readsAsTone(c, BRAND_LIGHT);
    const dark = c => readsAsTone(c, BRAND_DARK);
    const accentHue = (h + 310) % 360;
    const vivid = Math.max(s, 60);
    const endSat = s < 10 ? s : vivid;
    return {
        primary: light(hex.toUpperCase())
            ? hex.toUpperCase()
            : fit(h, s, Math.min(l, 60), -1, light),
        primaryDark: fit(h, s, Math.max(l, 62), 1, dark),
        accent: fit(accentHue, vivid, 45, -1, light),
        accentDark: fit(accentHue, vivid, 62, 1, dark),
        gradientStart: fit(h, s, Math.min(l, 45), -1, readsAsHero),
        gradientEnd: fit((h + 25) % 360, endSat, 45, -1, readsAsHero)
    };
}

export function generateThemeFromColor(hex) {
    const { h, s } = hexToHsl(hex);
    const inkLight = hslToHex(0, 0, 98);
    const inkDark = hslToHex(h, 10, 5);
    const onLight = readsOn('#FFFFFF', inkLight);
    const onDark = readsOn(hslToHex(h, 10, 3.9), inkDark);
    const primaryLight = hsl(h, s, fitLightness(h, s, 45, -1, onLight));
    const primaryDark = hsl(h, s, fitLightness(h, s, 55, 1, onDark));

    const light = {
        '--background': hsl(0, 0, 100),
        '--foreground': hsl(h, 10, 3.9),
        '--card': hsl(0, 0, 100),
        '--card-foreground': hsl(h, 10, 3.9),
        '--popover': hsl(0, 0, 100),
        '--popover-foreground': hsl(h, 10, 3.9),
        '--primary': primaryLight,
        '--primary-foreground': hsl(0, 0, 98),
        '--secondary': hsl(h, Math.min(s, 10), 95.9),
        '--secondary-foreground': hsl(h, 10, 10),
        '--muted': hsl(h, Math.min(s, 10), 95.9),
        '--muted-foreground': hsl(h, 5, 46.1),
        '--accent': hsl(h, Math.min(s, 10), 95.9),
        '--accent-foreground': hsl(h, 10, 10),
        '--destructive': hsl(0, 72.2, fitLightness(0, 72.2, 50, -1, onLight)),
        '--destructive-foreground': hsl(0, 0, 98),
        '--border': hsl(h, 10, 90),
        '--input': hsl(h, 10, 90),
        '--ring': primaryLight,
        '--radius': '0.5rem',
        '--sidebar-background': hsl(0, 0, 98),
        '--sidebar-foreground': hsl(h, 10, 26.1),
        '--sidebar-primary': hsl(h, s, 45),
        '--sidebar-primary-foreground': hsl(0, 0, 98),
        '--sidebar-accent': hsl(h, Math.min(s, 10), 95.9),
        '--sidebar-accent-foreground': hsl(h, 10, 10),
        '--sidebar-border': hsl(h, 13, 91),
        '--sidebar-ring': hsl(h, s, 50),
        '--chart-1': hsl(h, Math.min(s, 76), 61),
        '--chart-2': hsl((h + 160) % 360, 58, 39),
        '--chart-3': hsl((h + 185) % 360, 37, 24),
        '--chart-4': hsl((h + 30) % 360, 74, 66),
        '--chart-5': hsl((h + 15) % 360, 87, 67),
    };

    const dark = {
        '--background': hsl(h, 10, 3.9),
        '--foreground': hsl(0, 0, 98),
        '--card': hsl(h, 10, 3.9),
        '--card-foreground': hsl(0, 0, 98),
        '--popover': hsl(h, 10, 3.9),
        '--popover-foreground': hsl(0, 0, 98),
        '--primary': primaryDark,
        '--primary-foreground': hsl(h, 10, 5),
        '--secondary': hsl(h, 5, 15.9),
        '--secondary-foreground': hsl(0, 0, 98),
        '--muted': hsl(h, 5, 15.9),
        '--muted-foreground': hsl(h, 5, 64.9),
        '--accent': hsl(h, 5, 15.9),
        '--accent-foreground': hsl(0, 0, 98),
        '--destructive': hsl(0, 84.2, fitLightness(0, 84.2, 60, 1, onDark)),
        '--destructive-foreground': hsl(h, 10, 5),
        '--border': hsl(h, 5, 15.9),
        '--input': hsl(h, 5, 15.9),
        '--ring': primaryDark,
        '--sidebar-background': hsl(h, 10, 10),
        '--sidebar-foreground': hsl(h, 5, 95.9),
        '--sidebar-primary': hsl(h, s, 50),
        '--sidebar-primary-foreground': hsl(0, 0, 100),
        '--sidebar-accent': hsl(h, 5, 15.9),
        '--sidebar-accent-foreground': hsl(h, 5, 95.9),
        '--sidebar-border': hsl(h, 5, 15.9),
        '--sidebar-ring': hsl(h, s, 50),
        '--chart-1': hsl(h, Math.min(s, 70), 50),
        '--chart-2': hsl((h + 160) % 360, 60, 45),
        '--chart-3': hsl((h + 30) % 360, 80, 55),
        '--chart-4': hsl((h + 260) % 360, 65, 60),
        '--chart-5': hsl((h + 330) % 360, 75, 55),
    };

    return { light, dark };
}

function themeToCSS(vars, indent = '        ') {
    return Object.entries(vars)
        .map(([key, value]) => `${indent}${key}: ${value};`)
        .join('\n');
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

const NO_APP = 'which app? umpordez <command> --app <name>, or '
    + 'UMPORDEZ_APP=<its folder>';

export function withoutDefaultApp(text, details) {
    if (mobileApps(details).length === 1) {
        return text;
    }
    return text
        .replaceAll('${UMPORDEZ_APP:-{{MOBILE_DIR}}}',
            () => `\${UMPORDEZ_APP:?${NO_APP}}`)
        .replaceAll("process.env.UMPORDEZ_APP || '{{MOBILE_DIR}}'",
            () => 'process.env.UMPORDEZ_APP\n    || process.exit('
                + `console.error('${NO_APP}') ?? 1)`);
}

export function buildReplacements(details) {
    const hosts = hostsFor(details);
    const theme = generateThemeFromColor(details.primaryColor);
    const tones = mobileTones(details.primaryColor);

    return {
        '{{PROJECT_NAME}}': details.name,
        '{{PROJECT_NAME_UPPER}}': details.name.toUpperCase(),
        '{{PROJECT_NAME_INITIAL}}': details.name.charAt(0).toUpperCase(),
        '{{PROJECT_SLUG}}': details.slug,
        '{{MOBILE_DIR}}': mobileApps(details)[0].dir,
        '{{PROJECT_SLUG_UPPER}}': details.slug
            .toUpperCase()
            .replaceAll('-', '_'),
        '{{PROJECT_SLUG_UNDERSCORE}}': details.slug.replaceAll('-', '_'),
        '{{PROJECT_DESCRIPTION}}': details.description,
        '{{DOMAIN}}': details.domain,
        '{{DB_NAME}}': details.dbName,
        '{{DB_USER}}': details.dbUser ?? 'postgres',
        '{{ADMIN_EMAIL}}': details.adminEmail,
        '{{API_PORT}}': details.apiPort,
        '{{SITE_API_PORT}}': details.siteApiPort,
        '{{ADMIN_UI_PORT}}': details.adminUiPort,
        '{{SITE_PORT}}': details.sitePort,
        '{{WEB_PORT}}': details.webPort,
        '{{WORKER_PORT}}': details.workerPort
            ?? String(+details.webPort + 1),
        '{{MCP_PORT}}': details.mcpPort
            ?? String(+details.webPort + 2),
        '{{PROD_SITE_PORT}}': details.prodSitePort || details.sitePort,
        '{{PROD_API_PORT}}': details.prodApiPort || details.apiPort,
        '{{PROD_SITE_API_PORT}}':
            details.prodSiteApiPort || details.siteApiPort,
        '{{PROD_MCP_PORT}}': details.prodMcpPort || details.mcpPort
            || String(+details.webPort + 2),
        '{{SERVER_USER}}': details.serverUser ?? 'ubuntu',
        '{{NODE_PATH}}': details.nodePath ?? '/usr/bin/node',
        '{{HOSTS}}': hosts.join(' '),
        '{{CERTBOT_NAMES}}': hosts.map(host => `-d ${host}`).join(' '),
        '{{UNITS}}': unitsFor(details).join(' '),
        '{{ENV_PREFIX}}': details.slug.toUpperCase()
            .replaceAll('-', '_').replace(/^(?=\d)/, '_'),
        '{{LIGHT_THEME_CSS}}': themeToCSS(theme.light),
        '{{DARK_THEME_CSS}}': themeToCSS(theme.dark),
        '{{DEFAULT_THEME}}': details.defaultTheme,
        '{{DEFAULT_LOCALE}}': details.locales[0],
        '{{LOCALES_JSON}}': JSON.stringify(details.locales),
        '{{LOCALE_LIST}}': details.locales
            .map((c, i) => `\`${c}\`${i ? '' : ' (default)'}`).join(', '),
        '{{DATE_FNS_NAMES}}': details.locales
            .map(c => LANGUAGES[c].dateFns).join(', '),
        '{{DATE_FNS_ENTRIES}}': details.locales
            .map(c => `'${c}': ${LANGUAGES[c].dateFns}`).join(',\n    '),
        '{{PRIMARY_COLOR}}': details.primaryColor,
        '{{BRAND_BACKGROUND}}': FLAT[details.brandStyle](
            brandPalette(details.primaryColor)
        ),
        '{{BRAND_STYLE}}': details.brandStyle,
        '{{BRAND_PRIMARY}}': tones.primary,
        '{{PRIMARY_COLOR_DARK}}': tones.primaryDark,
        '{{ACCENT_COLOR}}': tones.accent,
        '{{ACCENT_COLOR_DARK}}': tones.accentDark,
        '{{GRADIENT_START}}': tones.gradientStart,
        '{{GRADIENT_END}}': tones.gradientEnd,
        '{{IOS_BUNDLE_ID}}': details.iosBundleId,
        '{{ANDROID_PACKAGE}}': details.androidPackage,
        '{{MOBILE_SCHEME}}': details.mobileScheme,
        '{{SPLASH_ANIMATED}}':
            details.splashStyle === 'animated' ? 'true' : 'false',
        '{{AUTH_GOOGLE_ENABLED}}':
            details.authGoogle === false ? 'false' : 'true',
        '{{AUTH_APPLE_ENABLED}}':
            details.authApple === false ? 'false' : 'true',
        '{{IOS_APPLE_SIGNIN_JSON}}': details.authApple === false
            ? ''
            : '\n            "usesAppleSignIn": true,',
        '{{APPLE_AUTH_PLUGIN_JSON}}': details.authApple === false
            ? ''
            : '\n            "expo-apple-authentication",',
        '{{IAP_ENABLED}}': details.iap === false ? 'false' : 'true',
        '{{IAP_DEP_JSON}}': details.iap === false
            ? ''
            : '\n        "expo-iap": "^6.7.3",',
        '{{IAP_PLUGIN_JSON}}': details.iap === false
            ? ''
            : ',\n            "expo-iap"',
        '{{IAP_BILLING_PERMISSION_JSON}}': details.iap === false
            ? ''
            : ',\n                "com.android.vending.BILLING"',
        '{{IAP_REQUIRE_BLOCK}}': details.iap === false
            ? 'const _iap: IAPNative | null = null;'
            : 'let _iap: IAPNative | null = null;\n'
                + 'try {\n'
                + '    // eslint-disable-next-line '
                + '@typescript-eslint/no-require-imports\n'
                + '    _iap = require(\'expo-iap\') as IAPNative;\n'
                + '} catch {\n'
                + '    console.info(\n'
                + '        \'[iap] expo-iap not available (Expo Go)'
                + ': IAP disabled\'\n'
                + '    );\n'
                + '}',
    };
}

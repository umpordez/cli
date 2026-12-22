/**
 * Template variables and theme generation for umpordez-cli.
 *
 * All template placeholders are defined here. When adding a new placeholder:
 * 1. Add a `{{PLACEHOLDER}}` in the template files
 * 2. Add the mapping in buildReplacements() below
 */

import { LANGUAGES } from './languages.mjs';

// ─── Placeholders ────────────────────────────────────────────────────────────
// These are the strings replaced in template files during project creation.
//
// {{PROJECT_NAME}}        — Display name (e.g. "Minha Empresa")
// {{PROJECT_NAME_UPPER}}  — Uppercased display name for wordmarks
// {{PROJECT_SLUG}}        — URL-safe name (e.g. "minha-empresa") — also used in filenames
// {{PROJECT_DESCRIPTION}} — Short description
// {{DOMAIN}}              — Production domain (e.g. "minhaempresa.com.br")
// {{DB_NAME}}             — PostgreSQL database name (e.g. "minha_empresa")
// {{DB_USER}}             — PostgreSQL role (default "postgres")
// {{DB_PASSWORD}}         — PostgreSQL password (default "postgres")
// {{ADMIN_EMAIL}}         — Seed admin email for console task
// {{ADMIN_PASSWORD}}      — Seed admin password for console task
// {{API_PORT}}             — Admin API port (default 4000)
// {{SITE_API_PORT}}        — Site API port (default 4001)
// {{ADMIN_UI_PORT}}        — Admin panel Vite port (default 5173)
// {{SITE_PORT}}            — Public site port (default 3000)
// {{WEB_PORT}}             — Local web app port (default 5858)
// {{WORKER_PORT}}          — Port of its worker (default 5859)
// {{MCP_PORT}}             — Port of `mcp --http` (default 5860)
// {{SERVER_USER}}          — User the services run as in production
//                            (default "ubuntu")
// {{NODE_PATH}}            — Path of node on the server
//                            (default "/usr/bin/node")
// {{BUILDS_REPO}}          — Git URL of the builds repository, when
//                            the project knows it (default "")
// {{HOSTS}}                — Every host the project serves, with a
//                            space between ("x.com api.x.com")
// {{UNITS}}                — Its systemd units ("x-api x-site-api x-site")
// {{CERTBOT_NAMES}}        — The same for certbot ("-d x.com -d …")
// {{ENV_PREFIX}}           — Slug for env vars ("minha-empresa" →
//                            MINHA_EMPRESA)
// {{LIGHT_THEME_CSS}}     — Generated CSS variables for light mode
// {{DARK_THEME_CSS}}      — Generated CSS variables for dark mode
// {{DEFAULT_THEME}}       — Default theme: "light", "dark", or "system"
// {{DEFAULT_LOCALE}}      — First of the picked languages (e.g. "pt-BR")
// {{LOCALE_LIST}}         — For the docs: "`pt-BR` (default), `en`"
// {{DATE_FNS_NAMES}}      — date-fns locales to import ("ptBR, enUS")
// {{DATE_FNS_ENTRIES}}    — "'pt-BR': ptBR, en: enUS" object entries
// {{PRIMARY_COLOR}}        — Hex primary color (#xxxxxx)
// {{BRAND_PRIMARY}}        — The primary, as deep as text on a light
//                            surface needs (mobile brand skin)
// {{PRIMARY_COLOR_DARK}}   — Lifted variant for dark mode
// {{ACCENT_COLOR}}         — Second brand color, the mobile brand skin
// {{ACCENT_COLOR_DARK}}    — Accent for dark mode
// {{GRADIENT_START}}       — The mobile brand gradient: two deep stops
// {{GRADIENT_END}}           that carry white text
// {{IOS_BUNDLE_ID}}        — iOS bundle identifier (com.brand.app)
// {{ANDROID_PACKAGE}}      — Android package (br.com.brand)
// {{MOBILE_SCHEME}}        — App URL scheme for deep links
// {{CONTENT_SECRET}}       — HMAC secret shared between server and
//                            mobile for signed content URLs (random
//                            per project)
// {{JWT_TOKEN_SECRET}}     — JWT signing secret (random per project)
// {{SPLASH_ANIMATED}}      — "true"/"false" — whether the mobile app
//                            plays the AnimatedSplash on boot or shows
//                            up instantly (native splash hides on font
//                            load). Consumed by mobile src/config.ts.
// {{AUTH_GOOGLE_ENABLED}}  — "true"/"false" — Google sign-in button in
//                            the mobile app. Consumed by src/config.ts.
// {{AUTH_APPLE_ENABLED}}   — "true"/"false" — Apple sign-in button in
//                            the mobile app. Consumed by src/config.ts.
// {{IOS_APPLE_SIGNIN_JSON}} — app.json fragment: `"usesAppleSignIn":
//                            true,` (with leading newline+indent) when
//                            Apple sign-in is on, empty when off.
// {{APPLE_AUTH_PLUGIN_JSON}} — app.json fragment: the
//                            `"expo-apple-authentication",` plugins
//                            entry when Apple sign-in is on, empty
//                            when off (the plugin adds the Sign in
//                            with Apple entitlement unconditionally,
//                            so it must not ship when disabled).
// {{PROJECT_SLUG_UNDERSCORE}} — Slug with dashes → underscores. Used
//                            for IAP product IDs (Apple rejects
//                            dashes in product identifiers).
// {{IAP_ENABLED}}          — "true"/"false" — in-app purchases picked
//                            at scaffold time. Consumed by mobile
//                            src/config.ts; gates PremiumGate and the
//                            iap service.
// {{IAP_DEP_JSON}}         — package.json fragment: the `"expo-iap"`
//                            dependency line when IAP is on, empty
//                            when off (expo-iap autolinks its native
//                            billing code whenever installed, so the
//                            dep itself must not ship when disabled).
// {{IAP_PLUGIN_JSON}}      — app.json fragment: the `"expo-iap"`
//                            plugins entry when IAP is on, empty
//                            when off.
// {{IAP_BILLING_PERMISSION_JSON}} — app.json fragment: the Android
//                            `com.android.vending.BILLING` permission
//                            when IAP is on, empty when off.
// {{IAP_REQUIRE_BLOCK}}    — services/iap/index.ts fragment: the lazy
//                            try/require of expo-iap when IAP is on;
//                            a stub comment when off (Metro resolves
//                            require() statically, so the literal
//                            must not appear when the dep is absent).

// ─── Components ──────────────────────────────────────────────────────────────
// A project is any combination of four components, each picked with a
// yes/no at create time:
//
//   server   — Admin API + Site API (Express + PostgreSQL)
//   adminUi  — React admin webapp (requires server)
//   site     — Public site / landing page (EJS + i18n)
//   mobile   — Expo + React Native app
//
// `localWeb` is a project of its own, not combined with the others: the
// layer of the same name brings all its files.
//
// render.mjs derives "which template paths ship" from these flags via
// the helpers below; finer-grained flavors live in layers.mjs. The
// legacy preset names are kept as manifest labels (old projects only
// recorded a preset string).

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

/** Components for a manifest that only recorded a preset name. */
export function componentsForPreset(preset) {
    return LEGACY_PRESET_COMPONENTS[preset]
        ?? LEGACY_PRESET_COMPONENTS.everything;
}

/**
 * Manifest label for a component combo. Combos matching a legacy
 * preset keep its exact name (older CLI versions still understand
 * the manifest); anything else is "custom".
 */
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

/** Top-level template dirs a component combo ships. */
export function includesForComponents(c) {
    if (c.localWeb) {
        return [];
    }
    const includes = ['docs'];
    // The `deploy-kit` layer keeps what each piece needs of these two.
    if (c.server || c.adminUi || c.site) {
        includes.push('misc', 'scripts');
    }
    if (c.server) {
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
    if (c.mcp) {
        includes.push('mcp');
    }
    return includes;
}

/** Root-level template files a component combo ships. */
export function rootFilesForComponents(c) {
    if (c.localWeb) {
        return ['CLAUDE.md', 'code.md'];
    }
    const files = ['README.md', 'AGENTS.md', 'CLAUDE.md', 'code.md',
                   'install.sh', 'dev.sh'];
    if (c.server) {
        files.push('seed.sh');
    }
    return files;
}

/**
 * Whether the public site ships the app-marketing landing (store
 * buttons + download CTA) instead of the SaaS landing (signup CTA).
 * New projects store the decision in details.appLanding; legacy
 * manifests fall back to the preset that implied it.
 */
export function wantsAppLanding(details, preset) {
    if (typeof details?.appLanding === 'boolean') {
        return details.appLanding;
    }
    return preset === 'mobile-and-site';
}

// ─── Theme Generation ───────────────────────────────────────────────────────

function hexToHsl(hex) {
    hex = hex.replace(/^#/, '');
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

// WCAG relative luminance of an opaque '#RRGGBB'.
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

// `top` at `alpha` painted over `under`, both '#RRGGBB'.
function over(top, alpha, under) {
    return '#' + [1, 3, 5].map(i => {
        const t = parseInt(top.slice(i, i + 2), 16);
        const u = parseInt(under.slice(i, i + 2), 16);
        return Math.round(t * alpha + u * (1 - alpha))
            .toString(16).padStart(2, '0');
    }).join('');
}

// What the brand skin of the mobile app draws its tones on (the
// surfaces of BRAND in the app's src/theme/colors.ts, and the alpha of
// a tint in each mode). tests/scaffold.test.mjs runs the app's own
// contrast check over many colors, so a drift between the two fails.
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
// A hair over WCAG AA, so rounding a channel never lands below it.
const AA = 4.6;

// Text in this tone reads on every surface and on its own tint, and
// the ink reads on it when it is a solid fill.
function readsAsTone(hex, mode) {
    return contrast(mode.ink, hex) >= AA
        && mode.surfaces.every(s => contrast(hex, s) >= AA
            && contrast(hex, over(hex, mode.tint, s)) >= AA);
}

// White text reads on a gradient stop: plain, at 85% (captions) and
// inside a heroGlass tile (white at 16% over the stop).
function readsAsHero(hex) {
    return contrast(over('#FFFFFF', 0.85, hex), hex) >= AA
        && contrast('#FFFFFF', over('#FFFFFF', 0.16, hex)) >= AA;
}

// Same hue and saturation, lightness moved by `step` until it reads.
function fit(h, s, from, step, reads) {
    let l = from;
    while (l > 0 && l < 100 && !reads(hslToHex(h, s, l))) {
        l += step;
    }
    return hslToHex(h, s, Math.max(0, Math.min(100, l)));
}

/**
 * The tones of the mobile app's first skin, for any project color:
 * the hue is kept, the lightness moves until each tone passes the
 * app's contrast test (src/theme/colors.test.ts). The rest of each
 * palette (surfaces, success / warning / danger) lives in the app's
 * src/theme/colors.ts.
 */
export function mobileTones(hex) {
    const { h, s, l } = hexToHsl(hex);
    const light = c => readsAsTone(c, BRAND_LIGHT);
    const dark = c => readsAsTone(c, BRAND_DARK);
    // A neighbour on the wheel: contrast without clashing.
    const accentHue = (h + 310) % 360;
    const vivid = Math.max(s, 60);
    // A grey brand keeps a grey gradient.
    const endSat = s < 10 ? s : vivid;
    return {
        // The color itself when it already reads on the light surfaces.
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

function randomSecret(bytes = 32) {
    const a = new Uint8Array(bytes);
    // Node 19+ exposes globalThis.crypto.getRandomValues
    globalThis.crypto.getRandomValues(a);
    return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function generateThemeFromColor(hex) {
    const { h, s } = hexToHsl(hex);

    const light = {
        '--background': hsl(0, 0, 100),
        '--foreground': hsl(h, 10, 3.9),
        '--card': hsl(0, 0, 100),
        '--card-foreground': hsl(h, 10, 3.9),
        '--popover': hsl(0, 0, 100),
        '--popover-foreground': hsl(h, 10, 3.9),
        '--primary': hsl(h, s, 45),
        '--primary-foreground': hsl(0, 0, 98),
        '--secondary': hsl(h, Math.min(s, 10), 95.9),
        '--secondary-foreground': hsl(h, 10, 10),
        '--muted': hsl(h, Math.min(s, 10), 95.9),
        '--muted-foreground': hsl(h, 5, 46.1),
        '--accent': hsl(h, Math.min(s, 10), 95.9),
        '--accent-foreground': hsl(h, 10, 10),
        '--destructive': hsl(0, 84.2, 60.2),
        '--destructive-foreground': hsl(0, 0, 98),
        '--border': hsl(h, 10, 90),
        '--input': hsl(h, 10, 90),
        '--ring': hsl(h, s, 45),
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
        '--primary': hsl(h, s, 55),
        '--primary-foreground': hsl(h, 10, 5),
        '--secondary': hsl(h, 5, 15.9),
        '--secondary-foreground': hsl(0, 0, 98),
        '--muted': hsl(h, 5, 15.9),
        '--muted-foreground': hsl(h, 5, 64.9),
        '--accent': hsl(h, 5, 15.9),
        '--accent-foreground': hsl(0, 0, 98),
        '--destructive': hsl(0, 62.8, 30.6),
        '--destructive-foreground': hsl(0, 0, 98),
        '--border': hsl(h, 5, 15.9),
        '--input': hsl(h, 5, 15.9),
        '--ring': hsl(h, s, 55),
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

// ─── Replacements Builder ────────────────────────────────────────────────────

/**
 * Builds the full replacement map from project details.
 *
 * @param {object} details - Prompted project details
 * @param {string} details.name - Project display name
 * @param {string} details.slug - URL-safe project slug
 * @param {string} details.description - Short description
 * @param {string} details.domain - Production domain
 * @param {string} details.dbName - PostgreSQL database name
 * @param {string} details.adminEmail - Seed admin email
 * @param {string} details.adminPassword - Seed admin password
 * @param {string} details.apiPort - Admin API port (default "4000")
 * @param {string} details.siteApiPort - Site API port (default "4001")
 * @param {string} details.adminUiPort - Admin panel port (default "5173")
 * @param {string} details.sitePort - Public site port (default "3000")
 * @param {string} details.primaryColor - Hex color (e.g. "#2563eb")
 * @param {string} details.defaultTheme - "light", "dark", or "system"
 * @returns {Record<string, string>} Placeholder → value mapping
 */
/**
 * The hosts a project answers on in production, by piece. nginx, the
 * certificate and the checks after a deploy all go through this list.
 */
export function hostsFor(details) {
    const c = details.components;
    const { domain } = details;
    return [
        ...(c.site ? [domain] : []),
        ...(c.adminUi ? [`app.${domain}`] : []),
        ...(c.server ? [`api.${domain}`, `api-site.${domain}`] : [])
    ];
}

/** The systemd units of a project, by piece: misc/systemd/. */
export function unitsFor(details) {
    const c = details.components;
    return [
        ...(c.server ? ['api', 'site-api'] : []),
        ...(c.site ? ['site'] : [])
    ].map(name => `${details.slug}-${name}`);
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
        '{{PROJECT_SLUG_UPPER}}': details.slug
            .toUpperCase()
            .replace(/-/g, '_'),
        '{{PROJECT_SLUG_UNDERSCORE}}': details.slug.replace(/-/g, '_'),
        '{{PROJECT_DESCRIPTION}}': details.description,
        '{{DOMAIN}}': details.domain,
        '{{DB_NAME}}': details.dbName,
        // Older manifests never recorded the role / password.
        '{{DB_USER}}': details.dbUser ?? 'postgres',
        '{{DB_PASSWORD}}': details.dbPassword ?? 'postgres',
        '{{ADMIN_EMAIL}}': details.adminEmail,
        '{{ADMIN_PASSWORD}}': details.adminPassword,
        '{{API_PORT}}': details.apiPort,
        '{{SITE_API_PORT}}': details.siteApiPort,
        '{{ADMIN_UI_PORT}}': details.adminUiPort,
        '{{SITE_PORT}}': details.sitePort,
        '{{WEB_PORT}}': details.webPort,
        // Older manifests never recorded it.
        '{{WORKER_PORT}}': details.workerPort
            ?? String(+details.webPort + 1),
        '{{MCP_PORT}}': details.mcpPort
            ?? String(+details.webPort + 2),
        // Older manifests never recorded these three.
        // Production ports: the development ones unless set.
        '{{PROD_SITE_PORT}}': details.prodSitePort || details.sitePort,
        '{{PROD_API_PORT}}': details.prodApiPort || details.apiPort,
        '{{PROD_SITE_API_PORT}}':
            details.prodSiteApiPort || details.siteApiPort,
        '{{SERVER_USER}}': details.serverUser ?? 'ubuntu',
        '{{NODE_PATH}}': details.nodePath ?? '/usr/bin/node',
        '{{BUILDS_REPO}}': details.buildsRepo ?? '',
        '{{HOSTS}}': hosts.join(' '),
        '{{CERTBOT_NAMES}}': hosts.map(host => `-d ${host}`).join(' '),
        '{{UNITS}}': unitsFor(details).join(' '),
        '{{ENV_PREFIX}}': details.slug.toUpperCase()
            .replace(/-/g, '_').replace(/^(?=\d)/, '_'),
        '{{LIGHT_THEME_CSS}}': themeToCSS(theme.light),
        '{{DARK_THEME_CSS}}': themeToCSS(theme.dark),
        '{{DEFAULT_THEME}}': details.defaultTheme,
        '{{DEFAULT_LOCALE}}': details.locales[0],
        '{{LOCALE_LIST}}': details.locales
            .map((c, i) => `\`${c}\`${i ? '' : ' (default)'}`).join(', '),
        '{{DATE_FNS_NAMES}}': details.locales
            .map(c => LANGUAGES[c].dateFns).join(', '),
        '{{DATE_FNS_ENTRIES}}': details.locales
            .map(c => `'${c}': ${LANGUAGES[c].dateFns}`).join(',\n    '),
        '{{PRIMARY_COLOR}}': details.primaryColor,
        '{{BRAND_PRIMARY}}': tones.primary,
        '{{PRIMARY_COLOR_DARK}}': tones.primaryDark,
        '{{ACCENT_COLOR}}': tones.accent,
        '{{ACCENT_COLOR_DARK}}': tones.accentDark,
        '{{GRADIENT_START}}': tones.gradientStart,
        '{{GRADIENT_END}}': tones.gradientEnd,
        '{{IOS_BUNDLE_ID}}': details.iosBundleId,
        '{{ANDROID_PACKAGE}}': details.androidPackage,
        '{{MOBILE_SCHEME}}': details.mobileScheme,
        // Random secrets generated once per project. After scaffold,
        // the values are saved into the manifest so subsequent
        // `umpordez update` runs reuse them — otherwise every update
        // would regenerate the secret and break sessions / signed
        // URLs already issued by the running app.
        '{{CONTENT_SECRET}}': details.contentSecret ?? randomSecret(),
        '{{JWT_TOKEN_SECRET}}': details.jwtTokenSecret ?? randomSecret(),
        '{{SPLASH_ANIMATED}}':
            details.splashStyle === 'animated' ? 'true' : 'false',
        // Sign-in providers chosen at scaffold time. Email+password
        // always ships; these gate the extra buttons in the mobile
        // app. Default to enabled so legacy manifests (which never
        // recorded a choice) keep their current behavior on update.
        '{{AUTH_GOOGLE_ENABLED}}':
            details.authGoogle === false ? 'false' : 'true',
        '{{AUTH_APPLE_ENABLED}}':
            details.authApple === false ? 'false' : 'true',
        // app.json fragments — the expo-apple-authentication config
        // plugin adds the Sign in with Apple entitlement
        // unconditionally when listed, so when Apple is disabled the
        // plugin entry (and usesAppleSignIn) must disappear from the
        // JSON entirely, not just flip to false.
        '{{IOS_APPLE_SIGNIN_JSON}}': details.authApple === false
            ? ''
            : '\n            "usesAppleSignIn": true,',
        '{{APPLE_AUTH_PLUGIN_JSON}}': details.authApple === false
            ? ''
            : '\n            "expo-apple-authentication",',
        // In-app purchases chosen at scaffold time. Defaults to
        // enabled so legacy manifests (which never recorded a
        // choice) keep their current behavior on update. When
        // disabled, the expo-iap dependency / config plugin /
        // BILLING permission / require() all disappear — the iap
        // service and PremiumGate degrade to graceful no-ops.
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
            ? '// IAP disabled at scaffold time (`umpordez create`\n'
                + '// without in-app purchases) — expo-iap is not\n'
                + '// installed and every function below no-ops.\n'
                + 'const _iap: IAPNative | null = null;'
            : 'let _iap: IAPNative | null = null;\n'
                + 'try {\n'
                + '    // eslint-disable-next-line '
                + '@typescript-eslint/no-require-imports\n'
                + '    _iap = require(\'expo-iap\') as IAPNative;\n'
                + '} catch {\n'
                + '    console.info(\n'
                + '        \'[iap] expo-iap not available (Expo Go)'
                + ' — IAP disabled\'\n'
                + '    );\n'
                + '}',
    };
}

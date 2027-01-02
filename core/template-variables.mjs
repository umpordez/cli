import { LANGUAGES } from './languages.mjs';
import { brandPalette } from '../brand/color.mjs';
import { FLAT_COLORS } from '../brand/styles.mjs';
import { hostsFor, mobileApps, unitsFor } from './components.mjs';
import { generateThemeFromColor, mobileTones } from './theme.mjs';

function themeToCSS(vars, indent = '        ') {
    return Object.entries(vars)
        .map(([key, value]) => `${indent}${key}: ${value};`)
        .join('\n');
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
        '{{PROJECT_SLUG}}': details.slug,
        '{{MOBILE_DIR}}': mobileApps(details)[0].dir,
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
        '{{BRAND_BACKGROUND}}': FLAT_COLORS[details.brandStyle](
            brandPalette(details.primaryColor)
        ),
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
    };
}

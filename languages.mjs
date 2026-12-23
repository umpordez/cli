export const LANGUAGES = {
    'pt-BR': {
        name: 'Português (Brasil)', flag: '🇧🇷', dateFns: 'ptBR',
        apple: 'pt-BR', play: 'pt-BR'
    },
    en: {
        name: 'English', flag: '🇺🇸', dateFns: 'enUS',
        apple: 'en-US', play: 'en-US'
    },
    es: {
        name: 'Español', flag: '🇪🇸', dateFns: 'es',
        apple: 'es-MX', play: 'es-419'
    }
};

export const DEFAULT_LOCALES = ['pt-BR', 'en'];

export function parseLocales(value) {
    const codes = [value].flat().flatMap(v => v.split(','));
    return [...new Set(codes.map(c => c.trim()).filter(Boolean))];
}

const identifier = code => code.replace('-', '');
const key = code => code.includes('-') ? `'${code}'` : code;

const LOCALES_DIR = /^(.*\/i18n\/locales)\/([^/]+)\.ts$/;

export function applyLocales(files, locales) {
    const dirs = new Set();
    for (const rel of [...files.keys()]) {
        const [, dir, code] = rel.match(LOCALES_DIR) ?? [];
        if (dir) {
            dirs.add(dir);
            if (!locales.includes(code)) {
                files.delete(rel);
            }
        }
    }
    for (const dir of dirs) {
        files.set(
            `${dir}/index.ts`,
            Buffer.from(renderLocalesIndex(
                locales, /^(mobile|ui\/admin|web)\//.test(dir) ? '' : '.js'
            ))
        );
    }
}

function renderLocalesIndex(locales, ext) {
    const lines = fn => locales.map(fn).join(',\n');
    return `${locales.map(c => `import ${identifier(c)} from './${c}${ext}';`).join('\n')}

export const DEFAULT_LOCALE = '${locales[0]}';

export type Messages = typeof ${identifier(locales[0])};

export const LANGUAGES = {
${lines(c => `    ${key(c)}: { name: '${LANGUAGES[c].name}', `
        + `flag: '${LANGUAGES[c].flag}' }`)}
};

export type Locale = keyof typeof LANGUAGES;

export const LOCALES = Object.keys(LANGUAGES) as Locale[];

export const resources: Record<Locale, { translation: Messages }> = {
${lines(c => `    ${key(c)}: { translation: ${identifier(c)} }`)}
};

export function matchLocale(
    tags?: string | readonly string[] | null
): Locale {
    for (const tag of [tags ?? []].flat()) {
        const wanted = tag.toLowerCase();
        const language = wanted.split('-')[0];
        const found = LOCALES.find(l => l.toLowerCase() === wanted)
            ?? LOCALES.find(l => l.split('-')[0] === language);
        if (found) {
            return found;
        }
    }
    return DEFAULT_LOCALE;
}
`;
}

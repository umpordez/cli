/**
 * Languages the template ships translated. Every generated app (admin,
 * server, site, mobile) keeps its strings in `i18n/locales/<code>.ts`
 * and reads which ones exist from `i18n/locales/index.ts`, the file
 * renderLocalesIndex() writes.
 *
 * Adding a language to the CLI: one entry here + one `<code>.ts` next
 * to each existing `en.ts` in template/ (the tests list what's
 * missing).
 *
 * `apple` and `play` are the store locale the listing of a language
 * starts with: a block of the mobile app's store.config.json and a
 * folder of its fastlane/metadata/android/.
 */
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

/** Also what projects created before the choice existed ship. */
export const DEFAULT_LOCALES = ['pt-BR', 'en'];

/** "pt-BR, en" or ['pt-BR', 'en'] → unique codes, the default first. */
export function parseLocales(value) {
    const codes = [value].flat().flatMap(v => v.split(','));
    return [...new Set(codes.map(c => c.trim()).filter(Boolean))];
}

// 'pt-BR' → ptBR
const identifier = code => code.replace('-', '');
const key = code => code.includes('-') ? `'${code}'` : code;

const LOCALES_DIR = /^(.*\/i18n\/locales)\/([^/]+)\.ts$/;

/**
 * Drop the languages a project didn't pick and add each app's index.
 *
 * @param {Map<string, Buffer>} files - rendered project, edited in place
 */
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
            // Node's ESM resolution needs the extension; bundlers don't.
            Buffer.from(renderLocalesIndex(
                locales, /^(mobile|ui\/admin|web)\//.test(dir) ? '' : '.js'
            ))
        );
    }
}

function renderLocalesIndex(locales, ext) {
    const lines = fn => locales.map(fn).join(',\n');
    return `// Languages this app speaks. To add one: copy a file next to this one,
// translate it and list it here in the three places below.
${locales.map(c => `import ${identifier(c)} from './${c}${ext}';`).join('\n')}

export const DEFAULT_LOCALE = '${locales[0]}';

// The default language defines the keys: tsc reports any other
// language that is missing one.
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

/** Best language for a device / browser tag: "pt-PT" → "pt-BR". */
export function matchLocale(tag?: string | null): Locale {
    const wanted = (tag ?? '').toLowerCase();
    const language = wanted.split('-')[0];
    return LOCALES.find(l => l.toLowerCase() === wanted)
        ?? LOCALES.find(l => l.split('-')[0] === language)
        ?? DEFAULT_LOCALE;
}
`;
}

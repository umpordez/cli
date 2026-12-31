import 'dotenv/config';
import createApp from './create-app.js';
import { DEFAULT_LOCALE, resources } from './i18n/index.js';

const port = parseInt(process.env.PORT || '{{SITE_PORT}}', 10);

function starterTexts(value: unknown, key = ''): string[] {
    if (typeof value === 'string') {
        return value.includes('TODO') ? [key] : [];
    }
    if (typeof value !== 'object' || value === null) {
        return [];
    }
    return Object.entries(value).flatMap(([name, inner]) =>
        starterTexts(inner, key ? `${key}.${name}` : name)
    );
}

createApp().listen(port, () => {
    console.log(`Site running on http://localhost:${port}`);
    const starter = starterTexts(resources[DEFAULT_LOCALE].translation);
    if (starter.length) {
        console.warn(
            `[site] ${starter.length} texts of i18n/locales/ still say `
            + `TODO: ${starter.join(', ')}`
        );
    }
});

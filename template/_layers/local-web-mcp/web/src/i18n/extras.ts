import { resources, type Locale } from '../mcp/i18n/locales/index';

export const extras = (locale: Locale) => ({
    mcp: resources[locale].translation
});

import { resources, type Locale } from '../mcp/i18n/locales/index';

export const pieceTexts = (locale: Locale) => ({
    mcp: resources[locale].translation
});

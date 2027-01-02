import { resources as mcp } from '../mcp/i18n/locales/index';
import {
    resources as worker, type Locale
} from '../worker/i18n/locales/index';

export const pieceTexts = (locale: Locale) => ({
    worker: worker[locale].translation,
    mcp: mcp[locale].translation
});

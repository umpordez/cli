import { resources as mcp } from '../mcp/i18n/locales/index';
import {
    resources as worker, type Locale
} from '../worker/i18n/locales/index';

// The texts of the pieces this project has: every language spreads its
// own at the end. `umpordez add` writes this file.
export const extras = (locale: Locale) => ({
    worker: worker[locale].translation,
    mcp: mcp[locale].translation
});

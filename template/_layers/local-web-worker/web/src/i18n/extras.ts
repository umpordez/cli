import { resources, type Locale } from '../worker/i18n/locales/index';

export const extras = (locale: Locale) => ({
    worker: resources[locale].translation
});

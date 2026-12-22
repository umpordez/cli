import i18next from 'i18next';
import {
    DEFAULT_LOCALE,
    resources,
    type Locale,
    type Messages
} from './locales/index.js';

void i18next.init({
    resources,
    lng: DEFAULT_LOCALE,
    fallbackLng: DEFAULT_LOCALE,
    interpolation: { escapeValue: false }
});

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: 'translation';
        resources: { translation: Messages };
    }
}

export type ErrorKey = keyof Messages['errors'];

export function translator(locale: Locale) {
    return i18next.getFixedT(locale);
}

export type Translate = ReturnType<typeof translator>;

export * from './locales/index.js';

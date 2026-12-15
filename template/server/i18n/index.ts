/**
 * i18n for everything the API says to a person: error messages,
 * success messages and emails.
 *
 * Clients send `Accept-Language`; the context middleware turns it into
 * `context.locale` and `context.t`, so routes and models translate
 * with `context.t('messages.x')`. Errors don't even need that: throw
 * them by key and the error handler translates.
 */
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

/** `t` bound to a language. */
export function translator(locale: Locale) {
    return i18next.getFixedT(locale);
}

export type Translate = ReturnType<typeof translator>;

export * from './locales/index.js';

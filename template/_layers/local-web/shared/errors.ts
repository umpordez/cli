/** Every code has a text in web/src/i18n/locales, under `errors`. */
export const ERROR_CODES = [
    'invalid',
    'notFound',
    'forbidden',
    'internal'
] as const;

export type ErrorCode = typeof ERROR_CODES[number];

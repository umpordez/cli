export const ERROR_CODES = [
    'invalid',
    'notFound',
    'forbidden',
    'internal'
] as const;

export type ErrorCode = typeof ERROR_CODES[number];

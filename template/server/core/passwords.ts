import bcrypt from 'bcrypt';

export const MIN_PASSWORD_CHARS = 8;
export const MAX_PASSWORD_CHARS = 72;

const BCRYPT_ROUNDS = 12;
const UNUSABLE_HASH = bcrypt.hashSync(
    'nobody-has-this-password', BCRYPT_ROUNDS
);

export function hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function passwordMatches(
    password: string,
    hash: string | null | undefined
): Promise<boolean> {
    const matches = await bcrypt.compare(password, hash ?? UNUSABLE_HASH);
    return matches && !!hash;
}

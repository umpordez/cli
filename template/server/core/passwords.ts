import bcrypt from 'bcrypt';

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

const COST = 12;
const NOBODY = bcrypt.hashSync('nobody-has-this-password', COST);

export function hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, COST);
}

export async function passwordMatches(
    password: string,
    hash: string | null | undefined
): Promise<boolean> {
    const matches = await bcrypt.compare(password, hash ?? NOBODY);
    return matches && !!hash;
}

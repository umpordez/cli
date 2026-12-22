import Context from './context.js';
import logger from './logger.js';
import { loadConfig } from './config.js';

const SEED_ADMIN_EMAIL = '{{ADMIN_EMAIL}}';
const KNOWN_PASSWORDS = ['admin123', 'admin', 'password', 'change-me'];

export async function hasKnownPassword(email: string): Promise<boolean> {
    const { auth } = new Context();
    for (const password of KNOWN_PASSWORDS) {
        if (await auth.hasPassword(email, password)) {
            return true;
        }
    }
    return false;
}

export async function checkSeedAdminPassword(): Promise<void> {
    if (!loadConfig().isProduction) {
        return;
    }
    let isKnown: boolean;
    try {
        isKnown = await hasKnownPassword(SEED_ADMIN_EMAIL);
    } catch (err) {
        logger.error('{startup} could not check the admin password', err);
        return;
    }
    if (isKnown) {
        logger.error(
            `{startup} ${SEED_ADMIN_EMAIL} has a password everyone `
            + 'knows, so the server will not run. Give it a new one: '
            + 'ADMIN_PASSWORD=… npm run console -- --task=seed-admin '
            + `--email=${SEED_ADMIN_EMAIL}`
        );
        process.exit(1);
    }
}

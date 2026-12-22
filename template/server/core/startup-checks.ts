/**
 * Checks that run once, after the server is listening. They only log:
 * a failing check never takes the server down.
 */
import Context from './context.js';
import logger from './logger.js';
import { loadConfig } from './config.js';

// What seed.sh creates. Both are in the repository, so in production
// this pair lets anyone who read it sign in as platform admin.
const SEED_ADMIN_EMAIL = '{{ADMIN_EMAIL}}';
const SEED_ADMIN_PASSWORD = '{{ADMIN_PASSWORD}}';

export async function checkSeedAdminPassword(): Promise<void> {
    if (!loadConfig().isProduction) {
        return;
    }
    try {
        const isDefault = await new Context().auth.hasPassword(
            SEED_ADMIN_EMAIL,
            SEED_ADMIN_PASSWORD
        );
        if (isDefault) {
            logger.warn(
                `{startup} SECURITY: ${SEED_ADMIN_EMAIL} still has the `
                + 'password from seed.sh. Change it now, in the admin '
                + 'panel or with POST /api/user/change-password.'
            );
        }
    } catch (err) {
        logger.error('{startup} could not check the admin password', err);
    }
}

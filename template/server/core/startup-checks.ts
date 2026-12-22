import Context from './context.js';
import logger from './logger.js';
import { loadConfig } from './config.js';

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

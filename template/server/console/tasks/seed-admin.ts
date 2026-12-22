import crypto from 'node:crypto';
import type { ConsoleTask } from '../runner.js';
import logger from '#core/logger.js';
import { PASSWORD_MIN } from '#core/passwords.js';
import type { UserRow } from '#core/models/rows.js';
import { sendEmail, isEmailConfigured } from '#core/email.js';

const task: ConsoleTask = {
    name: 'seed-admin',
    description: 'Create the admin user, or give it a new ADMIN_PASSWORD',

    async run(context, args) {
        const email = typeof args.email === 'string' ? args.email : '';
        if (!email) {
            logger.error(
                'Usage: [ADMIN_PASSWORD=…] npm run console -- '
                + '--task=seed-admin --email=admin@example.com '
                + '[--name=Admin]'
            );
            process.exit(1);
        }

        const given = process.env.ADMIN_PASSWORD;
        const password = given || crypto.randomBytes(18).toString('base64url');
        if (password.length < PASSWORD_MIN) {
            logger.error(
                `ADMIN_PASSWORD needs ${PASSWORD_MIN}+ characters`
            );
            process.exit(1);
        }
        const name = typeof args.name === 'string' ? args.name : 'Admin';

        const existing = await context.auth.knex<UserRow>('users')
            .where({ email: email.toLowerCase().trim() })
            .first('id');
        if (existing && given) {
            await context.user.adminUpdate(existing.id, { password });
            logger.info(`User ${email} has a new password`);
            return;
        }
        if (existing) {
            logger.warn(`User ${email} already exists, skipping`);
            return;
        }

        const user = await context.user.create({
            email,
            password,
            name,
            role: 'admin',
            emailVerified: true
        });

        logger.info('Admin user created', {
            email,
            userId: user.id
        });
        if (!given) {
            console.log(
                `\n  Admin password: ${password}\n`
                + '  It is shown only now. Change it after the first '
                + 'login.\n'
            );
        }

        if (isEmailConfigured()) {
            try {
                await sendEmail(email, 'accountWelcome', {
                    user: { name }
                }, context.locale);
                logger.info('Welcome email sent', { email });
            } catch (error) {
                logger.error('Failed to send welcome email', {
                    error: error instanceof Error
                        ? error.message
                        : String(error)
                });
            }
        } else {
            logger.warn('Email not configured, skipping welcome email');
        }
    }
};

export default task;

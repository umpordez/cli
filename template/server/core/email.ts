import nodemailer, { type Mail } from 'nodemailer';
import fs from 'fs';
import path from 'node:path';
import _ from 'lodash';
import logger from './logger.js';
import {
    translator,
    type Locale,
    type Messages
} from '#root/i18n/index.js';
import dirname from '#root/dirname.js';

let _transporter: Mail | null = null;

function getTransporter(): Mail {
    if (!_transporter) {
        _transporter = nodemailer.createTransport({
            host: process.env.EMAIL_HOST,
            port: parseInt(process.env.EMAIL_PORT || '465', 10),
            secure: process.env.EMAIL_SECURE === 'true',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASSWORD
            }
        });
    }

    return _transporter;
}

type EmailTemplate = Exclude<
    keyof Messages['emails'], 'hello' | 'footer'
>;

/**
 * Render emails/<name>.html inside emails/_template.html. Templates are
 * lodash: `<%- x %>` escapes, `<%= x %>` doesn't.
 */
export function renderEmail(
    name: EmailTemplate,
    variables: Record<string, unknown>,
    locale: Locale
): string {
    const read = (file: string) =>
        fs.readFileSync(path.resolve(dirname, 'emails', file), 'utf-8');
    const shared = { ...variables, locale, t: translator(locale) };

    return _.template(read('_template.html'))({
        ...shared,
        styles: read('_styles.css'),
        content: _.template(read(`${name}.html`))(shared)
    });
}

export function isEmailConfigured(): boolean {
    return !!(
        process.env.EMAIL_HOST
        && process.env.EMAIL_USER
        && process.env.EMAIL_PASSWORD
    );
}

export async function sendEmail(
    to: string,
    templateName: EmailTemplate,
    variables: Record<string, unknown>,
    locale: Locale
): Promise<void> {
    const subject = translator(locale)(`emails.${templateName}.subject`);
    try {
        const html = renderEmail(templateName, variables, locale);

        await getTransporter().sendMail({
            from: `"${process.env.EMAIL_NAME}" <${process.env.EMAIL_FROM}>`,
            replyTo: process.env.EMAIL_REPLY_TO,
            to,
            subject,
            html
        });

        logger.info('Email sent', { to, subject, template: templateName });
    } catch (error) {
        logger.error('Failed to send email', {
            error: error instanceof Error ? error.message : String(error),
            to,
            subject,
            template: templateName
        });
        throw error;
    }
}

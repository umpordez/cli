import nodemailer, { type Mail } from 'nodemailer';
import fs from 'fs';
import path from 'node:path';
import _ from 'lodash';
import logger from './logger.js';
import { isPlaceholder } from './placeholder.js';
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

export type EmailTemplate = Exclude<
    keyof Messages['emails'], 'hello' | 'footer'
>;

const readPart = (file: string): string =>
    fs.readFileSync(path.resolve(dirname, 'emails', file), 'utf-8');

export function renderEmail(
    name: EmailTemplate,
    variables: Record<string, unknown>,
    locale: Locale
): string {
    const shared = { ...variables, locale, t: translator(locale) };

    return _.template(readPart('_template.html'))({
        ...shared,
        styles: readPart('_styles.css'),
        content: _.template(readPart(`${name}.html`))(shared)
    });
}

export function isEmailConfigured(): boolean {
    const { EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD } = process.env;
    return ![EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD].some(isPlaceholder);
}

export async function sendEmail(
    to: string,
    templateName: EmailTemplate,
    variables: Record<string, unknown>,
    locale: Locale
): Promise<void> {
    const subject = translator(locale)(`emails.${templateName}.subject`);
    const html = renderEmail(templateName, variables, locale);

    const started = Date.now();

    await getTransporter().sendMail({
        from: `"${process.env.EMAIL_NAME}" <${process.env.EMAIL_FROM}>`,
        replyTo: process.env.EMAIL_REPLY_TO,
        to,
        subject,
        html
    });

    logger.info(`{email} ${templateName} sent ${Date.now() - started}ms`, {
        to, subject
    });
}

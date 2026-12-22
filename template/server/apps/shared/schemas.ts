import type { Request } from 'express';
import { z } from 'zod';
import { ValidationError } from '#core/errors.js';
import { PASSWORD_MAX, PASSWORD_MIN } from '#core/passwords.js';
import type { ErrorKey } from '#root/i18n/index.js';

export const emailField = z.email('emailInvalid' satisfies ErrorKey)
    .max(255, 'emailInvalid' satisfies ErrorKey);

export const nameField = z.string('nameRequired' satisfies ErrorKey)
    .trim()
    .min(1, 'nameRequired' satisfies ErrorKey)
    .max(255, 'nameTooLong' satisfies ErrorKey);

export const passwordField = z.string('passwordRequired' satisfies ErrorKey)
    .min(PASSWORD_MIN, 'passwordTooShort' satisfies ErrorKey)
    .max(PASSWORD_MAX, 'passwordTooLong' satisfies ErrorKey);

export const uuidField = z.uuid('idInvalid' satisfies ErrorKey);

export const pageQuery = z.object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().max(200).default('')
});

export function uuidParam(req: Request, name: string): string {
    const id = uuidField.safeParse(req.params[name]);
    if (!id.success) {
        throw new ValidationError('idInvalid');
    }
    return id.data;
}

export function tokenParam(req: Request): string {
    const token = z.string().regex(/^[0-9a-f]{16,128}$/)
        .safeParse(req.params.token);
    if (!token.success) {
        throw new ValidationError('resetTokenInvalid');
    }
    return token.data;
}

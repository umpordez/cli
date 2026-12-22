import { z } from 'zod';
import { PASSWORD_MAX, PASSWORD_MIN } from '#core/passwords.js';
import type { ErrorKey } from '#root/i18n/index.js';

export const emailField = z.email('emailInvalid' satisfies ErrorKey);

export const nameField = z.string('nameRequired' satisfies ErrorKey)
    .min(1, 'nameRequired' satisfies ErrorKey);

export const passwordField = z.string('passwordRequired' satisfies ErrorKey)
    .min(PASSWORD_MIN, 'passwordTooShort' satisfies ErrorKey)
    .max(PASSWORD_MAX, 'passwordTooLong' satisfies ErrorKey);

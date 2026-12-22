import { z } from 'zod';
import type { ErrorKey } from '#root/i18n/index.js';

export const emailField = z.email('emailInvalid' satisfies ErrorKey);

export const nameField = z.string('nameRequired' satisfies ErrorKey)
    .min(1, 'nameRequired' satisfies ErrorKey);

export const passwordField = z.string('passwordRequired' satisfies ErrorKey)
    .min(6, 'passwordTooShort' satisfies ErrorKey);

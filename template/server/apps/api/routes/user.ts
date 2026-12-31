import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#apps-shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#apps-shared/middlewares/demand-user.js';
import { changePasswordLimit } from '#apps-shared/middlewares/rate-limit.js';
import { emailField, nameField, passwordField } from '#apps-shared/schemas.js';
import { buildHandler, signedIn } from '#apps-shared/utils.js';
import { ValidationError } from '#core/errors.js';
import logger from '#core/logger.js';
import { createS3Upload, deleteFromS3, IMAGES } from '#core/s3.js';
import type { ErrorKey } from '#i18n/index.js';
import { answerSession, refreshTokenOf, userWithAvatar } from '../session.js';

const router = express.Router();

const updateProfileSchema = z.object({
    name: nameField,
    email: emailField,
    current_password: z.string().optional()
});

const changePasswordSchema = z.object({
    current_password: z.string()
        .min(1, 'passwordRequired' satisfies ErrorKey),
    new_password: passwordField,
    refreshToken: z.string().optional()
});

const avatarUpload = createS3Upload({
    folder: req => `avatars/${signedIn(req).id}`,
    extensions: IMAGES,
    maxFileSize: 2 * 1024 * 1024
});

async function handleGetAccounts(req: Request, res: Response): Promise<void> {
    const accounts = await req.context.user.getAccounts(signedIn(req).id);
    res.json({ ok: true, accounts });
}

async function handleUpdateProfile(req: Request, res: Response): Promise<void> {
    const { name, email, current_password } =
        updateProfileSchema.parse(req.body);
    const user = await req.context.user.updateProfile(
        signedIn(req).id,
        { name, email, currentPassword: current_password }
    );
    res.json({ ok: true, user: await userWithAvatar(user) });
}

async function handleChangePassword(
    req: Request,
    res: Response
): Promise<void> {
    const { current_password, new_password, refreshToken } =
        changePasswordSchema.parse(req.body);
    const { id } = signedIn(req);
    await req.context.auth.changePassword(
        id,
        current_password,
        new_password,
        refreshTokenOf(req, refreshToken)
    );

    const token = req.context.auth.generateToken(id);
    res.json({
        ok: true,
        message: req.context.t('messages.passwordChanged'),
        ...answerSession(req, res, { token })
    });
}

async function changeAvatar(
    req: Request,
    res: Response,
    key: string | null
): Promise<void> {
    const { id } = signedIn(req);
    const { avatar_key: oldKey } = await req.context.user.findById(id);
    if (oldKey) {
        try {
            await deleteFromS3(oldKey);
        } catch (err) {
            logger.error('{user} failed to delete the old avatar', err);
        }
    }

    const user = await req.context.user.updateAvatar(id, key);
    res.json({ ok: true, user: await userWithAvatar(user) });
}

async function handleUploadAvatar(req: Request, res: Response): Promise<void> {
    const file = req.file as Express.MulterS3.File | undefined;
    if (!file) {
        throw new ValidationError('fileMissing');
    }
    await changeAvatar(req, res, file.key);
}

async function handleDeleteAvatar(req: Request, res: Response): Promise<void> {
    await changeAvatar(req, res, null);
}

router.get('/accounts', buildHandler(handleGetAccounts));
router.post('/update-profile', buildHandler(handleUpdateProfile));
router.post(
    '/change-password',
    changePasswordLimit,
    buildHandler(handleChangePassword)
);
router.post(
    '/avatar',
    avatarUpload.single('avatar'),
    buildHandler(handleUploadAvatar)
);
router.delete('/avatar', buildHandler(handleDeleteAvatar));

export default function makeEndpoint(app: Express): void {
    app.use(
        '/api/user',
        trySetUserByTokenMiddleware,
        demandUserMiddleware,
        router
    );
}

import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware from '#shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#shared/middlewares/demand-user.js';
import { buildHandler } from '#shared/utils.js';
import { ForbiddenError } from '#core/errors.js';
import { createS3Upload, generateSignedUrl, deleteFromS3 } from '#core/s3.js';
import logger from '#core/logger.js';

const router = express.Router();

const COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: (process.env.NODE_ENV === 'production' ? 'strict' : 'lax') as 'strict' | 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/'
};

function setAuthCookie(res: Response, token: string): void {
    res.cookie('auth_token', token, COOKIE_OPTIONS);
}

function clearAuthCookie(res: Response): void {
    res.clearCookie('auth_token', { path: '/' });
}

const loginSchema = z.object({
    email: z.string().email('Email inválido'),
    password: z.string().min(1, 'Senha é obrigatória')
});

const signupSchema = z.object({
    email: z.string().email('Email inválido'),
    password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres'),
    name: z.string().min(1, 'Nome é obrigatório'),
    account_name: z.string().optional()
});

const forgotPasswordSchema = z.object({
    email: z.string().email('Email inválido')
});

const resetPasswordSchema = z.object({
    password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres')
});

const updateProfileSchema = z.object({
    name: z.string().min(1, 'Nome é obrigatório'),
    email: z.string().email('Email inválido')
});

const changePasswordSchema = z.object({
    current_password: z.string().min(1, 'Senha atual é obrigatória'),
    new_password: z.string().min(6, 'Nova senha deve ter no mínimo 6 caracteres')
});

const avatarUpload = createS3Upload({
    folder: 'avatars',
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'],
    maxFileSize: 2 * 1024 * 1024, // 2MB
});

async function resolveAvatarUrl(avatarKey: string | null): Promise<string | null> {
    if (!avatarKey) return null;
    return generateSignedUrl(avatarKey, 3600);
}

async function userWithAvatar(user: any) {
    return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        avatar_url: await resolveAvatarUrl(user.avatar_key)
    };
}

async function handleLogin(req: Request, res: Response): Promise<void> {
    const { email, password } = loginSchema.parse(req.body);
    const result = await req.context.auth.login(email, password);

    setAuthCookie(res, result.token);
    const fullUser = await req.context.user.findById(result.user.id);
    res.json({ ok: true, user: await userWithAvatar(fullUser) });
}

async function handleSignup(req: Request, res: Response): Promise<void> {
    const { email, password, name, account_name } = signupSchema.parse(req.body);
    const result = await req.context.auth.signup({
        email, password, name, accountName: account_name
    });

    if (result.existingUser) {
        res.json({
            ok: true,
            existingUser: true,
            message: 'Uma nova conta foi criada. Como seu email já estava cadastrado, faça login para acessá-la.'
        });
        return;
    }

    setAuthCookie(res, result.token);
    res.json({ ok: true, user: result.user, account: result.account });
}

async function handleLogout(_req: Request, res: Response): Promise<void> {
    clearAuthCookie(res);
    res.json({ ok: true });
}

async function handleForgotPassword(req: Request, res: Response): Promise<void> {
    const { email } = forgotPasswordSchema.parse(req.body);
    await req.context.auth.forgotPassword(email);
    res.json({ ok: true, message: 'Se o email existir, você receberá um link de recuperação' });
}

async function handleValidateResetToken(req: Request, res: Response): Promise<void> {
    const valid = await req.context.auth.validateResetToken(req.params.token);
    res.json({ ok: valid });
}

async function handleResetPassword(req: Request, res: Response): Promise<void> {
    const { password } = resetPasswordSchema.parse(req.body);
    await req.context.auth.resetPassword(req.params.token, password);
    res.json({ ok: true, message: 'Senha alterada com sucesso' });
}

async function handleAuth(req: Request, res: Response): Promise<void> {
    const rawUser = req.user!;
    const fullUser = await req.context.user.findById(rawUser.id);
    const user = await userWithAvatar(fullUser);
    const accountId = req.query.account as string | undefined;

    if (!accountId) {
        res.json({ ok: true, user });
        return;
    }

    const userAccount = await req.context.user.getAccount(
        rawUser.id, accountId, rawUser.role
    );

    if (!userAccount) {
        throw new ForbiddenError('Acesso negado a esta conta');
    }

    res.json({ ok: true, user, account: userAccount.account, role: userAccount.role });
}

async function handleGetAccounts(req: Request, res: Response): Promise<void> {
    const accounts = await req.context.user.getAccounts(req.user!.id);
    res.json({ ok: true, accounts });
}

async function handleUpdateProfile(req: Request, res: Response): Promise<void> {
    const { name, email } = updateProfileSchema.parse(req.body);
    const user = await req.context.user.updateProfile(req.user!.id, { name, email });
    res.json({ ok: true, user });
}

async function handleChangePassword(req: Request, res: Response): Promise<void> {
    const { current_password, new_password } = changePasswordSchema.parse(req.body);
    await req.context.auth.changePassword(req.user!.id, current_password, new_password);
    res.json({ ok: true, message: 'Senha alterada com sucesso' });
}

async function handleUploadAvatar(req: Request, res: Response): Promise<void> {
    const file = req.file as Express.MulterS3.File | undefined;

    if (!file) {
        res.status(400).json({ ok: false, message: 'Nenhuma imagem enviada' });
        return;
    }

    // Delete old avatar from S3 if exists
    const currentUser = await req.context.user.findById(req.user!.id);
    if (currentUser.avatar_key) {
        try {
            await deleteFromS3(currentUser.avatar_key);
        } catch (err) {
            logger.error('{auth} failed to delete old avatar', err);
        }
    }

    const user = await req.context.user.updateAvatar(req.user!.id, file.key);
    res.json({ ok: true, user: await userWithAvatar(user) });
}

async function handleDeleteAvatar(req: Request, res: Response): Promise<void> {
    const currentUser = await req.context.user.findById(req.user!.id);

    if (currentUser.avatar_key) {
        try {
            await deleteFromS3(currentUser.avatar_key);
        } catch (err) {
            logger.error('{auth} failed to delete avatar', err);
        }
    }

    const user = await req.context.user.updateAvatar(req.user!.id, null);
    res.json({ ok: true, user: await userWithAvatar(user) });
}

router.post('/login', buildHandler(handleLogin));
router.post('/signup', buildHandler(handleSignup));
router.post('/logout', buildHandler(handleLogout));
router.post('/forgot-password', buildHandler(handleForgotPassword));
router.get('/reset-password/:token', buildHandler(handleValidateResetToken));
router.post('/reset-password/:token', buildHandler(handleResetPassword));

router.get('/auth', trySetUserByTokenMiddleware, demandUserMiddleware, buildHandler(handleAuth));
router.get('/user/accounts', trySetUserByTokenMiddleware, demandUserMiddleware, buildHandler(handleGetAccounts));
router.post('/user/update-profile', trySetUserByTokenMiddleware, demandUserMiddleware, buildHandler(handleUpdateProfile));
router.post('/user/change-password', trySetUserByTokenMiddleware, demandUserMiddleware, buildHandler(handleChangePassword));
router.post('/user/avatar', trySetUserByTokenMiddleware, demandUserMiddleware, avatarUpload.single('avatar'), buildHandler(handleUploadAvatar));
router.delete('/user/avatar', trySetUserByTokenMiddleware, demandUserMiddleware, buildHandler(handleDeleteAvatar));

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}

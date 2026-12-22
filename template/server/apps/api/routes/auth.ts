import type {
    CookieOptions,
    Express,
    Request,
    Response
} from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#shared/middlewares/demand-user.js';
import {
    changePasswordLimit,
    forgotPasswordLimit,
    loginLimit,
    resetPasswordLimit,
    signupLimit,
    tokenLimit
} from '#shared/middlewares/rate-limit.js';
import {
    emailField,
    nameField,
    passwordField,
    tokenParam,
    uuidField
} from '#shared/schemas.js';
import { buildHandler, signedIn } from '#shared/utils.js';
import {
    ForbiddenError,
    UnauthorizedError,
    ValidationError
} from '#core/errors.js';
import { ACCESS_TOKEN_TTL_SECONDS } from '#core/models/auth.js';
import {
    createS3Upload,
    deleteFromS3,
    generateSignedUrl,
    IMAGES
} from '#core/s3.js';
import logger from '#core/logger.js';
import type { ErrorKey } from '#root/i18n/index.js';
import {
    verifyAppleIdToken,
    verifyGoogleIdToken,
    exchangeGoogleCode
} from '#core/oauth.js';

const router = express.Router();

const DAY = 24 * 60 * 60 * 1000;
const ACCESS_COOKIE = 'auth_token';
const REFRESH_COOKIE = 'refresh_token';
const REFRESH_COOKIE_PATH = '/api';

function cookieOptions(path: string, maxAge: number): CookieOptions {
    const isProduction = process.env.NODE_ENV === 'production';
    return {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'strict' : 'lax',
        maxAge,
        path
    };
}

interface SessionTokens {
    token: string;
    refreshToken?: string | undefined;
}

function isBrowser(req: Request): boolean {
    return typeof req.headers.origin === 'string';
}

function answerSession(
    req: Request,
    res: Response,
    tokens: SessionTokens
): Partial<SessionTokens> {
    if (!isBrowser(req)) {
        return tokens;
    }
    res.cookie(
        ACCESS_COOKIE,
        tokens.token,
        cookieOptions('/', ACCESS_TOKEN_TTL_SECONDS * 1000)
    );
    if (tokens.refreshToken) {
        res.cookie(
            REFRESH_COOKIE,
            tokens.refreshToken,
            cookieOptions(REFRESH_COOKIE_PATH, 60 * DAY)
        );
    }
    return {};
}

function clearSessionCookies(res: Response): void {
    res.clearCookie(ACCESS_COOKIE, { path: '/' });
    res.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
}

const cookies = z.object({ [REFRESH_COOKIE]: z.string().min(10) }).partial();

function refreshTokenOf(req: Request, fromBody?: string): string | undefined {
    return fromBody ?? cookies.safeParse(req.cookies).data?.[REFRESH_COOKIE];
}

const loginSchema = z.object({
    email: emailField,
    password: z.string()
        .min(1, 'passwordRequired' satisfies ErrorKey)
});

const signupSchema = z.object({
    email: emailField,
    password: passwordField,
    name: nameField,
    account_name: nameField.optional()
});

const accountQuery = z.object({ account: uuidField.optional() });

const forgotPasswordSchema = z.object({
    email: emailField
});

const resetPasswordSchema = z.object({
    password: passwordField
});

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

const refreshSchema = z.object({
    refreshToken: z.string()
        .min(10, 'refreshTokenInvalid' satisfies ErrorKey)
        .optional()
});

const avatarUpload = createS3Upload({
    folder: req => `avatars/${signedIn(req).id}`,
    extensions: IMAGES,
    maxFileSize: 2 * 1024 * 1024
});

async function resolveAvatarUrl(
    avatarKey: string | null
): Promise<string | null> {
    if (!avatarKey) {
        return null;
    }
    return generateSignedUrl(avatarKey, 3600);
}

interface Profile {
    id: string;
    email: string;
    name: string;
    role: string;
    avatar_key: string | null;
    utc_email_verified_on: Date | null;
}

async function userWithAvatar(user: Profile) {
    return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        email_verified: !!user.utc_email_verified_on,
        avatar_url: await resolveAvatarUrl(user.avatar_key)
    };
}

async function startSession(
    req: Request,
    res: Response,
    userId: string
): Promise<Partial<SessionTokens>> {
    const userAgent = req.headers['user-agent']?.slice(0, 512);
    return answerSession(req, res, {
        token: req.context.auth.generateToken(userId),
        refreshToken: await req.context.auth.issueRefreshToken(
            userId,
            userAgent
        )
    });
}

async function handleLogin(req: Request, res: Response): Promise<void> {
    const { email, password } = loginSchema.parse(req.body);
    const { user } = await req.context.auth.login(email, password);

    const profile = await req.context.user.findById(user.id);
    res.json({
        ok: true,
        user: await userWithAvatar(profile),
        ...await startSession(req, res, user.id)
    });
}

async function handleSignup(req: Request, res: Response): Promise<void> {
    const { email, password, name, account_name } =
        signupSchema.parse(req.body);
    const { user, account } = await req.context.auth.signup({
        email, password, name, accountName: account_name
    });

    res.json({
        ok: true,
        user,
        account,
        ...await startSession(req, res, user.id)
    });
}

async function handleLogout(req: Request, res: Response): Promise<void> {
    clearSessionCookies(res);
    const { refreshToken } = refreshSchema.parse(req.body ?? {});
    const session = refreshTokenOf(req, refreshToken);
    if (session) {
        await req.context.auth.revokeRefreshToken(session);
    }
    res.json({ ok: true });
}

async function handleRefresh(
    req: Request,
    res: Response
): Promise<void> {
    const { refreshToken } = refreshSchema.parse(req.body ?? {});
    const session = refreshTokenOf(req, refreshToken);
    if (!session) {
        throw new UnauthorizedError('refreshTokenInvalid');
    }

    const { user, ...tokens } =
        await req.context.auth.rotateRefreshToken(session);
    res.json({ ok: true, user, ...answerSession(req, res, tokens) });
}

const appleMobileSchema = z.object({
    id_token: z.string().min(10),
    firstName: z.string().nullable().optional(),
    lastName:  z.string().nullable().optional()
});

async function handleAppleMobile(
    req: Request,
    res: Response
): Promise<void> {
    const { id_token, firstName, lastName } = appleMobileSchema.parse(
        req.body
    );

    const audience = process.env.APPLE_BUNDLE_ID;
    if (!audience) {
        throw new ValidationError('appleNotConfigured');
    }

    let verified;
    try {
        verified = await verifyAppleIdToken(id_token, audience);
    } catch (err) {
        logger.error('{auth} apple id_token verification failed', err);
        throw new ForbiddenError('appleTokenInvalid');
    }

    if (!verified.email) {
        throw new ValidationError('appleEmailMissing');
    }

    const fullName = [firstName, lastName]
        .filter(Boolean)
        .join(' ')
        .trim() || null;

    const user = await req.context.auth.findOrCreateOAuthUser({
        provider: 'apple',
        providerUserId: verified.sub,
        email: verified.email,
        name: fullName
    });

    const profile = await req.context.user.findById(user.id);
    res.json({
        ok: true,
        user: await userWithAvatar(profile),
        ...await startSession(req, res, user.id)
    });
}

function googleAuthUrl(state: string): string {
    const params = new URLSearchParams({
        client_id: process.env.GOOGLE_WEB_CLIENT_ID ?? '',
        redirect_uri:
            process.env.GOOGLE_REDIRECT_URI
            ?? 'http://localhost:{{API_PORT}}/api/auth/google/callback',
        response_type: 'code',
        scope: 'openid email profile',
        state,
        access_type: 'offline',
        prompt: 'select_account'
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function handleGoogleAppRedirect(
    _req: Request,
    res: Response
): Promise<void> {
    if (!process.env.GOOGLE_WEB_CLIENT_ID) {
        throw new ValidationError('googleNotConfigured');
    }
    const state = Buffer
        .from(JSON.stringify({ kind: 'app' }))
        .toString('base64url');
    res.redirect(googleAuthUrl(state));
}

async function handleGoogleCallback(
    req: Request,
    res: Response
): Promise<void> {
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;
    if (!code) {
        res.status(400).send('Missing code');
        return;
    }

    let parsedState: { kind?: string } = {};
    try {
        if (state) {
            parsedState = JSON.parse(
                Buffer.from(state, 'base64url').toString('utf8')
            );
        }
    } catch (err) {
        logger.error('{auth} google state parse error', err);
    }

    const clientId = process.env.GOOGLE_WEB_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_WEB_CLIENT_SECRET;
    const redirectUri =
        process.env.GOOGLE_REDIRECT_URI
        ?? 'http://localhost:{{API_PORT}}/api/auth/google/callback';
    const mobileScheme = process.env.MOBILE_SCHEME ?? '{{MOBILE_SCHEME}}';

    if (!clientId || !clientSecret) {
        throw new ValidationError('googleNotConfigured');
    }

    let idToken: string;
    try {
        const exchanged = await exchangeGoogleCode({
            code,
            clientId,
            clientSecret,
            redirectUri
        });
        idToken = exchanged.id_token;
    } catch (err) {
        logger.error('{auth} google code exchange failed', err);
        const errMsg = encodeURIComponent(
            req.context.t('errors.googleFailed')
        );
        if (parsedState.kind === 'app') {
            res.redirect(`${mobileScheme}://auth?error=${errMsg}`);
            return;
        }
        res.status(400).send('Auth failed');
        return;
    }

    let verified;
    try {
        verified = await verifyGoogleIdToken(idToken, clientId);
    } catch (err) {
        logger.error('{auth} google id_token verify failed', err);
        const errMsg = encodeURIComponent(
            req.context.t('errors.googleFailed')
        );
        if (parsedState.kind === 'app') {
            res.redirect(`${mobileScheme}://auth?error=${errMsg}`);
            return;
        }
        res.status(403).send('Invalid token');
        return;
    }

    const user = await req.context.auth.findOrCreateOAuthUser({
        provider: 'google',
        providerUserId: verified.sub,
        email: verified.email,
        name: verified.name ?? null,
        avatarUrl: verified.picture ?? null
    });

    const tokens = {
        token: req.context.auth.generateToken(user.id),
        refreshToken: await req.context.auth.issueRefreshToken(user.id)
    };

    if (parsedState.kind === 'app') {
        const url = `${mobileScheme}://auth`
            + `?token=${encodeURIComponent(tokens.token)}`
            + `&refreshToken=${encodeURIComponent(tokens.refreshToken)}`;
        res.redirect(url);
        return;
    }

    res.cookie(
        ACCESS_COOKIE,
        tokens.token,
        cookieOptions('/', ACCESS_TOKEN_TTL_SECONDS * 1000)
    );
    res.redirect(
        process.env.BASE_UI_URL ?? 'http://localhost:{{ADMIN_UI_PORT}}'
    );
}

async function handleForgotPassword(
    req: Request,
    res: Response
): Promise<void> {
    const { email } = forgotPasswordSchema.parse(req.body);
    await req.context.auth.forgotPassword(email);
    res.json({
        ok: true,
        message: req.context.t('messages.resetLinkSent')
    });
}

async function handleValidateResetToken(
    req: Request,
    res: Response
): Promise<void> {
    const valid = await req.context.auth.validateResetToken(
        tokenParam(req)
    );
    res.json({ ok: valid });
}

async function handleResetPassword(req: Request, res: Response): Promise<void> {
    const { password } = resetPasswordSchema.parse(req.body);
    await req.context.auth.resetPassword(tokenParam(req), password);
    res.json({
        ok: true,
        message: req.context.t('messages.passwordChanged')
    });
}

async function handleVerifyEmail(req: Request, res: Response): Promise<void> {
    await req.context.auth.verifyEmail(tokenParam(req));
    res.json({
        ok: true,
        message: req.context.t('messages.emailVerified')
    });
}

async function handleAuth(req: Request, res: Response): Promise<void> {
    const rawUser = signedIn(req);
    const fullUser = await req.context.user.findById(rawUser.id);
    const user = await userWithAvatar(fullUser);
    const { account: accountId } = accountQuery.parse(req.query);

    if (!accountId) {
        res.json({ ok: true, user });
        return;
    }

    const userAccount = await req.context.user.getAccount(
        rawUser.id, accountId, rawUser.role
    );

    if (!userAccount) {
        throw new ForbiddenError('accountForbidden');
    }

    res.json({
        ok: true,
        user,
        account: userAccount.account,
        role: userAccount.role
    });
}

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

async function handleUploadAvatar(req: Request, res: Response): Promise<void> {
    const file = req.file as Express.MulterS3.File | undefined;

    if (!file) {
        throw new ValidationError('fileMissing');
    }

    const currentUser = await req.context.user.findById(signedIn(req).id);
    if (currentUser.avatar_key) {
        try {
            await deleteFromS3(currentUser.avatar_key);
        } catch (err) {
            logger.error('{auth} failed to delete old avatar', err);
        }
    }

    const user = await req.context.user.updateAvatar(
        signedIn(req).id,
        file.key
    );
    res.json({ ok: true, user: await userWithAvatar(user) });
}

async function handleDeleteAvatar(req: Request, res: Response): Promise<void> {
    const currentUser = await req.context.user.findById(signedIn(req).id);

    if (currentUser.avatar_key) {
        try {
            await deleteFromS3(currentUser.avatar_key);
        } catch (err) {
            logger.error('{auth} failed to delete avatar', err);
        }
    }

    const user = await req.context.user.updateAvatar(signedIn(req).id, null);
    res.json({ ok: true, user: await userWithAvatar(user) });
}

router.post('/login', loginLimit, buildHandler(handleLogin));
router.post('/signup', signupLimit, buildHandler(handleSignup));
router.post('/logout', buildHandler(handleLogout));
router.post('/auth/refresh', tokenLimit, buildHandler(handleRefresh));
router.post(
    '/auth/apple/mobile',
    tokenLimit,
    buildHandler(handleAppleMobile)
);
router.get('/auth/google/app', buildHandler(handleGoogleAppRedirect));
router.get(
    '/auth/google/callback',
    tokenLimit,
    buildHandler(handleGoogleCallback)
);
router.post(
    '/forgot-password',
    forgotPasswordLimit,
    buildHandler(handleForgotPassword)
);
router.get(
    '/reset-password/:token',
    resetPasswordLimit,
    buildHandler(handleValidateResetToken)
);
router.post(
    '/reset-password/:token',
    resetPasswordLimit,
    buildHandler(handleResetPassword)
);

router.post(
    '/verify-email/:token',
    resetPasswordLimit,
    buildHandler(handleVerifyEmail)
);

router.get(
    '/auth',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(handleAuth)
);
router.get(
    '/user/accounts',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(handleGetAccounts)
);
router.post(
    '/user/update-profile',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(handleUpdateProfile)
);
router.post(
    '/user/change-password',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    changePasswordLimit,
    buildHandler(handleChangePassword)
);
router.post(
    '/user/avatar',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    avatarUpload.single('avatar'),
    buildHandler(handleUploadAvatar)
);
router.delete(
    '/user/avatar',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(handleDeleteAvatar)
);

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}

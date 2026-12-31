import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#apps-shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#apps-shared/middlewares/demand-user.js';
import {
    forgotPasswordLimit,
    loginLimit,
    resetPasswordLimit,
    signupLimit,
    tokenLimit
} from '#apps-shared/middlewares/rate-limit.js';
import {
    emailField,
    nameField,
    passwordField,
    tokenParam,
    uuidField
} from '#apps-shared/schemas.js';
import { buildHandler, signedIn } from '#apps-shared/utils.js';
import { ForbiddenError, UnauthorizedError } from '#core/errors.js';
import type { ErrorKey } from '#i18n/index.js';
import {
    answerSession,
    answerSignIn,
    clearSessionCookies,
    refreshTokenOf,
    startSession,
    userWithAvatar
} from '../session.js';

const router = express.Router();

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

const refreshSchema = z.object({
    refreshToken: z.string()
        .min(10, 'refreshTokenInvalid' satisfies ErrorKey)
        .optional()
});

async function handleLogin(req: Request, res: Response): Promise<void> {
    const { email, password } = loginSchema.parse(req.body);
    const { user } = await req.context.auth.login(email, password);

    await answerSignIn(req, res, user.id);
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
    const profile = await req.context.user.findById(user.id);
    res.json({
        ok: true,
        user: await userWithAvatar(profile),
        ...answerSession(req, res, tokens)
    });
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

router.post('/login', loginLimit, buildHandler(handleLogin));
router.post('/signup', signupLimit, buildHandler(handleSignup));
router.post('/logout', buildHandler(handleLogout));
router.post('/auth/refresh', tokenLimit, buildHandler(handleRefresh));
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
export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}

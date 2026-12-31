import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#apps-shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#apps-shared/middlewares/demand-user.js';
import demandAdminUserMiddleware
    from '#apps-shared/middlewares/demand-admin-user.js';
import {
    emailField,
    nameField,
    pageQuery,
    passwordField,
    uuidParam
} from '#apps-shared/schemas.js';
import { buildHandler, signedIn } from '#apps-shared/utils.js';

const router = express.Router();

const createUserSchema = z.object({
    name: nameField,
    email: emailField,
    password: passwordField,
    role: z.enum(['admin', 'user']).default('user')
});

const updateUserSchema = z.object({
    name: nameField,
    email: emailField,
    role: z.enum(['admin', 'user']).optional(),
    password: passwordField.optional()
});

async function handleGetDashboard(req: Request, res: Response): Promise<void> {
    const data = await req.context.account.getDashboardStats();
    res.json({ ok: true, ...data });
}

async function handleGetAccounts(req: Request, res: Response): Promise<void> {
    const result = await req.context.account.list(
        pageQuery.parse(req.query)
    );
    res.json({ ok: true, ...result });
}

async function handleGetUsers(req: Request, res: Response): Promise<void> {
    const result = await req.context.user.list(pageQuery.parse(req.query));
    res.json({ ok: true, ...result });
}

async function handleCreateUser(req: Request, res: Response): Promise<void> {
    const data = createUserSchema.parse(req.body);
    const user = await req.context.user.create(data);
    res.json({ ok: true, user });
}

async function handleUpdateUser(req: Request, res: Response): Promise<void> {
    const data = updateUserSchema.parse(req.body);
    const user = await req.context.user.adminUpdate(
        uuidParam(req, 'id'),
        data
    );
    res.json({ ok: true, user });
}

async function handleDeleteUser(req: Request, res: Response): Promise<void> {
    await req.context.user.delete(uuidParam(req, 'id'), signedIn(req).id);
    res.json({ ok: true });
}

router.get('/dashboard', buildHandler(handleGetDashboard));
router.get('/accounts', buildHandler(handleGetAccounts));
router.get('/users', buildHandler(handleGetUsers));
router.post('/users', buildHandler(handleCreateUser));
router.post('/users/:id', buildHandler(handleUpdateUser));
router.delete('/users/:id', buildHandler(handleDeleteUser));

export default function makeEndpoint(app: Express): void {
    app.use(
        '/api/admin',
        trySetUserByTokenMiddleware,
        demandUserMiddleware,
        demandAdminUserMiddleware,
        router
    );
}

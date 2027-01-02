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

async function sendDashboard(req: Request, res: Response): Promise<void> {
    const data = await req.context.account.getDashboardStats();
    res.json({ ok: true, ...data });
}

async function listAccounts(req: Request, res: Response): Promise<void> {
    const result = await req.context.account.list(
        pageQuery.parse(req.query)
    );
    res.json({ ok: true, ...result });
}

async function listUsers(req: Request, res: Response): Promise<void> {
    const result = await req.context.user.list(pageQuery.parse(req.query));
    res.json({ ok: true, ...result });
}

async function createUser(req: Request, res: Response): Promise<void> {
    const data = createUserSchema.parse(req.body);
    const user = await req.context.user.create(data);
    res.json({ ok: true, user });
}

async function updateUser(req: Request, res: Response): Promise<void> {
    const data = updateUserSchema.parse(req.body);
    const user = await req.context.user.adminUpdate(
        uuidParam(req, 'id'),
        data
    );
    res.json({ ok: true, user });
}

async function deleteUser(req: Request, res: Response): Promise<void> {
    await req.context.user.delete(uuidParam(req, 'id'), signedIn(req).id);
    res.json({ ok: true });
}

router.get('/dashboard', buildHandler(sendDashboard));
router.get('/accounts', buildHandler(listAccounts));
router.get('/users', buildHandler(listUsers));
router.post('/users', buildHandler(createUser));
router.post('/users/:id', buildHandler(updateUser));
router.delete('/users/:id', buildHandler(deleteUser));

export default function makeEndpoint(app: Express): void {
    app.use(
        '/api/admin',
        trySetUserByTokenMiddleware,
        demandUserMiddleware,
        demandAdminUserMiddleware,
        router
    );
}

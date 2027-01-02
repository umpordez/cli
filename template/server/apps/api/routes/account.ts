import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#apps-shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#apps-shared/middlewares/demand-user.js';
import demandAccountAccessMiddleware
    from '#apps-shared/middlewares/demand-account-access.js';
import demandAccountRole from '#apps-shared/middlewares/demand-account-role.js';
import {
    emailField,
    nameField,
    pageQuery,
    uuidParam
} from '#apps-shared/schemas.js';
import { accountOf, buildHandler, signedIn } from '#apps-shared/utils.js';

const router = express.Router();
const demandManager = demandAccountRole('owner', 'manager');

const updateSettingsSchema = z.object({
    name: nameField,
    settings: z.record(z.string(), z.unknown()).optional()
});

const addMemberSchema = z.object({
    email: emailField,
    role: z.enum(['owner', 'manager', 'user']).default('user'),
    name: nameField.optional()
});

const updateMemberRoleSchema = z.object({
    role: z.enum(['owner', 'manager', 'user'])
});

async function sendDashboard(req: Request, res: Response): Promise<void> {
    const dashboard = await req.context.account.getAccountDashboard(
        accountOf(req).id
    );

    res.json({
        ok: true,
        accountId: accountOf(req).id,
        ...dashboard
    });
}

async function sendSettings(req: Request, res: Response): Promise<void> {
    const account = await req.context.account.findById(accountOf(req).id);
    res.json({ ok: true, account });
}

async function updateSettings(
    req: Request,
    res: Response
): Promise<void> {
    const data = updateSettingsSchema.parse(req.body);
    const account = await req.context.account.update(accountOf(req).id, data);
    res.json({ ok: true, account });
}

async function deleteAccount(req: Request, res: Response): Promise<void> {
    await req.context.account.delete(
        accountOf(req).id,
        signedIn(req).id,
        accountOf(req).role
    );
    res.json({ ok: true });
}

async function listMembers(req: Request, res: Response): Promise<void> {
    const result = await req.context.account.listMembers(
        accountOf(req).id,
        pageQuery.parse(req.query)
    );
    res.json({ ok: true, ...result });
}

async function addMember(req: Request, res: Response): Promise<void> {
    const data = addMemberSchema.parse(req.body);
    const { id, role } = accountOf(req);
    const member = await req.context.account.addMember(
        id,
        data,
        { name: signedIn(req).name, role }
    );
    res.json({ ok: true, member });
}

async function updateMemberRole(
    req: Request,
    res: Response
): Promise<void> {
    const { role } = updateMemberRoleSchema.parse(req.body);
    await req.context.account.updateMemberRole(
        accountOf(req).id,
        uuidParam(req, 'userId'),
        role,
        accountOf(req).role
    );
    res.json({ ok: true });
}

async function removeMember(req: Request, res: Response): Promise<void> {
    await req.context.account.removeMember(
        accountOf(req).id,
        uuidParam(req, 'userId')
    );
    res.json({ ok: true });
}

router.get('/dashboard', buildHandler(sendDashboard));
router.get('/settings', buildHandler(sendSettings));
router.post(
    '/settings',
    demandManager,
    buildHandler(updateSettings)
);
router.delete('/delete', buildHandler(deleteAccount));
router.get('/members', buildHandler(listMembers));
router.post('/members', demandManager, buildHandler(addMember));
router.post(
    '/members/:userId',
    demandManager,
    buildHandler(updateMemberRole)
);
router.delete(
    '/members/:userId',
    demandManager,
    buildHandler(removeMember)
);

export default function makeEndpoint(app: Express): void {
    app.use(
        '/api/account/:accountId',
        trySetUserByTokenMiddleware,
        demandUserMiddleware,
        demandAccountAccessMiddleware,
        router
    );
}

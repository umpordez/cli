import type { Request, Response, NextFunction } from 'express';

export default async function demandAccountAccess(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    if (!req.user) {
        res.status(401).json({
            ok: false,
            message: 'Authentication required'
        });
        return;
    }

    const accountId = req.params.accountId || (req.query.accountId as string);

    if (!accountId) {
        res.status(400).json({
            ok: false,
            message: 'Account ID is required'
        });
        return;
    }

    // Admin users have access to all accounts
    if (req.user.role === 'admin') {
        req.accountId = accountId;
        req.accountRole = 'admin';
        next();
        return;
    }

    // Check user has access to this account
    const userAccount = await req.context.user.getAccount(
        req.user.id,
        accountId,
        req.user.role
    );

    if (!userAccount) {
        res.status(403).json({
            ok: false,
            message: 'Access to this account is forbidden'
        });
        return;
    }

    req.accountId = accountId;
    req.accountRole = userAccount.role;
    next();
}

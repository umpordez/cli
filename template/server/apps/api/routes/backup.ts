import type { Express, Request, Response } from 'express';
import express from 'express';
import trySetUserByTokenMiddleware
    from '#shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#shared/middlewares/demand-user.js';
import { buildHandler } from '#shared/utils.js';
import {
    generatePutUrl,
    generateSignedUrl,
    copyS3Object,
    deleteFromS3,
    headS3Object
} from '#core/s3.js';
import { AppError } from '#core/errors.js';
import logger from '#core/logger.js';

const router = express.Router();

function realKey(userId: string): string {
    return `user/${userId}/data.json`;
}
function stagingKey(userId: string): string {
    return `user/${userId}/data.json.tmp`;
}

const URL_TTL_S = 600;

async function handleInfo(req: Request, res: Response): Promise<void> {
    const head = await headS3Object(realKey(req.user!.id));
    if (!head) {
        res.json({ ok: true, exists: false });
        return;
    }
    res.json({
        ok: true,
        exists: true,
        size: head.size,
        lastModified: head.lastModified
    });
}

async function handleUploadUrl(
    req: Request,
    res: Response
): Promise<void> {
    const url = await generatePutUrl(stagingKey(req.user!.id), {
        expiresIn: URL_TTL_S,
        contentType: 'application/json'
    });
    res.json({ ok: true, url });
}

async function handlePromote(
    req: Request,
    res: Response
): Promise<void> {
    const userId = req.user!.id;
    const src = stagingKey(userId);
    const dst = realKey(userId);

    try {
        await copyS3Object(src, dst);
    } catch (err) {
        logger.error('{backup} promote copy failed', err);
        throw new AppError('backupFailed');
    }

    deleteFromS3(src).catch(err => {
        logger.error('{backup} staging delete failed', err);
    });

    res.json({ ok: true });
}

async function handleDownloadUrl(
    req: Request,
    res: Response
): Promise<void> {
    const head = await headS3Object(realKey(req.user!.id));
    if (!head) {
        res.json({ ok: false, message: 'No backup found.' });
        return;
    }
    const url = await generateSignedUrl(
        realKey(req.user!.id),
        URL_TTL_S
    );
    res.json({ ok: true, url, size: head.size });
}

router.get(
    '/backup/info',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(handleInfo)
);

router.post(
    '/backup/upload-url',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(handleUploadUrl)
);

router.post(
    '/backup/promote',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(handlePromote)
);

router.get(
    '/backup/download-url',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(handleDownloadUrl)
);

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}

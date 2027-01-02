import type { Express, Request, Response } from 'express';
import express from 'express';
import trySetUserByTokenMiddleware
    from '#apps-shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#apps-shared/middlewares/demand-user.js';
import { userLimiter } from '#apps-shared/middlewares/rate-limit.js';
import { buildHandler, signedIn } from '#apps-shared/utils.js';
import {
    generateSignedUrl,
    deleteFromS3,
    headS3Object
} from '#core/s3.js';
import { copyS3Object, generatePutUrl } from '#core/s3-backup.js';
import { AppError, NotFoundError } from '#core/errors.js';
import logger from '#core/logger.js';

const router = express.Router();

function realKey(userId: string): string {
    return `user/${userId}/data.json`;
}
function stagingKey(userId: string): string {
    return `user/${userId}/data.json.tmp`;
}

const URL_TTL_SECONDS = 600;
const HOUR = 60 * 60 * 1000;
const backupLimit = userLimiter(20, HOUR);
const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

async function sendBackupInfo(req: Request, res: Response): Promise<void> {
    const head = await headS3Object(realKey(signedIn(req).id));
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

async function sendUploadUrl(
    req: Request,
    res: Response
): Promise<void> {
    const url = await generatePutUrl(stagingKey(signedIn(req).id), {
        expiresIn: URL_TTL_SECONDS,
        contentType: 'application/json'
    });
    res.json({ ok: true, url });
}

async function promoteUpload(
    req: Request,
    res: Response
): Promise<void> {
    const userId = signedIn(req).id;
    const src = stagingKey(userId);
    const dst = realKey(userId);

    const staged = await headS3Object(src);
    if (!staged) {
        throw new NotFoundError('fileNotFound');
    }
    if (staged.size > MAX_BACKUP_BYTES) {
        await deleteFromS3(src);
        throw new AppError('backupTooLarge', 413);
    }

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

async function sendDownloadUrl(
    req: Request,
    res: Response
): Promise<void> {
    const head = await headS3Object(realKey(signedIn(req).id));
    if (!head) {
        res.json({
            ok: false,
            message: req.context.t('errors.fileNotFound')
        });
        return;
    }
    const url = await generateSignedUrl(
        realKey(signedIn(req).id),
        URL_TTL_SECONDS
    );
    res.json({ ok: true, url, size: head.size });
}

router.get(
    '/backup/info',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(sendBackupInfo)
);

router.post(
    '/backup/upload-url',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    backupLimit,
    buildHandler(sendUploadUrl)
);

router.post(
    '/backup/promote',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    backupLimit,
    buildHandler(promoteUpload)
);

router.get(
    '/backup/download-url',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(sendDownloadUrl)
);

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}

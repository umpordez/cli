import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#apps-shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#apps-shared/middlewares/demand-user.js';
import demandAdminUserMiddleware
    from '#apps-shared/middlewares/demand-admin-user.js';
import { buildHandler } from '#apps-shared/utils.js';
import { NotFoundError } from '#core/errors.js';
import { generateSignedUrl, headS3Object } from '#core/s3.js';
import { getContentCatalog, reloadContent } from '#core/content.js';
import type { ErrorKey } from '#i18n/index.js';

const router = express.Router();

const CONTENT_PATH = /^content\/[\w./-]+$/;

async function sendVersion(
    _req: Request,
    res: Response
): Promise<void> {
    const catalog = getContentCatalog();
    res.json({
        ok: true,
        version: catalog.version,
        generatedAt: catalog.generatedAt
    });
}

async function sendCatalog(
    _req: Request,
    res: Response
): Promise<void> {
    res.json({ ok: true, ...getContentCatalog() });
}

const signSchema = z.object({
    path: z.string('contentPathInvalid' satisfies ErrorKey)
        .max(512, 'contentPathInvalid' satisfies ErrorKey)
        .regex(CONTENT_PATH, 'contentPathInvalid' satisfies ErrorKey)
        .refine(path => !path.includes('..'), {
            error: 'contentPathInvalid' satisfies ErrorKey
        })
});

async function signContent(
    req: Request,
    res: Response
): Promise<void> {
    const { path: contentPath } = signSchema.parse(req.body);

    const head = await headS3Object(contentPath);
    if (!head) {
        throw new NotFoundError('contentNotFound');
    }

    const url = await generateSignedUrl(contentPath, 3600);
    res.json({ ok: true, url, size: head.size });
}

async function reloadCatalog(
    _req: Request,
    res: Response
): Promise<void> {
    const catalog = reloadContent();
    res.json({
        ok: true,
        version: catalog.version,
        generatedAt: catalog.generatedAt
    });
}

router.get('/content/version', buildHandler(sendVersion));
router.get('/content/catalog', buildHandler(sendCatalog));
router.post(
    '/content/sign',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(signContent)
);
router.post(
    '/content/reload',
    trySetUserByTokenMiddleware,
    demandAdminUserMiddleware,
    buildHandler(reloadCatalog)
);

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}

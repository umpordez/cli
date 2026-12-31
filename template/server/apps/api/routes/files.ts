import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#apps-shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#apps-shared/middlewares/demand-user.js';
import demandAccountAccessMiddleware
    from '#apps-shared/middlewares/demand-account-access.js';
import { accountOf, buildHandler } from '#apps-shared/utils.js';
import {
    createS3Upload,
    DOCUMENTS,
    downloadFromS3,
    downloadName,
    generateSignedUrl,
    headS3Object
} from '#core/s3.js';
import {
    ForbiddenError,
    NotFoundError,
    ValidationError
} from '#core/errors.js';
import type { ErrorKey } from '#i18n/index.js';

const router = express.Router({ mergeParams: true });

function folderOf(req: Express.Request): string {
    return `uploads/${accountOf(req).id}`;
}

const upload = createS3Upload({
    folder: folderOf,
    extensions: DOCUMENTS,
    maxFileSize: 10 * 1024 * 1024
});

const fileKey = z.string('fileKeyRequired' satisfies ErrorKey)
    .min(1, 'fileKeyRequired' satisfies ErrorKey)
    .max(512, 'fileKeyRequired' satisfies ErrorKey);

function demandAccountKey(req: Request, key: string): void {
    if (!key.startsWith(`${folderOf(req)}/`) || key.includes('..')) {
        throw new ForbiddenError();
    }
}

async function handleUpload(req: Request, res: Response): Promise<void> {
    const file = req.file as Express.MulterS3.File | undefined;

    if (!file) {
        throw new ValidationError('fileMissing');
    }

    res.json({
        ok: true,
        file: {
            key: file.key,
            originalName: file.originalname,
            size: file.size,
            mimetype: file.mimetype
        }
    });
}

async function handleGetSignedUrl(req: Request, res: Response): Promise<void> {
    const { key } = z.object({ key: fileKey }).parse(req.query);
    demandAccountKey(req, key);

    const signedUrl = await generateSignedUrl(key, 3600);
    res.json({ ok: true, signedUrl });
}

async function handleDownload(req: Request, res: Response): Promise<void> {
    const { key: parts } = z.object({ key: z.array(z.string()).min(1) })
        .parse(req.params);
    const key = fileKey.parse(parts.join('/'));
    demandAccountKey(req, key);

    if (!await headS3Object(key)) {
        throw new NotFoundError('fileNotFound');
    }

    res.attachment(downloadName(key));
    res.send(await downloadFromS3(key));
}

router.post('/upload', upload.single('file'), buildHandler(handleUpload));
router.get('/signed-url', buildHandler(handleGetSignedUrl));
router.get('/download/*key', buildHandler(handleDownload));

export default function makeEndpoint(app: Express): void {
    app.use(
        '/api/account/:accountId/files',
        trySetUserByTokenMiddleware,
        demandUserMiddleware,
        demandAccountAccessMiddleware,
        router
    );
}

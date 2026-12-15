import type { Express, Request, Response } from 'express';
import express from 'express';
import trySetUserByTokenMiddleware
    from '#shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#shared/middlewares/demand-user.js';
import { buildHandler } from '#shared/utils.js';
import {
    createS3Upload,
    generateSignedUrl,
    extractS3Key,
    downloadFromS3
} from '#core/s3.js';
import {
    ForbiddenError,
    NotFoundError,
    ValidationError
} from '#core/errors.js';
import logger from '#core/logger.js';

const router = express.Router();

const FOLDER = 'uploads';

const upload = createS3Upload({
    folder: FOLDER,
    allowedMimeTypes: [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/jpg',
        'application/msword',
        'application/vnd.openxmlformats-officedocument'
            + '.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ],
    maxFileSize: 10 * 1024 * 1024, // 10MB
});

// The bucket also holds backups and avatars: these routes only serve
// what /upload stored. Anyone signed in who knows a key can read that
// file, so check ownership in your own route for sensitive documents.
function demandUploadKey(key: string): void {
    if (!key.startsWith(`${FOLDER}/`)) {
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
            url: file.location,
            key: file.key,
            originalName: file.originalname,
            size: file.size,
            mimetype: file.mimetype
        }
    });
}

async function handleGetSignedUrl(req: Request, res: Response): Promise<void> {
    const { url } = req.query;

    if (!url || typeof url !== 'string') {
        throw new ValidationError('fileUrlInvalid');
    }

    const key = extractS3Key(url);

    if (!key) {
        throw new ValidationError('fileUrlInvalid');
    }

    demandUploadKey(key);
    const signedUrl = await generateSignedUrl(key, 3600);
    res.json({ ok: true, signedUrl });
}

async function handleDownload(req: Request, res: Response): Promise<void> {
    // Express 5 wildcard params arrive as an array of path
    // segments — rejoin them into the S3 key.
    const rawKey = req.params.key;
    const key = Array.isArray(rawKey) ? rawKey.join('/') : rawKey;

    if (!key) {
        throw new ValidationError('fileKeyRequired');
    }

    demandUploadKey(key);

    try {
        const buffer = await downloadFromS3(key);
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${key.split('/').pop()}"`
        );
        res.send(buffer);
    } catch (err) {
        logger.error('{files} download failed', err);
        throw new NotFoundError('fileNotFound');
    }
}

router.post('/upload', upload.single('file'), buildHandler(handleUpload));
router.get('/signed-url', buildHandler(handleGetSignedUrl));
router.get('/download/*key', buildHandler(handleDownload));

export default function makeEndpoint(app: Express): void {
    app.use(
        '/api/files',
        trySetUserByTokenMiddleware,
        demandUserMiddleware,
        router
    );
}

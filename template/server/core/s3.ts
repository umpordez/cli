import {
    S3Client,
    GetObjectCommand,
    PutObjectCommand,
    DeleteObjectCommand,
    CopyObjectCommand,
    HeadObjectCommand,
    type GetObjectCommandInput
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import multer, { type Multer } from 'multer';
import multerS3 from 'multer-s3';
import crypto from 'crypto';
import type { RequestHandler } from 'express';
import { AppError, ValidationError } from './errors.js';
import { isPlaceholder } from './placeholder.js';

let _s3Client: S3Client | null = null;

type S3Variable = 'AWS_ACCESS_KEY_ID' | 'AWS_SECRET_ACCESS_KEY' | 'S3_BUCKET';

function env(name: S3Variable): string {
    const value = process.env[name];
    if (!value || isPlaceholder(value)) {
        throw new AppError('filesNotConfigured', 503);
    }
    return value;
}

export function getS3Client(): S3Client {
    _s3Client ??= new S3Client({
        region: process.env.AWS_REGION || 'us-east-1',
        credentials: {
            accessKeyId: env('AWS_ACCESS_KEY_ID'),
            secretAccessKey: env('AWS_SECRET_ACCESS_KEY')
        },
        forcePathStyle: true
    });
    return _s3Client;
}

export function getBucketName(): string {
    return env('S3_BUCKET');
}

export const IMAGES = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
};

export const DOCUMENTS = {
    ...IMAGES,
    'application/pdf': 'pdf',
    'application/msword': 'doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        'docx',
    'application/vnd.ms-excel': 'xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
        'xlsx'
};

interface S3UploadOptions {
    folder: (req: Express.Request) => string;
    extensions: Record<string, string>;
    maxFileSize: number;
}

function buildUpload(options: S3UploadOptions): Multer {
    const { folder, extensions, maxFileSize } = options;

    return multer({
        storage: multerS3({
            s3: getS3Client(),
            bucket: getBucketName(),
            contentType: (_req, file, cb) => {
                cb(null, file.mimetype);
            },
            contentDisposition: 'attachment',
            metadata: (req, file, cb) => {
                cb(null, {
                    fieldName: file.fieldname,
                    originalName: encodeURIComponent(file.originalname),
                    uploadedBy: req.user?.id || 'unknown',
                    uploadedAt: new Date().toISOString()
                });
            },
            key: (req, file, cb) => {
                const random = crypto.randomBytes(16).toString('hex');
                cb(null, [
                    folder(req),
                    `${Date.now()}-${random}.${extensions[file.mimetype]}`
                ].join('/'));
            }
        }),
        limits: { fileSize: maxFileSize, files: 1 },
        fileFilter: (_req, file, cb) => {
            if (Object.hasOwn(extensions, file.mimetype)) {
                cb(null, true);
            } else {
                cb(new ValidationError('fileTypeNotAllowed'));
            }
        }
    });
}

export function createS3Upload(options: S3UploadOptions) {
    let upload: Multer | undefined;

    return {
        single(field: string): RequestHandler {
            return (req, res, next) => {
                upload ??= buildUpload(options);
                upload.single(field)(req, res, next);
            };
        }
    };
}

export function downloadName(key: string): string {
    const name = key.split('/').pop() ?? '';
    return name.replace(/[^\w.-]/g, '_') || 'file';
}

export async function generateSignedUrl(
    key: string,
    expiresIn: number = 3600,
    options?: { filename?: string; contentType?: string }
): Promise<string> {
    const commandParams: GetObjectCommandInput = {
        Bucket: getBucketName(),
        Key: key
    };

    if (options?.filename) {
        commandParams.ResponseContentDisposition =
            `attachment; filename="${downloadName(options.filename)}"`;
    }

    if (options?.contentType) {
        commandParams.ResponseContentType = options.contentType;
    }

    const command = new GetObjectCommand(commandParams);
    return getSignedUrl(getS3Client(), command, { expiresIn });
}

export async function downloadFromS3(key: string): Promise<Buffer> {
    const command = new GetObjectCommand({
        Bucket: getBucketName(),
        Key: key
    });

    const response = await getS3Client().send(command);

    if (!response.Body) {
        throw new Error('File not found in S3');
    }

    const chunks: Uint8Array[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
        chunks.push(chunk);
    }

    return Buffer.concat(chunks);
}

export async function generatePutUrl(
    key: string,
    options: {
        expiresIn?: number;
        contentType?: string;
    } = {}
): Promise<string> {
    const command = new PutObjectCommand({
        Bucket: getBucketName(),
        Key: key,
        ContentType: options.contentType ?? 'application/json'
    });
    return getSignedUrl(
        getS3Client(),
        command,
        { expiresIn: options.expiresIn ?? 600 }
    );
}

export async function copyS3Object(
    sourceKey: string,
    destKey: string
): Promise<void> {
    const bucket = getBucketName();
    await getS3Client().send(new CopyObjectCommand({
        Bucket: bucket,
        Key: destKey,
        CopySource: `${bucket}/${encodeURIComponent(sourceKey)}`
    }));
}

export async function headS3Object(key: string): Promise<{
    size: number;
    lastModified: string;
} | null> {
    try {
        const res = await getS3Client().send(new HeadObjectCommand({
            Bucket: getBucketName(),
            Key: key
        }));
        return {
            size: res.ContentLength ?? 0,
            lastModified:
                res.LastModified?.toISOString()
                ?? new Date(0).toISOString()
        };
    } catch (err) {
        const code = (err as { name?: string }).name;
        if (code === 'NotFound' || code === 'NoSuchKey') {
            return null;
        }
        throw err;
    }
}

export async function deleteFromS3(key: string): Promise<void> {
    const command = new DeleteObjectCommand({
        Bucket: getBucketName(),
        Key: key
    });

    await getS3Client().send(command);
}

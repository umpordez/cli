import { CopyObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getBucketName, getS3Client } from './s3.js';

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

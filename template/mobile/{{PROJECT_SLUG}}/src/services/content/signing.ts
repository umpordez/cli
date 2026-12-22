import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

export const CONTENT_SECRET =
    '{{CONTENT_SECRET}}';

interface SignedHeaders {
    'X-Content-Timestamp': string;
    'X-Content-Signature': string;
    Accept: string;
}

function hmacHex(message: string): string {
    return bytesToHex(
        hmac(sha256, utf8ToBytes(CONTENT_SECRET), utf8ToBytes(message))
    );
}

export function signedHeaders(contentPath: string): SignedHeaders {
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = hmacHex(`${ts}:${contentPath}`);
    return {
        'X-Content-Timestamp': ts,
        'X-Content-Signature': sig,
        Accept: 'application/json'
    };
}

import crypto from 'node:crypto';
import type { TestContext } from 'node:test';

const HOUR_S = 60 * 60;

function encode(part: object): string {
    return Buffer.from(JSON.stringify(part)).toString('base64url');
}

export class IdentityProvider {
    private readonly kid = crypto.randomUUID();
    private readonly keys = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048
    });
    private readonly answers = new Map<string, unknown>();

    constructor(
        t: TestContext,
        jwksUrl: string,
        private readonly claims: { iss: string; aud: string }
    ) {
        this.answer(jwksUrl, {
            keys: [{
                ...this.keys.publicKey.export({ format: 'jwk' }),
                kid: this.kid
            }]
        });
        t.mock.method(globalThis, 'fetch', async (url: string) => {
            const body = this.answers.get(url);
            return Response.json(
                body ?? { error: 'unexpected' }, { status: body ? 200 : 400 }
            );
        });
    }

    answer(url: string, body: unknown): void {
        this.answers.set(url, body);
    }

    sign(person: object): string {
        const signed = [
            encode({ alg: 'RS256', kid: this.kid }),
            encode({
                exp: Math.floor(Date.now() / 1000) + HOUR_S,
                ...this.claims,
                ...person
            })
        ].join('.');
        const signature = crypto.sign(
            'RSA-SHA256', Buffer.from(signed), this.keys.privateKey
        );
        return `${signed}.${signature.toString('base64url')}`;
    }
}

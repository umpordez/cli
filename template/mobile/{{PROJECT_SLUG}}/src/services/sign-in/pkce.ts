import * as Crypto from 'expo-crypto';

function urlSafe(base64: string): string {
    return base64
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replaceAll('=', '');
}

export interface Pkce {
    verifier: string;
    challenge: string;
}

export async function newPkce(): Promise<Pkce> {
    const verifier = urlSafe(
        btoa(String.fromCharCode(...Crypto.getRandomBytes(32)))
    );
    const challenge = urlSafe(await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        verifier,
        { encoding: Crypto.CryptoEncoding.BASE64 }
    ));
    return { verifier, challenge };
}

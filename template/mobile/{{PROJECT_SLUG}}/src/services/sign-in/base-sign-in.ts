import type { AuthResponse } from '../api';

export type SignInRequest = () => Promise<AuthResponse>;

export class SignInRefused extends Error {}

export abstract class BaseSignIn {
    abstract readonly name: 'apple' | 'google';

    abstract askPerson(): Promise<SignInRequest | null>;

    abstract explainFailure(): string;
}

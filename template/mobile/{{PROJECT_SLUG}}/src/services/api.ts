import { z } from 'zod';
import { fetchApi } from './fetch-api';

export const apiUser = z.looseObject({
    id: z.string(),
    email: z.string(),
    name: z.string().optional(),
    display_name: z.string().optional(),
    avatar_id: z.string().optional(),
    is_premium: z.boolean().optional()
});

export type ApiUser = z.infer<typeof apiUser>;

const authResponse = z.object({
    ok: z.boolean(),
    user: apiUser.optional(),
    token: z.string().optional(),
    refreshToken: z.string().optional(),
    message: z.string().optional()
});

export type AuthResponse = z.infer<typeof authResponse>;

const okResponse = z.object({
    ok: z.boolean(),
    user: apiUser.optional(),
    message: z.string().optional()
});

const nonceResponse = z.object({ ok: z.boolean(), nonce: z.string() });

export const api = {
    login(email: string, password: string) {
        return fetchApi('/api/login', authResponse, {
            method: 'POST',
            body: { email, password }
        });
    },
    signup(email: string, password: string, name: string) {
        return fetchApi('/api/signup', authResponse, {
            method: 'POST',
            body: { email, password, name }
        });
    },
    forgotPassword(email: string) {
        return fetchApi('/api/forgot-password', okResponse, {
            method: 'POST',
            body: { email }
        });
    },
    me(token: string) {
        return fetchApi('/api/auth', okResponse, { token });
    },
    refresh(refreshToken: string) {
        return fetchApi('/api/auth/refresh', authResponse, {
            method: 'POST',
            body: { refreshToken }
        });
    },
    logout(token: string, refreshToken: string | null) {
        return fetchApi('/api/logout', okResponse, {
            method: 'POST',
            token,
            body: { refreshToken }
        });
    },
    appleNonce() {
        return fetchApi('/api/auth/apple/nonce', nonceResponse, {
            method: 'POST'
        });
    },
    googleExchange(code: string, verifier: string) {
        return fetchApi('/api/auth/google/exchange', authResponse, {
            method: 'POST',
            body: { code, verifier }
        });
    },
    appleMobile(payload: {
        id_token: string;
        firstName?: string | null;
        lastName?: string | null;
    }) {
        return fetchApi('/api/auth/apple/mobile', authResponse, {
            method: 'POST',
            body: payload
        });
    }
};

import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import express, {
    type ErrorRequestHandler, type Express, type NextFunction,
    type Request, type Response
} from 'express';
import { prettifyError, ZodError } from 'zod';
import { HttpError } from '#core/errors.js';
import logger from '#core/logger.js';
import { redactUrl } from '#core/redact.js';
import { requestLogger } from './middlewares/request-logger.js';

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];
const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

function refuseOutside(
    req: Request, _res: Response, next: NextFunction
): void {
    if (!LOCAL_HOSTS.includes(req.hostname)) {
        throw new HttpError('forbidden', 403);
    }
    const origin = req.get('Origin');
    const isFromHere = !origin
        || LOCAL_HOSTS.includes(URL.parse(origin)?.hostname ?? '');
    if (!READ_METHODS.includes(req.method) && !isFromHere) {
        throw new HttpError('forbidden', 403);
    }
    next();
}

export function makeApp(name: string): Express {
    const app = express();
    app.use(requestLogger(name));
    app.use(refuseOutside);
    app.use(express.json());
    return app;
}

export function notFound(): never {
    throw new HttpError('notFound', 404);
}

function toHttpError(err: unknown): HttpError {
    if (err instanceof HttpError) {
        return err;
    }
    const invalid = err instanceof ZodError
        || [400, 413].includes((err as { status?: number }).status ?? 0);
    return invalid
        ? new HttpError('invalid', 400)
        : new HttpError('internal', 500);
}

function reasonOf(err: unknown): string {
    if (err instanceof ZodError) {
        return prettifyError(err);
    }
    return err instanceof SyntaxError
        ? 'the body is not JSON'
        : (err as Error).message;
}

export function handleError(app: string): ErrorRequestHandler {
    return (err, req, res, _next) => {
        const { code, status, detail } = toHttpError(err);
        const route = `{${app}} ${req.method} `
            + redactUrl(req.originalUrl);
        if (status === 500) {
            logger.error(route, err);
        } else {
            logger.warn(`${route}: ${reasonOf(err)}`);
        }
        res.status(status).json({
            ok: false, code, detail: detail || undefined
        });
    };
}

export async function listen(
    server: http.Server, port: number
): Promise<number> {
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', resolve);
    });
    return (server.address() as AddressInfo).port;
}

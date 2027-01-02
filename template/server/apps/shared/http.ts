import express, { type Express } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import logger from '#core/logger.js';
import { loadConfig } from '#core/config.js';
import { logOutgoing } from '#core/outgoing-log.js';
import contextMiddleware, {
    contextWith,
    type CreateContext
} from './middlewares/context.js';
import demandKnownOrigin from './middlewares/demand-known-origin.js';
import securityHeaders from './middlewares/security-headers.js';
import requestLoggerMiddleware from './middlewares/request-logger.js';
import errorHandler from './middlewares/error-handler.js';

export interface AppOptions {
    createContext?: CreateContext;
}

interface BuildOptions extends AppOptions {
    origins: string[];
    routes: (app: Express) => void;
    largeBodies?: string[];
}

const MAX_BODY_SIZE = '100kb';
//: if sync
export const MAX_LARGE_BODY_SIZE = '1mb';
//: end

export function buildApp(options: BuildOptions): Express {
    const app = express();

    app.disable('x-powered-by');

    app.set('trust proxy', loadConfig().trustProxy);

    app.use(requestLoggerMiddleware);
    app.use(securityHeaders);
    app.use(cors({ origin: options.origins, credentials: true }));

    app.use(options.createContext
        ? contextWith(options.createContext)
        : contextMiddleware);
    app.use(demandKnownOrigin(options.origins));
    app.use(cookieParser());

    const json = express.json({ limit: MAX_BODY_SIZE });
    app.use((req, res, next) => {
        if (options.largeBodies?.includes(req.path)) {
            next();
            return;
        }
        json(req, res, next);
    });

    options.routes(app);

    app.use(errorHandler);

    return app;
}

function fatalHandler(err: Error): void {
    logger.error(err, { FATAL: true });
    process.exit(1);
}

export function serve(
    app: Express,
    name: string,
    { port, host, onListening }: {
        port: number;
        host?: string | undefined;
        onListening?: () => void;
    }
): void {
    process.on('uncaughtException', fatalHandler);
    process.on('unhandledRejection', fatalHandler);
    logOutgoing();

    app.listen({ port, host }, () => {
        logger.info(`${name} server running on port ${port}`);
        for (const warning of loadConfig().warnings) {
            logger.warn(`{config} ${warning}`);
        }
        onListening?.();
    });
}

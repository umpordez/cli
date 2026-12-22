import express, { type Express } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import logger from '#core/logger.js';
import { loadConfig } from '#core/config.js';
import contextMiddleware, {
    contextWith,
    type CreateContext
} from './middlewares/context.js';
import securityHeaders from './middlewares/security-headers.js';
import requestLoggerMiddleware from './middlewares/request-logger.js';
import errorHandler from './middlewares/error-handler.js';

export interface AppOptions {
    createContext?: CreateContext;
}

interface BuildOptions extends AppOptions {
    origins: string[];
    routes: (app: Express) => void;
}

export function buildApp(options: BuildOptions): Express {
    const app = express();

    app.disable('x-powered-by');

    app.set('trust proxy', loadConfig().trustProxy);

    app.use(securityHeaders);
    app.use(cors({ origin: options.origins, credentials: true }));

    app.use(options.createContext
        ? contextWith(options.createContext)
        : contextMiddleware);
    app.use(requestLoggerMiddleware);
    app.use(cookieParser());
    app.use(express.json({ limit: '10mb' }));
    app.use(express.urlencoded({ extended: true }));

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
    port: number,
    onListening?: () => void
): void {
    process.on('uncaughtException', fatalHandler);
    process.on('unhandledRejection', fatalHandler);

    app.listen(port, () => {
        logger.info(`${name} server running on port ${port}`);
        for (const warning of loadConfig().warnings) {
            logger.warn(`{config} ${warning}`);
        }
        onListening?.();
    });
}

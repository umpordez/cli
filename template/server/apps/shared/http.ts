/**
 * What the two APIs have in common: the middleware stack and how the
 * process listens. Building the app is apart from listening so tests
 * call it with supertest, without a port.
 */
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
    /** Tests only: builds the Context of each request. */
    createContext?: CreateContext;
}

interface BuildOptions extends AppOptions {
    /** Browser origins allowed to call this API. */
    origins: string[];
    routes: (app: Express) => void;
}

export function buildApp(options: BuildOptions): Express {
    const app = express();

    app.disable('x-powered-by');

    // Behind nginx / Cloudflare / a load balancer: `req.ip` becomes
    // the real client IP, not the proxy's. The rate limits need it.
    app.set('trust proxy', loadConfig().trustProxy);

    app.use(securityHeaders);
    app.use(cors({ origin: options.origins, credentials: true }));

    app.use(options.createContext
        ? contextWith(options.createContext)
        : contextMiddleware);
    // Before the body parsers, so a refused body is logged too.
    app.use(requestLoggerMiddleware);
    app.use(cookieParser());
    app.use(express.json({ limit: '10mb' }));
    app.use(express.urlencoded({ extended: true }));

    options.routes(app);

    // Error handler must be the LAST app.use().
    app.use(errorHandler);

    return app;
}

// Crash on uncaught errors instead of silently corrupting state.
// systemd / pm2 / docker will restart the process; better to die
// loudly than serve broken responses for hours.
function fatalHandler(err: Error): void {
    logger.error(err, { FATAL: true });
    process.exit(1);
}

/** Listens, and calls `onListening` once the port is open. */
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

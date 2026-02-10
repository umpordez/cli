import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import Context from '#core/context.js';
import logger from '#core/logger.js';
import makeRoutes from './routes/index.js';
import requestLoggerMiddleware from '#shared/middlewares/request-logger.js';
import errorHandler from '#shared/middlewares/error-handler.js';

const app = express();
const port = parseInt(process.env.PORT || '{{API_PORT}}', 10);

app.use(cors({
    origin: process.env.DOMAIN || 'http://localhost:{{ADMIN_UI_PORT}}',
    credentials: true
}));

app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLoggerMiddleware);

// Context injection — fresh Context per request
app.use((req: express.Request, _res: express.Response, next: express.NextFunction) => {
    req.context = new Context();
    next();
});

// Mount all routes
makeRoutes(app);

// Error handler (must be last)
app.use(errorHandler);

app.listen(port, () => {
    logger.info(`Admin API server running on port ${port}`);
});

export default app;

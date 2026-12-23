import type { RequestHandler } from 'express';

const PAGE_ASSETS = [
    'script', 'style', 'image', 'font', 'manifest', 'worker'
];

export const requestLogger: RequestHandler = (req, res, next) => {
    const { method, originalUrl } = req;
    const started = Date.now();
    const isAsset = method === 'GET'
        && PAGE_ASSETS.includes(req.get('Sec-Fetch-Dest') ?? '');

    res.on('close', () => {
        const { statusCode: status, writableFinished } = res;
        const line = `${new Date().toISOString()} [site] `
            + `${method} ${originalUrl} : `
            + `${writableFinished ? `http=${status}` : 'closed'} `
            + `${Date.now() - started}ms`;
        if (status >= 500) {
            console.error(line);
        } else if (status >= 400) {
            console.warn(line);
        } else if (process.env.DEBUG || !isAsset || !writableFinished) {
            console.log(line);
        }
    });
    next();
};

import type { Request, Response, NextFunction } from 'express';

/**
 * The API answers JSON and files, never pages: nothing here should be
 * sniffed as another type, framed, or leak its URLs as a referrer.
 * HSTS is nginx's job (misc/nginx.conf), where TLS ends.
 */
export default function securityHeaders(
    _req: Request,
    res: Response,
    next: NextFunction
): void {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
}

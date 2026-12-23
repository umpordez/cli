import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function savePrivate(file: string, data: object): void {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const draft = `${file}.${randomUUID()}`;
    fs.writeFileSync(draft, `${JSON.stringify(data, null, 4)}\n`, {
        mode: 0o600
    });
    fs.renameSync(draft, file);
}

export function errorText(err: unknown): string {
    if (!(err instanceof Error)) {
        return String(err);
    }
    return err.cause instanceof Error
        ? `${err.message}: ${err.cause.message}`
        : err.message;
}

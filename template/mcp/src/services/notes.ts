import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface NoteSummary {
    id: string;
    title: string;
    bytes: number;
}

export interface Note extends NoteSummary {
    text: string;
    cut: boolean;
}

const EXTENSION = '.txt';
const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const MAX_BYTES = 64 * 1024;
const MAX_TITLE = 80;

const isMissing = (err: unknown): boolean =>
    (err as NodeJS.ErrnoException).code === 'ENOENT';

function titleOf(text: string, id: string): string {
    const first = text.split('\n').find(line => line.trim())?.trim();
    return (first ?? id).slice(0, MAX_TITLE);
}

export class NoteStore {
    constructor(private readonly dir: string) {}

    async list(): Promise<NoteSummary[]> {
        let entries;
        try {
            entries = await fs.readdir(this.dir, { withFileTypes: true });
        } catch (err) {
            if (isMissing(err)) {
                return [];
            }
            throw err;
        }
        const ids = entries
            .filter(entry => entry.isFile() && entry.name.endsWith(EXTENSION))
            .map(entry => entry.name.slice(0, -EXTENSION.length))
            .filter(id => ID.test(id))
            .sort();
        const notes = await Promise.all(ids.map(id => this.read(id)));
        return notes.filter(note => note !== null)
            .map(({ id, title, bytes }) => ({ id, title, bytes }));
    }

    async read(id: string): Promise<Note | null> {
        if (!ID.test(id)) {
            return null;
        }
        const file = await this.inside(`${id}${EXTENSION}`);
        if (!file) {
            return null;
        }
        const handle = await fs.open(
            file, constants.O_RDONLY | constants.O_NOFOLLOW
        );
        try {
            const { size } = await handle.stat();
            const buffer = Buffer.alloc(Math.min(size, MAX_BYTES));
            await handle.read(buffer, 0, buffer.length, 0);
            const text = buffer.toString('utf8');
            return {
                id,
                title: titleOf(text, id),
                bytes: size,
                text,
                cut: size > MAX_BYTES
            };
        } finally {
            await handle.close();
        }
    }

    private async inside(name: string): Promise<string | null> {
        try {
            const dir = await fs.realpath(this.dir);
            const file = await fs.realpath(path.join(dir, name));
            return path.dirname(file) === dir ? file : null;
        } catch (err) {
            if (isMissing(err)) {
                return null;
            }
            throw err;
        }
    }
}

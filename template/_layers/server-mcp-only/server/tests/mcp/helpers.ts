import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestContext } from 'node:test';
import { NoteStore } from '#core/notes.js';
import type { Tool } from '#apps/mcp/runtime/tool.js';

export async function call(tool: Tool, input: object): Promise<unknown> {
    return tool.run(tool.input.parse(input), new AbortController().signal);
}

export function folderWith(
    t: TestContext, files: Record<string, string>
): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    for (const [name, text] of Object.entries(files)) {
        fs.writeFileSync(path.join(dir, name), text);
    }
    return dir;
}

export function notesIn(dir: string): NoteStore {
    return new NoteStore(dir);
}

export function notesWith(
    t: TestContext, files: Record<string, string>
): NoteStore {
    return notesIn(folderWith(t, files));
}

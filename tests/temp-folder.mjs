import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const folders = [];

process.once('exit', () => {
    for (const folder of folders) {
        fs.rmSync(folder, { recursive: true, force: true });
    }
});

export function makeTempFolder(name) {
    const folder = fs.realpathSync(
        fs.mkdtempSync(path.join(os.tmpdir(), `umpordez-${name}-`))
    );
    folders.push(folder);
    return folder;
}

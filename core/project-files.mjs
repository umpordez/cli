import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function sha256(content) {
    return crypto.createHash('sha256').update(content).digest('hex');
}

export function hashOf(projectDir, rel) {
    const abs = path.join(projectDir, rel);
    return fs.existsSync(abs) ? sha256(fs.readFileSync(abs)) : null;
}

export async function writeProjectFile(projectDir, rel, content) {
    const abs = path.join(projectDir, rel);
    await fs.promises.mkdir(path.dirname(abs), { recursive: true });
    await fs.promises.writeFile(abs, content);
    if (rel.endsWith('.sh')) {
        await fs.promises.chmod(abs, 0o755);
    }
}

async function isEmpty(dir) {
    const names = await fs.promises.readdir(dir);
    return names.every(name => name === '.DS_Store');
}

export async function pruneEmptyDirs(projectDir, rels) {
    for (const rel of rels) {
        let dir = path.dirname(rel);
        while (dir !== '.') {
            const abs = path.join(projectDir, dir);
            if (!fs.existsSync(abs) || !await isEmpty(abs)) {
                break;
            }
            await fs.promises.rm(abs, { recursive: true });
            dir = path.dirname(dir);
        }
    }
}

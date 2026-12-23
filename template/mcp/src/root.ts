import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let root = import.meta.dirname;
while (!fs.existsSync(path.join(root, 'package.json'))) {
    root = path.dirname(root);
}

export const ROOT = root;

const manifest = JSON.parse(
    fs.readFileSync(path.join(root, 'package.json'), 'utf8')
) as { name: string; version: string; description: string };

export const STATE = path.join(
    process.env.XDG_CONFIG_HOME
        || (process.platform === 'win32' && process.env.APPDATA)
        || path.join(os.homedir(), '.config'),
    manifest.name
);
export const PACKAGE = manifest.name;
export const VERSION = manifest.version;
export const DESCRIPTION = manifest.description;

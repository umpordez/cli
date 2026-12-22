import fs from 'node:fs';
import path from 'node:path';

let root = import.meta.dirname;
while (!fs.existsSync(path.join(root, 'package.json'))) {
    root = path.dirname(root);
}

export const ROOT = root;

const manifest = JSON.parse(
    fs.readFileSync(path.join(root, 'package.json'), 'utf8')
) as { name: string; version: string; description: string };

export const PACKAGE = manifest.name;
export const VERSION = manifest.version;
export const DESCRIPTION = manifest.description;

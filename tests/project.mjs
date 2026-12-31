import { after, before } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { scaffoldProject } from '../commands/create.mjs';
import { PRESETS, resolveDetails } from '../core/details.mjs';
import { makeTempFolder } from './temp-folder.mjs';

const print = console.log;

export const root = makeTempFolder('test');

before(() => {
    console.log = () => {};
});

after(() => {
    console.log = print;
});

export function projectAt(dir) {
    const at = rel => path.join(dir, rel);
    const has = rel => fs.existsSync(at(rel));
    const read = rel => fs.readFileSync(at(rel), 'utf8');
    return {
        dir,
        at,
        has,
        read,
        json: rel => JSON.parse(read(rel)),
        bytes: rel => fs.readFileSync(at(rel)).toString('base64'),
        manifest: () => JSON.parse(read('.umpordez/manifest.json')),
        write: (rel, text) => {
            fs.mkdirSync(path.dirname(at(rel)), { recursive: true });
            fs.writeFileSync(at(rel), text);
        },
        list: rel => has(rel)
            ? fs.readdirSync(at(rel), { recursive: true })
                .filter(name => fs.statSync(at(`${rel}/${name}`)).isFile())
                .map(name => `${rel}/${name}`).sort()
            : []
    };
}

export async function scaffold(preset, id = preset, answers = {}) {
    const details = resolveDetails({
        ...PRESETS[preset].details,
        name: 'Meu App',
        outputDir: path.join(root, id),
        ...answers
    });
    await scaffoldProject(details);
    return { ...projectAt(details.outputDir), details };
}

export function snapshot(dir) {
    const out = {};
    for (const rel of fs.readdirSync(dir, { recursive: true })) {
        const abs = path.join(dir, rel);
        if (/^\.(git|umpordez)(\/|$)/.test(rel)
            || fs.statSync(abs).isDirectory()) {
            continue;
        }
        out[rel] = fs.readFileSync(abs, 'base64');
    }
    return out;
}

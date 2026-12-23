import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SERVER = path.resolve(import.meta.dirname, '..', '..');
const DOC = path.join(SERVER, '..', 'README.md');

function declaredEndpoints(): string[] {
    const apps = path.join(SERVER, 'apps');
    return fs.readdirSync(apps).flatMap(app => {
        const dir = path.join(apps, app, 'routes');
        if (!fs.existsSync(dir)) {
            return [];
        }
        return fs.readdirSync(dir).flatMap(file => {
            const code = fs.readFileSync(path.join(dir, file), 'utf8')
                .replace(/^\s*\/\/.*$/gm, '');
            const base = code.match(/app\.use\(\s*'([^']+)'/)?.[1] ?? '';
            return [...code.matchAll(
                /router\.(get|post|put|patch|delete)\(\s*'([^']+)'/g
            )].map(([, method = '', route = '']) =>
                `${method.toUpperCase()} ${base}${route}`
            );
        });
    });
}

test('README.md lists every endpoint, and only those', () => {
    const documented = [...fs.readFileSync(DOC, 'utf8').matchAll(
        /^\| `((?:GET|POST|PUT|PATCH|DELETE) [^`]+)`/gm
    )].map(m => m[1]);

    assert.deepEqual(documented.sort(), declaredEndpoints().sort());
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// docs/api.md has exactly the endpoints the route files declare.

const SERVER = path.resolve(import.meta.dirname, '..', '..');
const DOC = path.join(SERVER, '..', 'docs', 'api.md');

function declaredEndpoints(): string[] {
    return ['api', 'site-api'].flatMap(app => {
        const dir = path.join(SERVER, 'apps', app, 'routes');
        return fs.readdirSync(dir).flatMap(file => {
            const code = fs.readFileSync(path.join(dir, file), 'utf8')
                .replace(/^\s*\/\/.*$/gm, '');
            const base = code.match(/app\.use\(\s*'([^']+)'/)?.[1] ?? '';
            return [...code.matchAll(
                /router\.(get|post|put|patch|delete)\(\s*'([^']+)'/g
            )].map(([, method, route]) =>
                `${method.toUpperCase()} ${base}${route}`
            );
        });
    });
}

test('docs/api.md lists every endpoint, and only those', () => {
    const documented = [...fs.readFileSync(DOC, 'utf8').matchAll(
        /^\| `((?:GET|POST|PUT|PATCH|DELETE) [^`]+)`/gm
    )].map(m => m[1]);

    assert.deepEqual(documented.sort(), declaredEndpoints().sort());
});

import assert from 'node:assert/strict';

export function assertHas(text, part, message) {
    assert.ok(text.includes(part), message
        ?? `not there: ${JSON.stringify(part)}\nin:\n${text}`);
}

export function assertLacks(text, part, message) {
    assert.ok(!text.includes(part), message
        ?? `should not be there: ${JSON.stringify(part)}\nin:\n${text}`);
}

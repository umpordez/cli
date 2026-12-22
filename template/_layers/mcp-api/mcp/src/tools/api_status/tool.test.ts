import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ToolError, type Api } from '../kit.js';
import { NO_SIGNAL } from '../testing.js';
import { apiStatus } from './tool.js';

test('api_status: asks the health of the public API', async () => {
    const asked: string[] = [];
    const api: Api = {
        get: async pathname => {
            asked.push(pathname);
            return { ok: true, message: 'Site API is running', extra: 1 };
        }
    };
    assert.deepEqual(await apiStatus(api).run({}, NO_SIGNAL), {
        up: true, message: 'Site API is running'
    });
    assert.deepEqual(asked, ['/site/health']);
});

test('api_status: an API that is down is said as it is', async () => {
    const down: Api = {
        get: async () => {
            throw new ToolError('unavailable', 'It does not answer');
        }
    };
    await assert.rejects(
        apiStatus(down).run({}, NO_SIGNAL),
        (err: unknown) => err instanceof ToolError
            && err.code === 'unavailable'
    );
});

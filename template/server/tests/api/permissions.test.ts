import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import demandAccountRole from '#apps-shared/middlewares/demand-account-role.js';

function passes(accountRole?: string): boolean {
    let passed = false;
    try {
        demandAccountRole('owner', 'manager')(
            { accountRole } as Request,
            {} as Response,
            () => { passed = true; }
        );
    } catch (err) {
        assert.equal((err as { statusCode: number }).statusCode, 403);
    }
    return passed;
}

test('demandAccountRole: listed roles and platform admins only', () => {
    assert.ok(passes('owner'));
    assert.ok(passes('manager'));
    assert.ok(passes('admin'));
    assert.ok(!passes('user'));
    assert.ok(!passes(undefined));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Visitor } from './visitor.js';

const APP_STORE = 'https://apps.apple.com/app/id';
const PLAY_STORE = 'https://play.google.com/store/apps/details?id=';

async function homeWith(ids: Record<string, string>): Promise<string> {
    Object.assign(process.env, { APP_STORE_ID: '', PLAY_STORE_ID: '' }, ids);
    return (await Visitor.arrive()).read('/');
}

test('stores: a button for each one that has the app', async () => {
    const none = await homeWith({});
    assert.ok(!none.includes(APP_STORE) && !none.includes(PLAY_STORE));

    const apple = await homeWith({ APP_STORE_ID: '123456' });
    assert.ok(apple.includes(`href="${APP_STORE}123456"`));
    assert.ok(!apple.includes(PLAY_STORE));

    const both = await homeWith({
        APP_STORE_ID: '123456', PLAY_STORE_ID: 'com.test.app'
    });
    assert.ok(both.includes(`href="${APP_STORE}123456"`));
    assert.ok(both.includes(`href="${PLAY_STORE}com.test.app"`));
});

test('stores: an id that is still a note makes no button', async () => {
    const html = await homeWith({
        APP_STORE_ID: 'TODO', PLAY_STORE_ID: 'your app id'
    });
    assert.ok(!html.includes(APP_STORE) && !html.includes(PLAY_STORE));
});

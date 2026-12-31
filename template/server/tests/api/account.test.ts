import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#apps/api/create-app.js';
import { newPerson, type Person } from '#tests/helpers.js';

const app = createApp();

class Account {
    constructor(readonly owner: Person) {}

    get(route: string, by: Person = this.owner) {
        return request(app).get(this.url(route)).set(...by.auth);
    }

    post(route: string, body: object, by: Person = this.owner) {
        return request(app).post(this.url(route)).set(...by.auth).send(body);
    }

    delete(route: string, by: Person = this.owner) {
        return request(app).delete(this.url(route)).set(...by.auth);
    }

    async join(role: string): Promise<Person> {
        const person = await newPerson();
        const res = await this.post('members', { email: person.email, role });
        assert.equal(res.status, 200);
        return person;
    }

    async roles(): Promise<Record<string, string>> {
        const { body } = await this.get('members');
        return Object.fromEntries(body.rows.map(
            (row: { id: string; role: string }) => [row.id, row.role]
        ));
    }

    private url(route: string): string {
        return `/api/account/${this.owner.accountId}/${route}`;
    }
}

const newAccount = async () => new Account(await newPerson());

test('settings: saved, read back, and a name alone keeps them', async () => {
    const account = await newAccount();
    const settings = { color: 'green', days: [1, 2] };
    const saved = await account.post('settings', { name: 'Padaria', settings });
    assert.equal(saved.status, 200);

    await account.post('settings', { name: 'Padaria da Ana' });
    const { body } = await account.get('settings');
    assert.equal(body.account.name, 'Padaria da Ana');
    assert.deepEqual(body.account.settings, settings);
});

test('roles: a user reads, and only who manages writes', async () => {
    const account = await newAccount();
    const user = await account.join('user');
    const manager = await account.join('manager');
    const { owner } = account;

    for (const route of ['settings', 'members', 'dashboard']) {
        assert.equal((await account.get(route, user)).status, 200, route);
    }
    const refused = [
        await account.post('settings', { name: 'Mine' }, user),
        await account.post('members', { email: 'a@b.co' }, user),
        await account.post(`members/${user.id}`, { role: 'owner' }, user),
        await account.delete(`members/${manager.id}`, user),
        await account.delete('delete', user),
        await account.delete('delete', manager),
        await account.post(`members/${user.id}`, { role: 'owner' }, manager),
        await account.post(`members/${owner.id}`, { role: 'user' }, manager)
    ];
    assert.deepEqual(refused.map(res => res.status), Array(8).fill(403));

    const renamed = await account.post('settings', { name: 'Ours' }, manager);
    assert.equal(renamed.status, 200);
    assert.deepEqual(await account.roles(), {
        [owner.id]: 'owner', [user.id]: 'user', [manager.id]: 'manager'
    });
});

test('members: one already there is a conflict, one leaves', async () => {
    const account = await newAccount();
    const user = await account.join('user');
    const again = await account.post('members', { email: user.email });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'memberExists');

    const changed = await account.post(
        `members/${user.id}`, { role: 'manager' }
    );
    assert.equal(changed.status, 200);
    assert.equal((await account.roles())[user.id], 'manager');

    assert.equal((await account.delete(`members/${user.id}`)).status, 200);
    assert.equal((await account.get('settings', user)).status, 403);

    const absent = await account.delete(`members/${user.id}`);
    assert.equal(absent.status, 404);
    assert.equal(absent.body.code, 'memberNotFound');
    const owner = await account.delete(`members/${account.owner.id}`);
    assert.equal(owner.status, 403);
    assert.equal(owner.body.code, 'memberIsOwner');
});

test('members: the search and the pages', async () => {
    const account = await newAccount();
    const user = await account.join('user');
    const found = await account.get(
        `members?search=${encodeURIComponent(user.email.toUpperCase())}`
    );
    assert.deepEqual(
        found.body.rows.map((row: { id: string }) => row.id), [user.id]
    );
    const second = await account.get('members?page=2&limit=1');
    assert.deepEqual(
        [second.body.rows.length, second.body.total, second.body.totalPages],
        [1, 2, 2]
    );
});

test('dashboard: who joined today is on the last of 14 days', async () => {
    const account = await newAccount();
    await account.join('user');
    const { body } = await account.get('dashboard');
    assert.equal(body.accountId, account.owner.accountId);
    assert.deepEqual(body.stats, { members: 2 });
    const counts = body.membersByDay.map((day: { count: number }) => day.count);
    assert.deepEqual(counts, [...Array(13).fill(0), 2]);
});

test('delete: the account is gone, its people stay', async () => {
    const account = await newAccount();
    const user = await account.join('user');
    assert.equal((await account.delete('delete')).status, 200);
    assert.equal((await account.get('settings')).status, 403);
    const me = await request(app).get('/api/auth').set(...user.auth);
    assert.equal(me.status, 200);
});

test('another account: no route opens, but an admin enters', async () => {
    const account = await newAccount();
    const outsider = await newPerson();
    for (const route of ['settings', 'members', 'dashboard']) {
        assert.equal((await account.get(route, outsider)).status, 403, route);
    }
    assert.equal((await account.delete('delete', outsider)).status, 403);

    const admin = await newPerson('admin');
    assert.equal((await account.get('settings', admin)).status, 200);
});

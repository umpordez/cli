import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import type { Client } from '@modelcontextprotocol/client';
import Context from '#core/context.js';
import { db } from '#core/db.js';
import { createUser } from '#tests/helpers.js';
import { connect, makeToken } from './helpers.js';

const said = z.array(z.object({ text: z.string() }));

async function call(
    client: Client, name: string, args: Record<string, unknown> = {}
) {
    const { isError, content, structuredContent } =
        await client.callTool({ name, arguments: args });
    return {
        isError: !!isError,
        text: said.parse(content).map(({ text }) => text).join('\n'),
        data: structuredContent
    };
}

async function accountIdOf(userId: string): Promise<string> {
    const [first] = await new Context().user.getAccounts(userId);
    assert.ok(first);
    return first.account.id;
}

const namesOf = async (client: Client) =>
    (await client.listTools()).tools.map(({ name }) => name).sort();

test('tools: a token that only reads never sees the others', async t => {
    const user = await createUser();
    const reader = await connect(t, await makeToken(user.id));
    assert.deepEqual(
        await namesOf(reader), ['list_accounts', 'list_members']
    );
    const refused = await reader.callTool({
        name: 'rename_account',
        arguments: { account_id: await accountIdOf(user.id), name: 'Mine' }
    }).then(({ isError }) => !!isError, () => true);
    assert.ok(refused);

    const writer = await connect(t, await makeToken(user.id, true));
    assert.deepEqual(await namesOf(writer), [
        'list_accounts', 'list_members', 'rename_account'
    ]);
});

test('tools: each person reaches their own accounts only', async t => {
    const ana = await createUser();
    const bia = await createUser();
    const theirs = await accountIdOf(bia.id);
    const client = await connect(t, await makeToken(ana.id, true));

    const { data } = await call(client, 'list_accounts');
    assert.deepEqual(data, {
        accounts: [{
            id: await accountIdOf(ana.id),
            name: (await new Context().account
                .findById(await accountIdOf(ana.id))).name,
            status: 'active',
            role: 'owner'
        }]
    });

    for (const [name, more] of [
        ['list_members', {}], ['rename_account', { name: 'Taken' }]
    ] as const) {
        const answer = await call(
            client, name, { account_id: theirs, ...more }
        );
        assert.ok(answer.isError, name);
        assert.match(answer.text, /^accountForbidden: /);
    }
    const kept = await new Context().account.findById(theirs);
    assert.notEqual(kept.name, 'Taken');
});

test('tools: the role in the account decides who changes it', async t => {
    const owner = await createUser();
    const member = await createUser();
    const id = await accountIdOf(owner.id);
    await db.knex('user_in_accounts').insert({
        user_id: member.id, account_id: id, role: 'user'
    });
    const asMember = await connect(t, await makeToken(member.id, true));

    const listed = await call(asMember, 'list_members', { account_id: id });
    assert.equal(listed.isError, false);
    assert.match(listed.text, new RegExp(member.email));

    const refused = await call(
        asMember, 'rename_account', { account_id: id, name: 'Other' }
    );
    assert.ok(refused.isError);
    assert.match(refused.text, /^forbidden: /);

    const asOwner = await connect(t, await makeToken(owner.id, true));
    const renamed = await call(
        asOwner, 'rename_account', { account_id: id, name: 'Other' }
    );
    assert.deepEqual(renamed.data, { id, name: 'Other' });

    await db.knex('user_in_accounts')
        .where({ user_id: member.id, account_id: id }).del();
    const gone = await call(asMember, 'list_members', { account_id: id });
    assert.match(gone.text, /^accountForbidden: You do not have access/);
});

test('tools: a failure of ours says nothing of what broke', async t => {
    t.mock.method(console, 'error', () => {});
    const user = await createUser();
    const client = await connect(t, await makeToken(user.id));
    const answer = await call(client, 'list_members', {
        account_id: await accountIdOf(user.id), search: 'a\u0000b'
    });
    assert.ok(answer.isError);
    assert.match(answer.text, /^internal: /);
    assert.doesNotMatch(answer.text, /select|users|0x00/i);
});

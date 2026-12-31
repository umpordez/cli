---
name: write-test
description: What a test must prove here, and which one to copy. Use before writing, changing or deleting a test, and when a test breaks though the behavior is right.
---

# Write a test

A test says what someone who uses the code can see: what it returns,
the error it gives, what can be read back, what leaves for another
system. How it gets there is not its business.

## Two edits to imagine

| Edit | The test must |
|---|---|
| Break the behavior: a wrong value, a step skipped or done twice | Fail |
| Change only the inside: rename a helper, swap the order of two calls | Pass |

Rewrite or delete the one that gets either wrong. Make the first edit
for real once, see the test fail, and undo it.

## How

- Go in by the door its users have: the request, the exported function,
  the tool. Never export something only to test it.
- Write the expected value by hand, from what was asked. One computed by
  the code under test is always right.
- "It never happens" needs its pair, a case where it does.
- Check the status, the class or the key of an error, not its sentence.
- Replace only what is outside: the network, the clock, the email. A
  fake of our own code tests the fake.
- Each test makes the data it needs and does not depend on another.
- Never wait a fixed time: wait for the thing itself.
- Never loosen a test to make it pass. It changes when what was asked
  changed, and the reply says so.

No test is better than one that only tests its fakes. When there is no
cheap way to write one, check it by hand and say so.

## Which one to copy

| To test | Copy |
|---|---|
| A rule with no database and no network | A file of its own for the rule, and a test that calls it with plain values |
| A route, and who may call it | `server/tests/api/http.test.ts`, with the people of `server/tests/helpers.ts` <!-- if server --> |
| A route that reads or writes files | `server/tests/api/storage.test.ts`, over `server/tests/fake-storage.ts` <!-- if server --> |
| A screen of the admin, and who sees it | `ui/admin/tests/permissions.test.tsx`, over `ui/admin/tests/fake-api.ts` <!-- if admin --> |
| A page of the site | `ui/site/tests/pages.test.ts`: a page in `PUBLIC_PATHS` also goes in its `PAGES` <!-- if site --> |
| A tool | `server/tests/mcp/tools.test.ts` <!-- if mcpServer server --> |
| A tool | `server/tests/mcp/find-notes.test.ts` <!-- if mcpServer !server --> |
| A rule of the app | `src/services/review-prompt-plan.test.ts` <!-- if mobile --> |
| A resource, from the request to the database | `tests/items.test.ts` <!-- if localWeb --> |

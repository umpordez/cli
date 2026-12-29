---
name: sync-data
description: Decides what syncs between the devices and the server, how each kind of data settles a conflict, and how to build it. Use before adding sync, offline writes, a queue, multi-device or shared data to the mobile app, or when a synced change is lost, repeated or comes back.
---

# Sync data

There is no sync here yet, only the backup: one JSON per person, where
the last device wins. That is enough for one person on one phone. Sync
is for data that two devices, two people or the webapp also write.

## 1. Choose for each table, never for the app

Write this table for the owner before any code. When a row fits two
lines, split the data.

| The data | Goes | On a conflict |
|---|---|---|
| Theme, drafts, caches, what is of this phone | nowhere | none |
| Catalog, plan, what only the server writes | down | none: the device never edits it |
| Events, history, measurements | up and down | none: a row is only inserted, and a repeated id is ignored |
| A record with independent fields: item, profile | both | only the changed fields travel, and the last to arrive wins, field by field |
| Long text, or any field whose loss hurts | both | the server refuses an old base, and both versions are kept for the person to choose |
| A set: tags, favorites, members | both | a row per element, added or deleted, never a list in a field |
| An order the person drags | both | a text key between its two neighbors, in the moved row only; ties by `id` |
| Money, stock, permission, a booking | a request up, the result down | the server decides and may refuse; the screen shows it as pending |
| A file | both | uploaded first under a key that never changes, then the row that names it |

- A total is never synced: sync the events and sum them.
- Two people typing in the same text at once is the only case for a
  CRDT, with a library. Ask the owner before adding it.

## 2. Choose how much goes to the phone

- The scope is the account, and the server takes it from the login,
  never from the body.
- Cut a big table by something that never changes in a row, as its
  creation date: the last 90 days, older on demand. With a filter on a
  field that changes, a row that leaves it is never heard of again.
- The answer lists the scopes the person can still see. The phone erases
  the ones that are gone.

## 3. The server

- The device makes the `id` (UUID). Upsert with
  `ON CONFLICT (id) DO UPDATE … WHERE` the account is the same, and no
  row returned is a refusal.
- **The cursor is a counter per account, raised inside the transaction
  that writes.** A date or a common sequence loses rows: who takes a
  number first may commit last, after the reader went by. Here the lock
  on the counter makes the order of the numbers the order of the
  commits. A trigger does it, so the webapp and the console count too:

```sql
CREATE TABLE sync_scopes (
    account_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    seq BIGINT NOT NULL
);

CREATE FUNCTION next_sync_seq() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO sync_scopes AS s (account_id, seq)
    VALUES (NEW.account_id, 1)
    ON CONFLICT (account_id) DO UPDATE SET seq = s.seq + 1
    RETURNING s.seq INTO NEW.sync_seq;
    RETURN NEW;
END $$;

CREATE TRIGGER items_sync_seq BEFORE INSERT OR UPDATE ON items
FOR EACH ROW EXECUTE FUNCTION next_sync_seq();
```

- Each synced table has `sync_seq BIGINT NOT NULL`, an index on
  `(account_id, sync_seq)` and `utc_deleted_on`. A delete is an update of
  that column, and it wins over an edit.
- Deleted rows are really erased after 90 days. A cursor older than that
  gets `reset: true`: the phone replaces all but its pending changes.
- One route, `POST /api/sync`: the changes and the cursor go, and the
  result of each change, the rows after the cursor, the new cursor and
  `more` come back. All tables share the cursor: read them in one query,
  ordered by `sync_seq`, with a limit.
- Each change has a `change_id`, saved with its result in the same
  transaction as the write. The same id again gets the same result.
- One transaction per change: a refused one does not undo the others.
- Parse each table with its own zod schema, a list of allowed fields.
  Roles are checked as in any route, see
  [server-feature](../server-feature/SKILL.md).

## 4. The phone

- A screen reads and writes SQLite only. No tap waits for the network.
- The write and its line in the queue are one SQLite transaction.
- The queue has at most two lines for each row: one `sending`, which
  never changes until it is answered, and one `waiting`, where new edits
  are joined. A retry repeats the same `change_id` and body. An edit made
  while the first travels is not lost, and does not conflict with it.
- A change has only the fields that were edited. An old version of the
  app then never erases a field it does not know.
- Where the base matters, it is the `sync_seq` of the row when the edit
  began. The answer to `sending` gives `waiting` its new base.
- A row that arrives is written with the pending fields on top. Rows and
  cursor are saved in one transaction.
- Send first, then receive until `more` is false. One run at a time: on
  open, on return to the app, when the network is back and two seconds
  after a write.
- No network or a 5xx: try again later, waiting twice as long each time
  up to 15 minutes, with some chance in it. Refused: take it off the
  queue, fetch the row again and tell the person. One bad change never
  holds the others.
- The clock of a phone never decides who wins. When something happened is
  a field like any other.
- Do not replace what the person is editing on the screen: apply it when
  they leave.

## 5. Login, logout and the backup

- What was made without a login enters the queue at the first login.
- Logout sends the queue first. If it cannot, ask before erasing.
- An answer that arrives after a logout or a change of account is thrown
  away.
- A synced table leaves the backup, or a restore brings deleted rows
  back. It is still erased on logout: `USER_TABLES` does both today, so
  split it.
- Changes to what is collected change the privacy answers of the stores.

## 6. Prove it

Put the rules in files with no React and no Expo, as
`src/services/backup/tables.ts` of the app, and test two devices
(`node:sqlite`) against one server:

1. The answer is lost and the change is sent again: it lands once.
2. Both edit different fields offline: both edits stay.
3. Both edit the same field: every device ends equal.
4. One deletes and the other edits: it stays deleted everywhere.
5. An edit is made while the previous one travels: both land.
6. One change is refused: the next ones land.
7. Two transactions on the server, the first to start commits last: the
   reader gets both.
8. Someone of another account sends the id of a row: refused, unchanged.
9. After any random order of these, with the queue empty, all are equal.

Start with one table, end to end, and only then the second. When it
works, this skill points to those files instead of explaining them.

---
name: code-style
description: How a line of code looks here, with early returns, flat bodies, classes instead of functions inside functions, clear names and plain async. Use before writing or changing any code, and when asked about naming, formatting or the standard of the project.
---

# Code style

The code around you wins: when a file already does it another way, on
purpose, follow the file. For the rest, this is the default.

Lint holds the format, and `npm run lint -- --fix` writes most of it:
4 spaces, 80 columns (more in JSX), `;` at the end, single quotes, no
trailing comma, a space after each comma, braces on every `if` and loop
with the body on its own line. Do not spend a thought on those.

## Shape of a function

- **Return early.** Refuse the wrong cases at the top, one `if` each,
  and leave the real work at the end, not indented. No `else` after a
  `return`. Lint stops the fourth level of nesting: long before it,
  give the inner part a name.
- A function does one thing and fits on a screen. The one that reads
  like a summary calls the ones that do the work.
- A function with a body is a declaration, at the level of the file. An
  arrow is for a callback or a single expression.
- Two choices are a ternary. Three are an `if` with returns, or an
  object read by key.
- No endless loop. Work in batches is one function that gets the next
  batch, and one that returns when it comes empty.

```ts
async function sendInvite(accountId: string, email: string): Promise<void> {
    const account = await accounts.find(accountId);
    if (!account) {
        throw new NotFoundError('accountNotFound');
    }
    if (account.members.includes(email)) {
        return;
    }

    await invites.add({ accountId, email });
}
```

## Classes, not functions inside functions

**No function is declared inside another:** to follow it, the reader has
to hold every variable of the outer one.

| You have | Write |
|---|---|
| Inner functions that share variables | A class: the variables are its private fields, the functions are its methods |
| Inner functions that share nothing | Functions of the file |
| Several of the same kind of thing | A base class with the common flow, in a file of its own named `base-<name>.ts`. Each one extends it and says only what is its own |
| An `if` on the kind, or an optional function, in who calls | A default in the base, and an `override` |
| Data and the steps over it in one class | Two classes: one keeps, one drives |
| A class with one method and no state | A function |

One public method reads like a summary, the private ones do the work:

```ts
class InviteList {
    private readonly refused: string[] = [];

    constructor(private readonly accountId: string) {}

    async send(emails: string[]): Promise<string[]> {
        for (const email of emails) {
            await this.sendOne(email);
        }
        return this.refused;
    }

    private async sendOne(email: string): Promise<void> {
        if (!isEmail(email)) {
            this.refused.push(email);
            return;
        }
        await sendInvite(this.accountId, email);
    }
}
```

Fine as they are: a short callback, a hook or a handler in a React
component, the `resolve` of a promise.
To copy: `server/core/outgoing-log.ts`, over `request-logger.ts`. <!-- if server -->
To copy: `server/core/outgoing-log.ts`, over `request-logger.ts`. <!-- if mcpServer !server -->
To copy: `server/core/outgoing-log.ts`, over `request-logger.ts`. <!-- if localWeb -->
To copy: `src/services/session/session.ts`. <!-- if fullApp !server -->

## Names

- Classes, types and React components in PascalCase; variables and
  functions in camelCase.
- A function starts with a verb and says what it changes:
  `updateMember`, not `handleClick` or `process`. A boolean reads as a
  question: `isOpen`, `hasMembers`, `canWrite`.
- Name the thing, not its kind: not `data`, `info`, `state`, `item2`.
- Read far from where it is made, a name says it alone: `maxJobs`, not
  `most`; `retryDelay`, not `wait`; `RUN_INTERVAL`, not `EVERY`. A limit
  starts with `MAX_` or `MIN_` and says of what: `MAX_LINE_CHARS`.
- One thing has one name in the table, the model, the route and the
  screen. Before inventing a name, look at what the neighbors use.

## Conditions and values

- `if (!name)` for "nothing here". Compare with `undefined` or `null`
  only when `0`, `''` or `false` are good answers.
- `&&` inside `||` gets parentheses. A long condition breaks before the
  operator, one test per line, or becomes a `const` with a name.
- A string is built with a template literal. `+` only breaks a long
  one in two lines.
- `map`, `filter`, `find` and `some` of the language, not a library. A
  loop with an effect is `for … of`.
- A regex is for a format: a token, a version. The rest has a name in
  the language: `includes`, `startsWith`, `replaceAll`, `URL`, zod. One
  with `g` remembers where it stopped: it is born where it is used.
- A fixed set of strings is a union of literals, not `string`.

## Layout

- A blank line between preparing, doing and returning.
- An object with several keys has one per line once it does not fit.
- A chain stays on one line if it fits. If not, each call has its line,
  indented:

```ts
const names = members
    .filter(member => member.isActive)
    .map(member => member.name)
    .sort();
```

- A long destructuring or list of arguments breaks inside its braces,
  never after the `=`.

## Types

- No `any`: `unknown`, then narrow it. `interface` for objects, and the
  return type written on what is exported.
- `rows[0]` and `map.get(key)` may be `undefined`: check, give a default
  or throw, never `!`. An optional property that may be handed
  `undefined` says so (`name?: string | undefined`).
- What comes from outside has no type until zod parses it: a request,
  an answer of `fetch`, `JSON.parse`, a stored value. Never `as`.

## Async and errors

- `await` with `try/catch/finally`, not a chain of `.then()`. Calls that
  do not depend on each other go together in `Promise.all`.
- A promise is awaited, returned, or marked `void` when nobody waits for
  it on purpose. Return a value only when someone reads it.
- An empty `catch` is a bug, and so is one that turns every error into
  the same quiet answer: name the error it expects and throw the rest.
- Never wait a fixed time for something to be ready, and never do work
  when a file is imported: export a function and call it.

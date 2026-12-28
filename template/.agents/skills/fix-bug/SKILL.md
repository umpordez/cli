---
name: fix-bug
description: Finds the cause of a bug before changing code. Use when something is broken, fails, crashes, is slow or behaves differently from what is expected, and when a test fails.
---

# Fix a bug

A line that "might help" is a guess, not a fix. Every line that ships
answers to something you saw happen. When the question is only why,
answer why: commands and queries that look, and no edit until the owner
asks for one.

1. **Reproduce it.** The failing test, the request, the tap. Write down
   what came out and what should have. When it cannot be reproduced,
   say so and ask for what is missing: do not patch blind.
2. **Find the cause.** Read the whole error and the log line. Cut the
   path in half: is the data already wrong here? Repeat until one place
   is left. `git log -S '<code>'` says when it came and why.
   Read the code that runs, that of `node_modules` included, and say
   whose fault it is: ours, the package's, the configuration's or the
   data's. A wrong configuration fails with a clear error where it is
   needed; it is not hidden from the lists.
3. **Ask who else has it.** Search for the same pattern. A fix in the
   shared function beats one in each caller, once you know what each
   caller needs from it.
4. **Write the test that fails**, and see it fail for that reason. The
   `write-test` skill says what makes a good one.
5. **Fix it where the wrong value is born,** not where it hurts. A `??`,
   a retry, a delay or a `catch` that quiets the symptom is not a fix.
6. **Remove what the wrong guesses left:** logs, checks, flags.
7. **Repeat step 1.** The same steps now give the right answer. Then the
   `finish-change` skill.

## When two fixes failed

Suspect what they had in common, not the fixes. Write in one sentence
what both took for granted, and find something you could observe that
would come out differently if it were false. Look at it before writing a
third fix.

## Tools that save time here

- `./scripts/app/db.sh "SELECT …"` reads the database of the app in the <!-- if mobile -->
  simulator. <!-- if mobile -->
- `createApp({ createContext })` swaps the Context in a test, to make a <!-- if server -->
  model fail on purpose. <!-- if server -->
- `{{PROJECT_SLUG}} doctor` checks Node, the database and the port. <!-- if localWeb -->
- `git bisect run <command>` finds the commit, when it used to work.

## The reply

It says what was broken, why, what changed and how you saw it work.

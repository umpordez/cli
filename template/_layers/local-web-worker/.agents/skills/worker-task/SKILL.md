---
name: worker-task
description: The rules of the worker, the second process that runs on its own. Use before changing anything in server/apps/worker/, what runs on a schedule, how often, or work that takes too long for a route.
---

# Work in the worker

What runs is `runTask()` and how often is `RUN_INTERVAL`, both in
`server/apps/worker/task.ts`. What it returns is `RunResult`, in
`shared/worker.ts`. Its test is `tests/worker.test.ts`.

- Only one worker runs per database. Do not work around the lock: make
  the task do more.
- A run never overlaps another: `Runner` joins the one that is going.
- A run can stop in the middle, and the next one starts from the
  beginning. Write a task that can run twice: look for what is still to
  be done, and mark each piece as it is done.
- It listens only on `127.0.0.1`, for the site and the commands, which
  go through `server/apps/worker/client.ts`.
- Work a person starts and that takes long also belongs here: the route
  answers 202, and the page follows it.

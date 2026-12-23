import '#core/env.js';

import { parseArgs, runTask, listTasks, type ConsoleTask } from './runner.js';

import exampleTask from './tasks/example.js';
import seedAdminTask from './tasks/seed-admin.js';

const tasks: ConsoleTask[] = [
    exampleTask,
    seedAdminTask,
];

const args = parseArgs(process.argv);

if (!args.task) {
    listTasks(tasks);
    process.exit(0);
}

await runTask(tasks, args.task as string, args);
process.exit(0);

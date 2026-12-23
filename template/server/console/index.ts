import '#core/env.js';

import { parseArgs, runTask, listTasks, type ConsoleTask } from './runner.js';

import exampleTask from './tasks/example.js';
//: if mcpServer server
import mcpTokenTask from './tasks/mcp-token.js';
//: end
import seedAdminTask from './tasks/seed-admin.js';

const tasks: ConsoleTask[] = [
    exampleTask,
    //: if mcpServer server
    mcpTokenTask,
    //: end
    seedAdminTask,
];

const args = parseArgs(process.argv);

if (!args.task) {
    listTasks(tasks);
    process.exit(0);
}

await runTask(tasks, args.task as string, args);
process.exit(0);

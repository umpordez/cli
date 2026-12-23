import type { ConsoleTask } from '../runner.js';
import logger from '#core/logger.js';
import { MCP_TOKEN_DAYS } from '#core/models/mcp-token.js';

const task: ConsoleTask = {
    name: 'mcp-token',
    description: 'Make a token for an AI app to use the MCP server as a user',

    async run(context, args) {
        const days = MCP_TOKEN_DAYS.find(
            option => String(option) === String(args.days ?? 90)
        );
        if (typeof args.email !== 'string' || !days) {
            logger.error(
                'Usage: npm run console -- --task=mcp-token '
                + '--email=ana@example.com [--name=Claude] '
                + `[--days=${MCP_TOKEN_DAYS.join('|')}] [--write]`
            );
            process.exit(1);
        }

        const user = await context.user.findByEmail(args.email);
        const { token } = await context.mcpToken.create(user.id, {
            name: typeof args.name === 'string' ? args.name : 'Console',
            days,
            canWrite: args.write === true
        });

        console.log(
            `\n  MCP token of ${user.email}: ${token}\n`
            + '  It is shown only now, and works for '
            + `${days} days. ${args.write === true
                ? 'It reads and changes.'
                : 'It only reads: --write makes one that changes things.'}\n`
        );
    }
};

export default task;

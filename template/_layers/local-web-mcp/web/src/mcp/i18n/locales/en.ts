export default {
    title: 'Your AI app',
    about: 'The AI app you already use (Claude, ChatGPT, Cursor, Gemini and others) can work on your {{PROJECT_NAME}} over MCP: it reads what is here and writes back. It deletes nothing.',
    command: 'An app that runs a command',
    commandHint: 'Most of them. Paste this in the MCP settings of the app:',
    commandOnly: 'Or, where it asks only for the command:',
    commandNeeds: 'It needs the command on this computer: "npm link", in the folder of the app, gives it.',
    address: 'An app that connects to an address',
    up: 'On',
    down: 'Off',
    upHint: 'It is running. Give this address to the app:',
    downHint: 'Leave this running in a terminal, and the address shows here:',
    onlyHere: 'Only this computer gets there. For ChatGPT or claude.ai in the browser, run "{{PROJECT_SLUG}} tunnel" in a terminal.',
    can: 'What it can do: {{count}} tools',
    canHint: 'Each one is an entry of server/apps/mcp/tools.ts.',
    reads: 'Reads',
    changes: 'Changes',
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Could not copy. Select the text instead.',
    tools: {
        find_items: 'Look in your items, by text or by status',
        add_item: 'Add an item',
        change_item: 'Change an item: name, status, notes or due date'
    }
};

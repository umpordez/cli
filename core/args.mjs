const SWITCHES = new Set(['yes', 'worker', 'mcp', 'all']);

function takesValue(args, i) {
    const next = args[i + 1];
    return args[i].startsWith('--')
        && !SWITCHES.has(args[i].slice(2))
        && next !== undefined && !next.startsWith('--');
}

export function parseFlags(args) {
    return Object.fromEntries(args.flatMap((arg, i) => arg.startsWith('--')
        ? [[arg.slice(2), takesValue(args, i) ? args[i + 1] : true]]
        : []));
}

export function positional(args) {
    return args.filter((arg, i) => !arg.startsWith('--')
        && !(i > 0 && takesValue(args, i - 1)));
}

export const isHelp = args => args.includes('--help') || args.includes('-h');

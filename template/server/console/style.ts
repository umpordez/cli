import { styleText } from 'node:util';

type Format = Parameters<typeof styleText>[0];

const { env } = process;

export const isDumb = env.TERM === 'dumb';

export function hasColor(
    stream: { isTTY?: boolean } = process.stdout,
    vars: NodeJS.ProcessEnv = env
): boolean {
    if (vars.FORCE_COLOR) {
        return vars.FORCE_COLOR !== '0';
    }
    return !vars.NO_COLOR && !vars.NODE_DISABLE_COLORS
        && vars.TERM !== 'dumb' && !!stream.isTTY;
}

export function paint(
    format: Format, text: string, stream: { isTTY?: boolean } = process.stdout
): string {
    return hasColor(stream)
        ? styleText(format, text, { validateStream: false })
        : text;
}

export const bold = (text: string): string => paint('bold', text);
export const dim = (text: string): string => paint('dim', text);

export const hasUnicode = process.platform === 'win32'
    ? !!env.WT_SESSION || env.TERM_PROGRAM === 'vscode'
    : env.TERM !== 'linux' && !isDumb;

export type State = 'ok' | 'warn' | 'fail' | 'off';

const MARKS: Record<State, [string, string, Format]> = {
    ok: ['✔', '+', 'green'],
    warn: ['!', '!', 'yellow'],
    fail: ['✖', 'x', 'red'],
    off: ['○', '-', 'dim']
};

export function mark(state: State): string {
    const [unicode, ascii, color] = MARKS[state];
    return paint(color, hasUnicode ? unicode : ascii);
}

export function fit(text: string, used = 0): string {
    const room = (process.stdout.columns || 80) - used - 1;
    return text.length > room ? `${text.slice(0, room - 1)}…` : text;
}

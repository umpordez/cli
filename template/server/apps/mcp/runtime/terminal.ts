import readline from 'node:readline';
import { Writable } from 'node:stream';
import { styleText } from 'node:util';

export const canAsk = (): boolean =>
    !!process.stdin.isTTY && !!process.stdout.isTTY && !process.env.CI;

export const bold = (text: string): string => styleText('bold', text);
export const dim = (text: string): string => styleText('dim', text);

export function mark(state: 'ok' | 'warn'): string {
    return state === 'ok' ? styleText('green', '+') : styleText('yellow', '!');
}

function question(text: string, isSecret: boolean): Promise<string> {
    let isMuted = false;
    const lines = readline.createInterface({
        input: process.stdin,
        output: new Writable({
            write(chunk, _encoding, done) {
                if (!isMuted) {
                    process.stdout.write(chunk);
                }
                done();
            }
        }),
        terminal: true
    });
    return new Promise(resolve => {
        lines.on('SIGINT', () => {
            process.stdout.write('\n');
            process.exit(130);
        });
        lines.on('close', () => resolve(''));
        lines.question(text, answer => {
            if (isMuted) {
                process.stdout.write('\n');
            }
            resolve(answer.trim());
            lines.close();
        });
        isMuted = isSecret;
    });
}

export const ask = (text: string): Promise<string> => question(text, false);

export const askSecret = (text: string): Promise<string> =>
    question(text, true);

export async function confirm(text: string): Promise<boolean> {
    return !/^n/i.test(await ask(`${text} ${dim('[Y/n]')} `));
}

async function pickByNumber<T>(options: T[]): Promise<T> {
    const picked = options[Number(await ask('> [1] ') || 1) - 1];
    if (picked) {
        return picked;
    }
    console.log(`Type a number from 1 to ${options.length}.`);
    return pickByNumber(options);
}

export async function choose<T extends { label: string; hint?: string }>(
    title: string, options: T[]
): Promise<T> {
    console.log(`\n${bold(title)}`);
    options.forEach(({ label, hint }, at) => {
        console.log(`  ${at + 1}) ${label}`);
        if (hint) {
            console.log(dim(`     ${hint}`));
        }
    });
    return pickByNumber(options);
}

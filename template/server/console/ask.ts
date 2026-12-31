import { on } from 'node:events';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import {
    bold, dim, fit, hasUnicode, isDumb, mark, paint
} from './style.js';

const POINTER = hasUnicode ? '❯' : '>';

export const canAsk = (): boolean =>
    !!process.stdin.isTTY && !!process.stdout.isTTY && !process.env.CI;

export const canDraw = (): boolean => canAsk() && !isDumb;

function leave(): never {
    process.stdout.write('\n');
    process.exit(130);
}

function question(text: string, isSecret: boolean): Promise<string> {
    let isMuted = false;
    const terminal = readline.createInterface({
        input: process.stdin,
        output: new Writable({
            write(chunk, _encoding, done) {
                if (!isMuted) {
                    process.stdout.write(chunk);
                }
                done();
            }
        }),
        terminal: !!process.stdin.isTTY
    });
    return new Promise(resolve => {
        terminal.on('SIGINT', leave);
        terminal.on('close', () => resolve(''));
        terminal.question(text, answer => {
            if (isMuted) {
                process.stdout.write(
                    `${dim(answer ? '(hidden)' : '(empty)')}\n`
                );
            }
            resolve(answer.trim());
            terminal.close();
        });
        isMuted = isSecret && !!process.stdin.isTTY;
    });
}

export function ask(text: string): Promise<string> {
    return question(text, false);
}

export function askSecret(text: string): Promise<string> {
    return question(text, true);
}

export async function confirm(text: string): Promise<boolean> {
    return !/^n/i.test(await ask(`${text} ${dim('[Y/n]')} `));
}

export interface Option {
    label: string;
    hint?: string;
}

async function pickByNumber<T extends Option>(options: T[]): Promise<T> {
    const picked = options[Number(await ask('> [1] ') || 1) - 1];
    if (picked) {
        return picked;
    }
    console.log(`Type a number from 1 to ${options.length}.`);
    return pickByNumber(options);
}

async function chooseByNumber<T extends Option>(options: T[]): Promise<T> {
    options.forEach(({ label, hint }, at) => {
        console.log(`  ${at + 1}) ${label}`);
        if (hint) {
            console.log(dim(`     ${hint}`));
        }
    });
    if (!process.stdin.isTTY) {
        throw new Error('This needs an answer: run it in a terminal.');
    }
    return pickByNumber(options);
}

class Menu {
    private selectedIndex = 0;

    constructor(private readonly options: Option[]) {}

    async pick(): Promise<number> {
        const { stdin, stdout } = process;
        readline.emitKeypressEvents(stdin);
        stdin.setRawMode(true);
        stdin.resume();
        stdout.write(this.text());
        try {
            await this.waitForEnter();
        } finally {
            stdin.setRawMode(false);
            stdin.pause();
        }
        this.goToTop();
        readline.clearScreenDown(stdout);
        return this.selectedIndex;
    }

    private async waitForEnter(): Promise<void> {
        const presses = on(process.stdin, 'keypress') as
            AsyncIterable<[string | undefined, readline.Key]>;
        for await (const [typed, key] of presses) {
            if (key.name === 'return') {
                return;
            }
            this.handleKey(typed, key);
        }
    }

    private handleKey(typed: string | undefined, key: readline.Key): void {
        if (key.ctrl && key.name === 'c') {
            process.stdin.setRawMode(false);
            leave();
        }
        this.selectedIndex = this.indexAfter(typed, key.name);
        this.goToTop();
        process.stdout.write(this.text());
    }

    private indexAfter(typed: string | undefined, key?: string): number {
        const { length } = this.options;
        if (key === 'up' || key === 'k') {
            return (this.selectedIndex + length - 1) % length;
        }
        if (key === 'down' || key === 'j') {
            return (this.selectedIndex + 1) % length;
        }
        const number = Number(typed);
        return number >= 1 && number <= length
            ? number - 1
            : this.selectedIndex;
    }

    private lines(): string[] {
        return [
            ...this.options.flatMap(({ label, hint }, at) => [
                at === this.selectedIndex
                    ? paint('cyan', fit(`${POINTER} ${label}`, 2))
                    : fit(`  ${label}`, 2),
                ...hint ? [dim(fit(`    ${hint}`, 2))] : []
            ]),
            dim(fit('Up and down or a number, then Enter', 2))
        ];
    }

    private text(): string {
        return this.lines().map(line => `\x1b[2K  ${line}\n`).join('');
    }

    private goToTop(): void {
        readline.moveCursor(process.stdout, 0, -this.lines().length);
    }
}

export async function choose<T extends Option>(
    title: string, options: T[]
): Promise<T> {
    console.log('');
    console.log(bold(title));
    if (!canDraw()) {
        return chooseByNumber(options);
    }

    const chosen = options[await new Menu(options).pick()];
    if (!chosen) {
        throw new Error('There was nothing to choose from');
    }
    console.log(`  ${mark('ok')} ${chosen.label}`);
    return chosen;
}

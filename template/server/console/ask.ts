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

export async function choose<T extends Option>(
    title: string, options: T[]
): Promise<T> {
    console.log('');
    console.log(bold(title));
    if (!canDraw()) {
        return chooseByNumber(options);
    }

    const { stdin, stdout } = process;
    let at = 0;
    const lines = (): string[] => [
        ...options.flatMap(({ label, hint }, idx) => [
            idx === at
                ? paint('cyan', fit(`${POINTER} ${label}`, 2))
                : fit(`  ${label}`, 2),
            ...hint ? [dim(fit(`    ${hint}`, 2))] : []
        ]),
        dim(fit('Up and down or a number, then Enter', 2))
    ];
    function draw(isFirst = false): void {
        const all = lines();
        if (!isFirst) {
            readline.moveCursor(stdout, 0, -all.length);
        }
        stdout.write(all.map(line => `\x1b[2K  ${line}\n`).join(''));
    }

    readline.emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();
    draw(true);
    try {
        await new Promise<void>(resolve => {
            function onKey(typed: string | undefined, key: readline.Key) {
                const number = Number(typed);
                if (key.ctrl && key.name === 'c') {
                    stdin.setRawMode(false);
                    leave();
                }
                if (key.name === 'return') {
                    stdin.off('keypress', onKey);
                    return resolve();
                }
                if (key.name === 'up' || key.name === 'k') {
                    at = (at + options.length - 1) % options.length;
                } else if (key.name === 'down' || key.name === 'j') {
                    at = (at + 1) % options.length;
                } else if (number >= 1 && number <= options.length) {
                    at = number - 1;
                }
                draw();
            }
            stdin.on('keypress', onKey);
        });
    } finally {
        stdin.setRawMode(false);
        stdin.pause();
    }
    readline.moveCursor(stdout, 0, -lines().length);
    readline.clearScreenDown(stdout);
    const chosen = options[at];
    if (!chosen) {
        throw new Error('There was nothing to choose from');
    }
    console.log(`  ${mark('ok')} ${chosen.label}`);
    return chosen;
}

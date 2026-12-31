import chalk from 'chalk';

export const green = chalk.hex('#02e027');
export const cyan = chalk.hex('#00fff9');
export const red = chalk.hex('#ff3c00');
export const yellow = chalk.hex('#ffb800');
export const dim = chalk.hex('#a0a0a0');

export function refuse(message, ...hints) {
    console.log(red(message));
    for (const hint of hints) {
        console.log(dim(`  ${hint}`));
    }
    process.exitCode = 1;
}

export function stop(message, ...hints) {
    refuse(message, ...hints);
    process.exit();
}

export function stopWithHelp(message) {
    console.log(red(message));
    console.log(`Run ${green('umpordez --help')} to see the options.`);
    process.exit(1);
}

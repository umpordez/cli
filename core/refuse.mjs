import { dim, green, red } from './colors.mjs';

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

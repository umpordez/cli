import readline from 'node:readline/promises';
import { dim, green, red, yellow } from '../terminal.mjs';
import { isBinary } from '../render.mjs';

const MAX_LINES_SHOWN = 20;

async function askLine(question) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    try {
        return (await rl.question(question)).trim().toLowerCase();
    } finally {
        rl.close();
    }
}

function changedLines(mine, theirs) {
    const [a, b] = [mine, theirs].map(buf => buf.toString('utf8').split('\n'));
    const rows = Array.from({ length: Math.max(a.length, b.length) });
    return rows.flatMap((_, i) => a[i] === b[i] ? [] : [
        ...(a[i] === undefined ? [] : [red(`  - ${a[i]}`)]),
        ...(b[i] === undefined ? [] : [green(`  + ${b[i]}`)])
    ]);
}

function showPreview(rel, mine, theirs) {
    if (isBinary(rel)) {
        console.log(dim('  (binary file, diff omitted)'));
        return;
    }
    const lines = changedLines(mine, theirs);
    if (!lines.length) {
        console.log(dim('  (no line-level changes, likely whitespace)'));
        return;
    }
    for (const line of lines.slice(0, MAX_LINES_SHOWN)) {
        console.log(line);
    }
    if (lines.length > MAX_LINES_SHOWN) {
        console.log(dim('  ... (truncated)'));
    }
}

function showBoth(mine, theirs) {
    console.log('');
    console.log(mine.toString('utf8'));
    console.log(dim('  --- vs ---'));
    console.log(theirs.toString('utf8'));
    console.log('');
}

export async function askOverride(rel, mine, theirs, why) {
    console.log('');
    console.log(yellow(`  ${rel}`) + dim(` (${why})`));
    showPreview(rel, mine, theirs);
    const answer = await askLine(
        '  override? [y/N/d=show full diff/a=accept all] '
    );
    if (answer === 'd') {
        showBoth(mine, theirs);
        return askOverride(rel, mine, theirs, why);
    }
    return { override: ['y', 'a'].includes(answer), all: answer === 'a' };
}

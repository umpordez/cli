import {
    existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
    writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
    PLAY_LISTING, STORE_CONFIG, count, isStarter, readJson
} from '../store/lib.mjs';
import { hasContent } from './changelog.mjs';
import { Stop, ask, list, runShowing } from './terminal.mjs';

export const LIMITS = { apple: 4000, play: 500 };
const MAX_TITLE_CHARS = 80;
const STORES = { apple: 'App Store', play: 'Google Play' };
const EMOJI = new RegExp('(?![\\u00a9\\u00ae\\u2122])'
    + '\\p{Extended_Pictographic}|\\p{Regional_Indicator}|\\u20e3', 'u');
const LONG_DASH = /[\u2013\u2014]/;
const SPACED_HYPHEN = /\S +- +\S/;
const CONTROL = /(?!\n)\p{Cc}/u;

function textProblems(where, text, limit) {
    if (typeof text !== 'string' || !text.trim()) {
        return [`${where}: empty or missing`];
    }
    const length = count(text.trim());
    return [
        [length > limit, `${length} characters, limit ${limit}`],
        [LONG_DASH.test(text), 'has an em or en dash'],
        [SPACED_HYPHEN.test(text), 'has a hyphen as a separator'],
        [EMOJI.test(text), 'has an emoji'],
        [CONTROL.test(text), 'has a control character'],
        [isStarter(text), 'still says TODO']
    ].filter(([isWrong]) => isWrong).map(([, why]) => `${where}: ${why}`);
}

function isRecord(value) {
    return typeof value === 'object' && value !== null
        && !Array.isArray(value);
}

export function notesProblems(notes, locales) {
    if (!isRecord(notes)) {
        return ['not a JSON object with apple and play'];
    }
    const problems = Object.keys(notes)
        .filter(key => !['title', 'apple', 'play'].includes(key))
        .map(key => `${key}: not a field of the notes`);
    if (notes.title) {
        problems.push(...textProblems('title', notes.title, MAX_TITLE_CHARS));
        if (/[\n()[\]]/.test(notes.title)) {
            problems.push('title: one line, no brackets');
        }
    }
    for (const [store, limit] of Object.entries(LIMITS)) {
        const texts = isRecord(notes[store]) ? notes[store] : {};
        for (const locale of locales[store]) {
            problems.push(...textProblems(
                `${store} ${locale}`, texts[locale], limit
            ));
        }
        problems.push(...Object.keys(texts)
            .filter(locale => !locales[store].includes(locale))
            .map(locale => `${store} ${locale}: not a locale here`));
    }
    return problems;
}

export function trimmed(notes, locales) {
    const texts = store => Object.fromEntries(
        locales[store].map(locale => [locale, notes[store][locale].trim()])
    );
    return {
        ...(notes.title ? { title: notes.title.trim() } : {}),
        apple: texts('apple'),
        play: texts('play')
    };
}

export function playNote(locale, code) {
    return join(PLAY_LISTING, locale, 'changelogs', `${code}.txt`);
}

export function lastPlayNote(locale) {
    const dir = join(PLAY_LISTING, locale, 'changelogs');
    const last = (existsSync(dir) ? readdirSync(dir) : [])
        .filter(name => /^\d+\.txt$/.test(name))
        .sort((a, b) => parseInt(b, 10) - parseInt(a, 10))[0];
    return last ? readFileSync(join(dir, last), 'utf8').trim() : '';
}

export function savedAppleNotes(locales) {
    const { info } = readJson(STORE_CONFIG).apple;
    return Object.fromEntries(locales.apple
        .map(locale => [locale, info[locale].releaseNotes ?? '']));
}

export function notesOfHalfwayRun(changelog, target, locales, options) {
    if (!options.flags.has('--current')
        || hasContent(changelog.unreleased.body)
        || locales.play.some(l => !existsSync(playNote(l, target.code)))) {
        return null;
    }
    const notes = {
        apple: savedAppleNotes(locales),
        play: Object.fromEntries(locales.play.map(locale => [
            locale, readFileSync(playNote(locale, target.code), 'utf8')
        ]))
    };
    return notesProblems(notes, locales).length ? null : notes;
}

export function blankNotes(locales, wantsTitle) {
    const texts = codes =>
        Object.fromEntries(codes.map(code => [code, '']));
    return {
        ...(wantsTitle ? { title: '' } : {}),
        apple: texts(locales.apple),
        play: texts(locales.play)
    };
}

function saveDraft(notes) {
    const file = join(
        mkdtempSync(join(tmpdir(), 'pre-release-')), 'notes.json'
    );
    writeFileSync(file, `${JSON.stringify(notes, null, 4)}\n`);
    return file;
}

function commandAgain(options, extra) {
    return ['umpordez pre-release', options.kind, ...options.flags, ...extra]
        .filter(Boolean).join(' ');
}

export function stopWithDraft(why, notes, options) {
    const file = saveDraft(notes);
    return new Stop(
        `${why}\nThe draft is in ${file}\nIt takes one text per locale, up `
        + `to ${LIMITS.apple} characters in "apple" and ${LIMITS.play} in `
        + '"play", from the changelog above. No emoji and no dash. In '
        + 'JSON a new line is \\n. Then run:\n'
        + `  ${commandAgain(options, ['--notes', `'${file}'`])}`
    );
}

export function readNotes(file, locales) {
    let notes = null;
    try {
        notes = readJson(file);
    } catch (err) {
        throw new Stop(`${file}: ${err.message}`);
    }
    const problems = notesProblems(notes, locales);
    if (problems.length) {
        throw new Stop(`${file} is not ready:\n${list(problems)}`);
    }
    return notes;
}

function eachText(notes) {
    return Object.keys(STORES).flatMap(store =>
        Object.entries(notes[store])
            .map(([locale, text]) => ({ store, locale, text })));
}

export function showNotes(notes) {
    if (notes.title) {
        console.log(`\nTitle: ${notes.title}`);
    }
    for (const { store, locale, text } of eachText(notes)) {
        console.log(`\n${STORES[store]}, ${locale} `
            + `(${count(text)}/${LIMITS[store]})\n`);
        console.log(text.split('\n').map(line => `    ${line}`).join('\n'));
    }
    console.log('');
}

function editorText(notes) {
    return [
        ...(notes.title === undefined ? [] : [`=== title\n${notes.title}`]),
        ...eachText(notes).map(({ store, locale, text }) =>
            `=== ${store} ${locale} (up to ${LIMITS[store]})\n${text}`)
    ].join('\n\n') + '\n';
}

function fromEditorText(text) {
    const notes = { apple: {}, play: {} };
    const parts = text.split(/^=== (title|apple|play)\b *(\S*).*$/m);
    for (let i = 1; i < parts.length; i += 3) {
        const [field, locale, value] = parts.slice(i, i + 3);
        if (field === 'title') {
            notes.title = value.trim();
        } else {
            notes[field][locale] = value.trim();
        }
    }
    return notes;
}

function editNotes(notes) {
    const file = join(
        mkdtempSync(join(tmpdir(), 'pre-release-')), 'notes.txt'
    );
    writeFileSync(file, editorText(notes));
    const editor = process.env.VISUAL || process.env.EDITOR || 'vi';
    if (!runShowing('sh', ['-c', `${editor} "$1"`, 'sh', file])) {
        console.error(`${editor} failed: the notes stay as they were.`);
        return notes;
    }
    return fromEditorText(readFileSync(file, 'utf8'));
}

export function acceptNotes(first, locales, options) {
    let notes = trimmed(first, locales);
    showNotes(notes);
    while (!options.flags.has('--yes')) {
        const problems = notesProblems(notes, locales);
        if (problems.length) {
            console.log(`Not ready:\n${list(problems)}`);
        }
        const answer = ask(problems.length
            ? '[e]dit or [s]top?'
            : '[a]ccept, [e]dit or [s]top?');
        if (answer === null || ['s', 'stop'].includes(answer)) {
            const file = saveDraft(notes);
            throw new Stop(`Stopped by you. The notes are kept in ${file}\n`
                + 'To use them: '
                + commandAgain(options, ['--notes', `'${file}'`]));
        }
        if (['a', 'accept'].includes(answer) && !problems.length) {
            break;
        }
        if (['e', 'edit'].includes(answer)) {
            notes = editNotes(notes);
            showNotes(notes);
        }
    }
    return trimmed(notes, locales);
}

export function writeNotes(notes, code) {
    const config = readJson(STORE_CONFIG);
    for (const [locale, text] of Object.entries(notes.apple)) {
        config.apple.info[locale].releaseNotes = text;
    }
    writeFileSync(STORE_CONFIG, `${JSON.stringify(config, null, 4)}\n`);
    for (const [locale, text] of Object.entries(notes.play)) {
        const file = playNote(locale, code);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, `${text}\n`);
    }
}

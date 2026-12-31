import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO } from '../store/lib.mjs';
import { Stop } from './terminal.mjs';

const CHANGELOG = join(REPO, 'CHANGELOG.md');
const CHANGELOG_PART = process.env.UMPORDEZ_CHANGELOG;
const BUILDS_HEADING = /\(Android versionCode \d+, iOS build \d+\)\s*$/;
const DATED_BUILDS_HEADING = /\] - \d{4}-\d{2}-\d{2} \(/;
const DATED_HEADING = /\] - \d{4}-\d{2}-\d{2}/;

function partOf(lines) {
    if (!CHANGELOG_PART) {
        return [0, lines.length];
    }
    const start = lines.indexOf(`# ${CHANGELOG_PART}`);
    if (start === -1) {
        throw new Stop(`CHANGELOG.md has no "# ${CHANGELOG_PART}".`);
    }
    const length = lines.slice(start + 1)
        .findIndex(line => line.startsWith('# '));
    return [start, length === -1 ? lines.length : start + 1 + length];
}

function findSection(lines, pattern) {
    const [from, to] = partOf(lines);
    const start = lines.findIndex((line, at) =>
        at >= from && at < to && pattern.test(line));
    if (start === -1) {
        return null;
    }
    const length = lines.slice(start + 1)
        .findIndex(line => /^##? |^\[[^\]]+\]: /.test(line));
    const end = length === -1 ? lines.length : start + 1 + length;
    return {
        start, end, body: lines.slice(start + 1, end).join('\n').trim()
    };
}

export function hasContent(body) {
    return body.split('\n')
        .some(line => line.trim() && !line.startsWith('### '));
}

function groupsOf(body) {
    const groups = new Map([['', []]]);
    let current = '';
    for (const line of body.split('\n')) {
        if (line.startsWith('### ')) {
            current = line.trim();
            groups.set(current, groups.get(current) ?? []);
        } else {
            groups.get(current).push(line);
        }
    }
    return new Map([...groups]
        .map(([heading, lines]) => [heading, lines.join('\n').trim()])
        .filter(([, text]) => text));
}

function mergeBodies(older, newer) {
    const groups = groupsOf(older);
    for (const [heading, text] of groupsOf(newer)) {
        const before = groups.get(heading);
        const gap = text.startsWith('- ') ? '\n' : '\n\n';
        groups.set(heading, before ? `${before}${gap}${text}` : text);
    }
    const preamble = groups.get('');
    groups.delete('');
    return [
        ...(preamble ? [preamble] : []),
        ...[...groups].map(([heading, text]) => `${heading}\n${text}`)
    ].join('\n\n');
}

export function readChangelog(version) {
    if (!existsSync(CHANGELOG)) {
        throw new Stop('CHANGELOG.md is missing.');
    }
    const lines = readFileSync(CHANGELOG, 'utf8').split('\n');
    const unreleased = findSection(lines, /^## \[unreleased\]/i);
    if (!unreleased) {
        throw new Stop('CHANGELOG.md has no ## [Unreleased] section.');
    }
    const escaped = version.replaceAll('.', '\\.');
    const section = findSection(lines, new RegExp(`^## \\[${escaped}\\]`));
    const lastKnown = lines.slice(...partOf(lines))
        .find(line => /^## \[\d/.test(line)
        && (BUILDS_HEADING.test(line) || DATED_HEADING.test(line)));
    return {
        lines,
        unreleased,
        section,
        namesBuilds: BUILDS_HEADING.test(lastKnown ?? ''),
        hasDateAndBuilds: DATED_BUILDS_HEADING.test(lastKnown ?? ''),
        body: mergeBodies(section?.body ?? '', unreleased.body)
    };
}

export function sectionHeading(changelog, target, title) {
    const today = new Date().toLocaleDateString('sv-SE');
    if (changelog.hasDateAndBuilds) {
        return `## [${target.version}] - ${today} (Android versionCode `
            + `${target.code}, iOS build ${target.build})`;
    }
    if (!changelog.namesBuilds) {
        return `## [${target.version}] - ${today}`;
    }
    return `## [${target.version}] ${title ? `${title} ` : ''}`
        + `(Android versionCode ${target.code}, iOS build ${target.build})`;
}

export function writeChangelog(changelog, target, title) {
    const { lines, unreleased, section, body } = changelog;
    const block = heading => [heading, '', ...body.split('\n'), ''];
    const top = [lines[unreleased.start], ''];
    const edits = section
        ? [
            { ...section, lines: block(lines[section.start]) },
            { ...unreleased, lines: top }
        ]
        : [{
            ...unreleased,
            lines: [
                ...top, ...block(sectionHeading(changelog, target, title))
            ]
        }];
    const out = [...lines];
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
        out.splice(edit.start, edit.end - edit.start, ...edit.lines);
    }
    writeFileSync(CHANGELOG, `${out.join('\n').trimEnd()}\n`);
}

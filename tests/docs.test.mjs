import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PRESETS, resolveDetails } from '../core/details.mjs';
import { renderTemplate } from '../core/render.mjs';
import { assertHas } from './assert-text.mjs';

const CLI = path.join(import.meta.dirname, '..');
const DOCS = ['README.md', 'AGENTS.md', 'STORE.md', 'ROADMAP.md',
    'CHANGELOG.md'];
const SOURCES = [
    'README.md',
    ...DOCS.map(rel => `template/${rel}`),
    'template/_layers/local-web/README.md',
    'template/_layers/local-web/AGENTS.md',
    ...fs.readdirSync(path.join(CLI, 'template'), { recursive: true })
        .filter(rel => rel.endsWith('/SKILL.md'))
        .map(rel => `template/${rel}`)
];
const withoutFrontmatter = text =>
    text.replace(/^---\n[^]*?\n---\n\n/, '');

const BLOCK = /^ *<!-- (if .+?|end) -->$/;
const INLINE = / +<!-- if .+? -->/;
const FENCE = /^ *```/;
const ROW = /^\|/;
const HEADING = /^(#+) (.+)$/;
const ITEM = /^( *)(?:[-*]|(\d+)\.) /;

function cells(row) {
    return row.replace(/`[^`]*`/g, 'code').replace(/\\\|/g, '')
        .split('|').length - 2;
}

function tableProblems(table, at) {
    const [header, rule, ...rows] = table;
    if (!rule || !/^\|( ?:?-+:? ?\|)+$/.test(rule)) {
        return [`${at}: a table row with no header above it`];
    }
    if (!rows.length) {
        return [`${at}: a table with a header and no row`];
    }
    return [header, rule, ...rows]
        .filter(row => !row.endsWith('|') || cells(row) !== cells(header))
        .map(row => `${at}: not the header's columns: ${row.slice(0, 50)}`);
}

function listProblems(lines) {
    const out = [];
    const expected = new Map();
    lines.forEach((line, i) => {
        const [, indent, number] = line.match(ITEM) ?? [];
        if (indent === undefined) {
            if (!/^ /.test(line) && line !== '') {
                expected.clear();
            }
            return;
        }
        if (line.replace(ITEM, '').replace(/^\[.\]/, '').trim() === '') {
            out.push(`${i + 1}: a list item with nothing in it`);
        }
        if (number !== undefined) {
            const next = expected.get(indent) ?? 1;
            if (Number(number) !== next) {
                out.push(`${i + 1}: step ${number}, after ${next - 1}`);
            }
            expected.set(indent, Number(number) + 1);
        }
    });
    return out;
}

function proseProblems(lines) {
    const out = [];
    lines.forEach((line, i) => {
        const before = lines[i - 1] ?? '';
        const after = lines[i + 1] ?? '';
        const opens = before === '' && line !== '';
        const closes = after === '' && line !== '';
        if (line !== line.trimEnd()) {
            out.push(`${i + 1}: spaces at the end`);
        }
        if (opens && /^[a-z,.;:)]/.test(line) && !/^[a-z]+:\/\//.test(line)) {
            out.push(`${i + 1}: starts in the middle: ${line.slice(0, 40)}`);
        }
        if (closes && /[,;(]$/.test(line)) {
            out.push(`${i + 1}: stops in the middle: ${line.slice(-40)}`);
        }
        if (closes && line.endsWith(':')) {
            const next = lines.slice(i + 2).find(l => l !== '') ?? '#';
            if (HEADING.test(next) || BLOCK.test(next)) {
                out.push(`${i + 1}: announces something that is not there`);
            }
        }
    });
    return out;
}

function headingProblems(lines) {
    const out = [];
    const seen = new Set();
    const headings = lines
        .map((line, i) => [line.match(HEADING), i])
        .filter(([match]) => match);
    headings.forEach(([[, marks, title], i], n) => {
        const next = headings[n + 1];
        const body = lines.slice(i + 1, next?.[1]).join('').trim();
        if (i > 0 && lines[i - 1] !== '') {
            out.push(`${i + 1}: no blank line before "${title}"`);
        }
        if (!body && (!next || next[0][1].length <= marks.length)) {
            out.push(`${i + 1}: "${title}" has nothing under it`);
        }
        if (seen.has(title)) {
            out.push(`${i + 1}: "${title}" twice`);
        }
        seen.add(title);
    });
    return out;
}

function parse(text, rendered) {
    const out = [];
    const prose = [];
    let fence = null;
    let table = [];
    let open = null;
    const closeTable = at => {
        if (table.length) {
            out.push(...tableProblems(table, at - table.length + 1));
            table = [];
        }
    };
    const lines = text.split('\n');
    lines.forEach((raw, i) => {
        const at = i + 1;
        if (FENCE.test(raw)) {
            closeTable(at);
            if (fence === null && rendered && lines[i - 1] !== '') {
                out.push(`${at}: no blank line before the code`);
            }
            fence = fence === null ? at : null;
            prose.push('```');
            return;
        }
        if (BLOCK.test(raw)) {
            closeTable(at);
            const isEnd = raw.includes('<!-- end');
            if (fence !== null) {
                out.push(`${at}: a block condition inside code`);
            }
            if (isEnd === (open === null)) {
                out.push(`${at}: ${isEnd ? 'end with no if' : 'if in an if'}`);
            }
            open = isEnd ? null : at;
            prose.push(raw);
            return;
        }
        const line = raw.replace(INLINE, '');
        if (fence !== null) {
            prose.push('    code');
            return;
        }
        if (ROW.test(line)) {
            if (!table.length && rendered && lines[i - 1] !== '') {
                out.push(`${at}: no blank line before the table`);
            }
            table.push(line);
            prose.push('| row');
            return;
        }
        closeTable(at);
        prose.push(line);
    });
    closeTable(lines.length);
    if (fence !== null) {
        out.push(`${fence}: code that never closes`);
    }
    if (open !== null) {
        out.push(`${open}: if with no end`);
    }
    return { out, prose };
}

function sourceProblems(text) {
    return parse(text, false).out;
}

function renderedProblems(text) {
    const { out, prose } = parse(text, true);
    if (/<!--|-->|\{\{|\}\}/.test(text)) {
        out.push('a condition or a placeholder was left');
    }
    if (/\n{3,}/.test(text) || !text.endsWith('\n') || /^\n/.test(text)) {
        out.push('blank lines: two in a row, at the start or none at the end');
    }
    return [
        ...out,
        ...headingProblems(prose),
        ...listProblems(prose),
        ...proseProblems(prose)
    ];
}

function kinds() {
    const out = [];
    const apps = [
        { server: false, adminUi: false },
        { server: true, adminUi: false },
        { server: true, adminUi: true }
    ];
    const logins = [
        {},
        { authApple: false, authGoogle: false, iap: false },
        { authApple: false },
        { authGoogle: false },
        { iap: false }
    ];
    const mobiles = [
        { mobile: false },
        ...[true, false].map(storeKit => ({
            mobile: true, mobileStarter: 'local', storeKit
        })),
        ...[true, false].flatMap(storeKit => logins.map(login => ({
            mobile: true, mobileStarter: 'full', storeKit, ...login
        })))
    ];
    for (const app of apps) {
        for (const site of [false, true]) {
            for (const mcp of [false, true]) {
                for (const { mobile, ...answers } of mobiles) {
                    const components = { ...app, site, mobile, mcp };
                    if (Object.values(components).some(Boolean)) {
                        out.push({ components, ...answers });
                    }
                }
            }
        }
    }
    for (const worker of [false, true]) {
        for (const mcp of [false, true]) {
            out.push({ ...PRESETS['local-web'].details, worker, mcp });
        }
    }
    return out;
}

function label(answers) {
    const { components, ...rest } = answers;
    return [
        ...Object.keys(components).filter(key => components[key]),
        ...Object.entries(rest).map(([key, value]) => `${key}=${value}`)
    ].join(' ');
}

describe('markdown', () => {
    it('finds what breaks a page', () => {
        const broken = {
            'a table row with no header': '| a | b |\n',
            'a header and no row': '| a | b |\n|---|---|\n',
            'not the header\'s columns': '| a | b |\n|---|---|\n| c |\n',
            'has nothing under it': '# a\n\n## b\n\n## c\n\ntext\n',
            'step 3, after 1': '1. one\n3. three\n',
            'nothing in it': '- one\n- \n',
            'starts in the middle': 'One.\n\nand two.\n',
            'stops in the middle': 'One,\n\nTwo.\n',
            'is not there': 'These:\n\n## Next\n\ntext\n',
            'was left': 'text <!-- if server -->\n',
            'never closes': '```\ncode\n',
            'no blank line before the table': 'text\n| a |\n|---|\n| b |\n'
        };
        for (const [problem, text] of Object.entries(broken)) {
            assert.ok(
                renderedProblems(`# title\n\n${text}`)
                    .some(found => found.includes(problem)),
                problem
            );
        }
        assert.deepEqual(renderedProblems(
            '# title\n\nText:\n\n| a | b |\n|---|---|\n| `c|d` | e |\n\n'
            + '1. one\n   more\n2. two\n\n```\n| x\n```\n'
        ), []);
        assertHas(
            sourceProblems('| a |\n|---|\n<!-- if x -->\n| b |\n<!-- end -->\n')
                .join(), 'no header above it'
        );
        assertHas(
            sourceProblems('```\n<!-- if x -->\na\n<!-- end -->\n```\n')
                .join(), 'inside code'
        );
        assert.deepEqual(sourceProblems(
            '| a |\n|---|\n| b <!-- if x --> |\n\n<!-- if x -->\n\n'
            + '```\na\n```\n\n<!-- end -->\n'
        ), []);
    });

    it('the files GitHub shows, conditions and all', () => {
        for (const rel of SOURCES) {
            const text = fs.readFileSync(path.join(CLI, rel), 'utf8');
            assert.deepEqual(sourceProblems(text), [], rel);
        }
    });

    it('the README of the CLI is whole too', () => {
        assert.deepEqual(renderedProblems(
            fs.readFileSync(path.join(CLI, 'README.md'), 'utf8')
        ), []);
    });

    it('every kind of project gets pages that are whole', async () => {
        const all = kinds();
        assert.ok(all.length > 150, `${all.length} kinds`);
        const found = {};
        for (const answers of all) {
            const files = await renderTemplate(resolveDetails({
                ...answers, name: 'Meu App', outputDir: '/nowhere'
            }));
            const docs = [...files.keys()].filter(rel =>
                DOCS.includes(rel) || rel.endsWith('/SKILL.md'));
            for (const rel of docs) {
                const text = withoutFrontmatter(
                    files.get(rel).toString('utf8')
                );
                for (const problem of renderedProblems(text)) {
                    found[`${rel}: ${problem}`] ??= label(answers);
                }
            }
        }
        assert.deepEqual(found, {});
    });
});

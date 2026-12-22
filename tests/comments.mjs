const READ_BY_A_TOOL = new RegExp('eslint-|@ts-(expect-error'
    + '|ignore|nocheck)|^/\\s*<|@type\\s*\\{|^\\s*global\\s');

const REGEX_MAY_FOLLOW = new Set([...'(,=:[!&|?{;+-*%~^>']);
const REGEX_MAY_FOLLOW_WORD = new Set([
    'return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'void',
    'delete', 'throw', 'new', 'yield', 'await'
]);

function closingOnLine(text, from, quote) {
    for (let i = from; i < text.length && text[i] !== '\n'; i++) {
        if (text[i] === '\\') {
            i++;
        } else if (text[i] === quote) {
            return i;
        }
    }
    return -1;
}

function regexEnd(text, from) {
    let inClass = false;
    for (let i = from; i < text.length && text[i] !== '\n'; i++) {
        if (text[i] === '\\') {
            i++;
        } else if (text[i] === '[') {
            inClass = true;
        } else if (text[i] === ']') {
            inClass = false;
        } else if (text[i] === '/' && !inClass) {
            return i;
        }
    }
    return -1;
}

function scanScript(text) {
    const found = [];
    const state = { unclosed: false };
    const add = (type, start, end) => found.push({
        type,
        value: type === 'Line'
            ? text.slice(start + 2, end)
            : text.slice(start + 2, end - 2),
        line: text.slice(0, start).split('\n').length
    });

    function template(from) {
        let i = from;
        while (i < text.length) {
            if (text[i] === '\\') {
                i += 2;
            } else if (text[i] === '`') {
                return i + 1;
            } else if (text[i] === '$' && text[i + 1] === '{') {
                i = code(i + 2, true);
            } else {
                i++;
            }
        }
        state.unclosed = true;
        return i;
    }

    function code(from, untilBrace) {
        let i = from;
        let depth = 0;
        let last = '';
        let word = '';
        while (i < text.length) {
            const c = text[i];
            const next = text[i + 1];
            if (c === '/' && next === '/') {
                const end = text.indexOf('\n', i);
                add('Line', i, end === -1 ? text.length : end);
                i = end === -1 ? text.length : end;
            } else if (c === '/' && next === '*') {
                const end = text.indexOf('*/', i + 2);
                state.unclosed ||= end === -1;
                add('Block', i, end === -1 ? text.length : end + 2);
                i = end === -1 ? text.length : end + 2;
            } else if (c === '"' || c === '\'') {
                const end = closingOnLine(text, i + 1, c);
                i = end === -1 ? i + 1 : end + 1;
                last = 'x';
                word = '';
            } else if (c === '`') {
                i = template(i + 1);
                last = 'x';
                word = '';
            } else if (c === '/' && next !== '>' && (last === ''
                || REGEX_MAY_FOLLOW.has(last)
                || REGEX_MAY_FOLLOW_WORD.has(word))) {
                const end = regexEnd(text, i + 1);
                i = end === -1 ? i + 1 : end + 1;
                last = 'x';
                word = '';
            } else {
                if (untilBrace && c === '}' && depth === 0) {
                    return i + 1;
                }
                depth += c === '{' ? 1 : c === '}' ? -1 : 0;
                if (/[\w$]/.test(c)) {
                    word = /[\w$]/.test(last) ? word + c : c;
                    last = c;
                } else if (!/\s/.test(c)) {
                    word = '';
                    last = c;
                }
                i++;
            }
        }
        state.unclosed ||= !!untilBrace;
        return i;
    }

    code(text.startsWith('#!') ? text.indexOf('\n') : 0, false);
    return { found, unclosed: state.unclosed };
}

function scanLines(text, marker, shell) {
    const found = [];
    let heredoc = null;
    text.split('\n').forEach((line, at) => {
        if (heredoc) {
            heredoc = line.trim() === heredoc ? null : heredoc;
            return;
        }
        const opens = shell && !line.includes('<<<')
            && line.match(/<<-?\s*['"]?([A-Za-z_]+)['"]?/);
        heredoc = opens ? opens[1] : null;
        const start = line.trim();
        if (start.startsWith(marker) && !start.startsWith('#:')
            && !(at === 0 && start.startsWith('#!'))) {
            found.push({ type: 'Line', value: start, line: at + 1 });
        }
    });
    return found;
}

function scanMarkup(text) {
    return [...text.matchAll(/<!--(?!\s*\[|\s*<!\[)[^]*?-->|<%#[^]*?%>/g)]
        .map(m => ({
            type: 'Block',
            value: m[0],
            line: text.slice(0, m.index).split('\n').length
        }));
}

const SCRIPT = /\.(ts|tsx|js|jsx|mjs|cjs|kt|swift|m|css)$/;
const HASH = /\.(sh|conf|service|yaml|yml|sample)$|(^|\/)\.gitignore$/;

export function scriptComments(rel, text) {
    const { found, unclosed } = scanScript(text);
    if (unclosed) {
        throw new Error(`${rel}: could not be read to the end`);
    }
    return text.startsWith('#!')
        ? [{ type: 'Shebang', value: '', line: 1 }, ...found]
        : found;
}

export function commentsIn(rel, text) {
    if (SCRIPT.test(rel)) {
        return scriptComments(rel, text).filter(c =>
            c.type !== 'Shebang' && !READ_BY_A_TOOL.test(c.value));
    }
    if (HASH.test(rel)) {
        return scanLines(text, '#', rel.endsWith('.sh'));
    }
    if (rel.endsWith('.sql')) {
        return scanLines(text, '--', false);
    }
    if (/\.(ejs|html)$/.test(rel)) {
        return scanMarkup(text);
    }
    return [];
}

export function hasCode(rel) {
    return SCRIPT.test(rel) || HASH.test(rel)
        || /\.(sql|ejs|html)$/.test(rel);
}

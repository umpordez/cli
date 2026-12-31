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

class ScriptScanner {
    found = [];
    isUnclosed = false;
    at = 0;
    last = '';
    word = '';

    constructor(text) {
        this.text = text;
    }

    scan() {
        this.at = this.text.startsWith('#!') ? this.text.indexOf('\n') : 0;
        this.readCode(false);
        return this;
    }

    readCode(isInTemplate) {
        this.forgetLast();
        let depth = 0;
        while (this.at < this.text.length) {
            const c = this.text[this.at];
            if (isInTemplate && c === '}' && depth === 0) {
                this.at++;
                return;
            }
            if (this.readToken(c)) {
                continue;
            }
            depth += c === '{' ? 1 : c === '}' ? -1 : 0;
            this.remember(c);
            this.at++;
        }
        this.isUnclosed ||= isInTemplate;
    }

    readToken(c) {
        const next = this.text[this.at + 1];
        if (c === '/' && next === '/') {
            this.readComment('Line', '\n', 0);
            return true;
        }
        if (c === '/' && next === '*') {
            this.readComment('Block', '*/', 2);
            return true;
        }
        if (c === '"' || c === '\'') {
            this.skipTo(closingOnLine(this.text, this.at + 1, c));
            return true;
        }
        if (c === '`') {
            this.readTemplate();
            return true;
        }
        if (c === '/' && next !== '>' && this.canStartRegex()) {
            this.skipTo(regexEnd(this.text, this.at + 1));
            return true;
        }
        return false;
    }

    readComment(type, closing, closingLength) {
        const start = this.at;
        const close = this.text.indexOf(closing, start + 2);
        this.isUnclosed ||= type === 'Block' && close === -1;
        this.at = close === -1 ? this.text.length : close + closingLength;
        this.found.push({
            type,
            value: this.text.slice(start + 2, this.at - closingLength),
            line: this.text.slice(0, start).split('\n').length
        });
    }

    readTemplate() {
        this.at++;
        while (this.at < this.text.length) {
            const c = this.text[this.at];
            if (c === '`') {
                this.at++;
                this.rememberValue();
                return;
            }
            if (c === '$' && this.text[this.at + 1] === '{') {
                this.at += 2;
                this.readCode(true);
                continue;
            }
            this.at += c === '\\' ? 2 : 1;
        }
        this.isUnclosed = true;
    }

    canStartRegex() {
        return this.last === ''
            || REGEX_MAY_FOLLOW.has(this.last)
            || REGEX_MAY_FOLLOW_WORD.has(this.word);
    }

    skipTo(end) {
        this.at = end === -1 ? this.at + 1 : end + 1;
        this.rememberValue();
    }

    remember(c) {
        if (/\s/.test(c)) {
            return;
        }
        const isWord = /[\w$]/.test(c);
        const continues = /[\w$]/.test(this.last);
        this.word = isWord ? (continues ? this.word : '') + c : '';
        this.last = c;
    }

    rememberValue() {
        this.last = 'x';
        this.word = '';
    }

    forgetLast() {
        this.last = '';
        this.word = '';
    }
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
    const { found, isUnclosed } = new ScriptScanner(text).scan();
    if (isUnclosed) {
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

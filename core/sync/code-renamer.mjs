const IN_CODE = new RegExp([
    '\\/\\/.*', '\\/\\*[^]*?\\*\\/',
    "'(?:\\\\.|[^'\\\\\\n])*'", '"(?:\\\\.|[^"\\\\\\n])*"',
    '[`{}]', '[A-Za-z_$][\\w$]*', '\\d[\\w.]*'
].join('|'), 'g');
const IN_TEMPLATE = /\\[^]|`|\$\{/g;
const BEFORE_PROPERTY = /(?<!\.\.)\.$/;
const BEFORE_KEY = /[{,;]\s*$/;
const AFTER_KEY = /^\s*\??:/;
const LOOKBACK_CHARS = 200;

export class CodeRenamer {
    constructor({ names = {}, members = {} }) {
        this.names = new Map(Object.entries(names));
        this.members = new Map(Object.entries(members));
    }

    rename(text) {
        this.text = text;
        this.isTemplate = [false];
        let output = '';
        let at = 0;
        for (;;) {
            const syntax = this.isTemplate.at(-1) ? IN_TEMPLATE : IN_CODE;
            syntax.lastIndex = at;
            const match = syntax.exec(text);
            if (!match) {
                return output + text.slice(at);
            }
            const [token] = match;
            this.follow(token);
            output += text.slice(at, match.index)
                + this.renamed(token, match.index);
            at = match.index + token.length;
        }
    }

    follow(token) {
        if (token === '`' && this.isTemplate.at(-1)) {
            this.isTemplate.pop();
        } else if (token === '`') {
            this.isTemplate.push(true);
        } else if (token === '{' || token === '${') {
            this.isTemplate.push(false);
        } else if (token === '}' && this.isTemplate.length > 1) {
            this.isTemplate.pop();
        }
    }

    renamed(token, index) {
        const member = this.members.get(token);
        if (member) {
            return member;
        }
        const name = this.names.get(token);
        return name && !this.isProperty(token, index) ? name : token;
    }

    isProperty(token, index) {
        const before = this.text.slice(
            Math.max(0, index - LOOKBACK_CHARS), index
        );
        const after = this.text.slice(index + token.length);
        return BEFORE_PROPERTY.test(before)
            || (BEFORE_KEY.test(before) && AFTER_KEY.test(after));
    }
}

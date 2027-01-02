import fs from 'node:fs';
import path from 'node:path';
import { sha256 } from '../project-files.mjs';
import { CodeRenamer } from './code-renamer.mjs';
import { codeIn, withoutExtension } from './imports.mjs';

const IMPORT = /\b(?:import|export)\s+([^'"]*?)\s*from\s*(['"])([^'"]+)\2/g;
const SPECIFIER =
    /(?<=\b(?:from|import|import\(|require\()\s*(['"]))[^'"\n]+(?=\1)/g;

const MCP = 'server/apps/mcp';
const TUNNEL = `${MCP}/runtime/tunnel`;
const MOBILE = 'mobile/{{PROJECT_SLUG}}/src';

const RENAMED = {
    [`${MCP}/registry.ts`]: { names: { makeParts: 'defineMcp' } },
    [`${MCP}/tools/toolkit.ts`]: { names: { Who: 'FindCaller' } },
    [`${MCP}/runtime/server.ts`]: { names: { Parts: 'McpDefinition' } },
    [`${TUNNEL}/command.ts`]: {
        names: {
            TunnelServes: 'TunnelContent',
            TunnelAsked: 'TunnelOptions',
            wayFrom: 'checkTunnel'
        },
        members: { parts: 'definition' }
    },
    [`${TUNNEL}/saved-tunnel.ts`]: {
        names: {
            Way: 'SavedTunnel',
            OpenAiWay: 'SavedOpenAiTunnel',
            readWay: 'readSavedTunnel',
            saveWay: 'saveTunnel',
            forgetWay: 'forgetSavedTunnel'
        }
    },
    [`${TUNNEL}/ssh.ts`]: { names: { arrives: 'findProblemAt' } },
    [`${TUNNEL}/page.ts`]: { names: { askPage: 'renderLoginPage' } },
    [`${TUNNEL}/grants.ts`]: {
        names: { APPS: 'KNOWN_APP_ORIGINS' },
        members: { allowed: 'findGrant' }
    },
    'server/apps/shared/http.ts': {
        names: { LARGE_BODY_LIMIT: 'MAX_LARGE_BODY_SIZE' }
    },
    'server/core/passwords.ts': {
        names: {
            PASSWORD_MIN: 'MIN_PASSWORD_CHARS',
            PASSWORD_MAX: 'MAX_PASSWORD_CHARS'
        }
    },
    'server/core/models/user.ts': { names: { SUMMARY: 'SUMMARY_COLUMNS' } },
    'server/apps/piece.ts': {
        names: { Extra: 'Piece', Opened: 'Connected', Asked: 'PieceOptions' },
        members: { looks: 'skipsSetup' }
    },
    'server/apps/pieces.ts': { names: { EXTRAS: 'PIECES' } },
    'server/apps/worker/client.ts': { members: { look: 'readHealth' } },
    'server/apps/worker/lock.ts': { names: { takePlace: 'lockWorker' } },
    'server/apps/worker/task.ts': { names: { EVERY: 'RUN_INTERVAL' } },
    'server/console/checks.ts': { names: { NODE: 'MIN_NODE' } },
    'web/src/pages/pieces.ts': { names: { EXTRA_PAGES: 'PIECE_PAGES' } },
    'web/src/i18n/pieces.ts': { names: { extras: 'pieceTexts' } },
    [`${MOBILE}/utils/date.ts`]: { names: { clock: 'formatClock' } },
    [`${MOBILE}/theme/contrast.ts`]: {
        names: {
            TEXT: 'MIN_TEXT_CONTRAST',
            LARGE: 'MIN_LARGE_CONTRAST',
            STEP: 'MIN_STEP_CONTRAST'
        }
    }
};

const hasWord = (text, word) =>
    new RegExp(`(?<![\\w$])${word}(?![\\w$])`).test(text);

function rootOf(rel, alias) {
    switch (alias) {
        case '@':
            return /^(?:.*\/)?src(?=\/)/.exec(rel)?.[0] ?? null;
        case '@shared':
        case '#shared':
            return 'shared';
        case '#apps-shared':
            return 'server/apps/shared';
        default:
            return alias.startsWith('#') ? `server/${alias.slice(1)}` : null;
    }
}

function sourceOf(rel, specifier) {
    if (specifier.startsWith('.')) {
        return withoutExtension(
            path.posix.join(path.posix.dirname(rel), specifier)
        );
    }
    const [alias, ...rest] = specifier.split('/');
    const root = rootOf(rel, alias);
    return root && rest.length
        ? withoutExtension(path.posix.join(root, ...rest))
        : null;
}

export class RenamedNames {
    renamed = [];
    clashing = [];

    constructor({ projectDir, template, details, moves }) {
        this.projectDir = projectDir;
        this.template = template;
        this.moves = new Map(Object.entries(moves)
            .filter(([from, to]) => !this.has(from) && this.has(to))
            .map(paths => paths.map(withoutExtension)));
        this.modules = Object.entries(RENAMED).map(([rel, changes]) => ({
            source: withoutExtension(
                rel.replace('{{PROJECT_SLUG}}', details.slug)
            ),
            names: {},
            members: {},
            ...changes
        })).filter(({ source }) => template.has(`${source}.ts`));
    }

    has(rel) {
        return fs.existsSync(path.join(this.projectDir, rel));
    }

    async run() {
        for (const rel of codeIn(this.projectDir)) {
            const abs = path.join(this.projectDir, rel);
            const before = await fs.promises.readFile(abs, 'utf8');
            if (!this.isOwn(rel, before)) {
                continue;
            }
            const after = this.withNewNames(
                rel, this.withNewPaths(rel, before)
            );
            if (after !== before) {
                await fs.promises.writeFile(abs, after);
                this.renamed.push(rel);
            }
        }
    }

    isOwn(rel, text) {
        const theirs = this.template.get(rel);
        return !theirs || sha256(theirs) !== sha256(Buffer.from(text));
    }

    withNewPaths(rel, text) {
        return text.replace(SPECIFIER, specifier => {
            const source = sourceOf(rel, specifier);
            const movedTo = this.moves.get(source);
            return movedTo
                ? this.specifierFor(rel, specifier, movedTo)
                : specifier;
        });
    }

    specifierFor(rel, specifier, source) {
        const extension = /\.[cm]?[jt]sx?$/.exec(specifier)?.[0] ?? '';
        if (specifier.startsWith('.')) {
            const now = path.posix.relative(path.posix.dirname(rel), source);
            return `${now.startsWith('.') ? now : `./${now}`}${extension}`;
        }
        const [alias] = specifier.split('/');
        const root = `${rootOf(rel, alias)}/`;
        return source.startsWith(root)
            ? `${alias}/${source.slice(root.length)}${extension}`
            : specifier;
    }

    withNewNames(rel, text) {
        const imports = [...text.matchAll(IMPORT)]
            .map(([, clause, , specifier]) =>
                ({ clause, source: sourceOf(rel, specifier) }));
        return this.modules.reduce((code, { source, names, members }) => {
            const isModule = source === withoutExtension(rel);
            const clauses = imports.filter(one => one.source === source)
                .map(({ clause }) => clause).join();
            if (!isModule && !clauses) {
                return code;
            }
            const used = Object.entries(names).filter(([name]) =>
                hasWord(isModule ? code : clauses, name));
            return new CodeRenamer({
                names: this.withoutClashes(rel, code, used), members
            }).rename(code);
        }, text);
    }

    withoutClashes(rel, code, names) {
        const free = names.filter(([, name]) => !hasWord(code, name));
        if (free.length < names.length) {
            this.clashing.push(rel);
        }
        return Object.fromEntries(free);
    }
}

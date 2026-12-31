import fs from 'node:fs';
import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';

const FROM_OUTSIDE = '^((\\.\\./)+|(/|file:)(.*/)?)';

const side = (name, message, ...more) => ({
    'no-restricted-imports': ['error', {
        patterns: [{ regex: `${FROM_OUTSIDE}(${name})/`, message }, ...more]
    }]
});

const CLIMBS = {
    regex: '^(\\.\\./){2,}',
    message: "Import with the alias: '@/…' is web/src, '@shared/…' "
        + 'is shared/.'
};

const SERVER_CLIMBS = {
    regex: '^(\\.\\./){2,}|^#apps/shared/',
    message: "Import with an alias: '#core/…', '#apps/…', "
        + "'#apps-shared/…' for apps/shared/, '#console/…', '#shared/…'."
};
const HTTP = {
    regex: '^#(?!core/|shared/)|(^|/)apps/',
    message: 'core/ does not know HTTP: apps/ imports core/, never the '
        + 'reverse.'
};
const APPS = fs.readdirSync(
    `${import.meta.dirname}/server/apps`, { withFileTypes: true }
).filter(entry => entry.isDirectory() && entry.name !== 'shared')
    .map(({ name }) => name);

function otherApps(own) {
    const others = APPS.filter(name => name !== own);
    return {
        regex: `(^#|^|/)apps/(${others.join('|')})/`
            + `|^\\.\\./(${others.join('|')})/`,
        message: 'Another app: what two of them need lives in apps/shared/ '
            + 'or in core/.'
    };
}

//: if mcp
const MCP_RUNTIME = {
    regex: '^#(?!core/(logger|base-(request-)?logger)\\.js$'
        + '|console/(ask|style)\\.js$)'
        + '|^\\.\\./(?!(server|http|tool|token|errors|call-name)\\.js$)',
    message: 'apps/mcp/runtime/ is the same in every project: it imports '
        + 'its own files, the log of core/, ask and style of '
        + 'console/ and packages.'
};
//: end
const server = (...more) => side(
    'web', 'The UI: what both sides need goes in shared/.',
    SERVER_CLIMBS, ...more
);

const local = {
    rules: {
        'no-comments': {
            meta: {
                type: 'suggestion',
                schema: [],
                messages: {
                    found: 'No comments. Say it in the code or in '
                        + 'the commit.'
                }
            },
            create(context) {
                const kept = new RegExp('eslint-|@ts-(expect-error'
                    + '|ignore|nocheck)|^/\\s*<|@type\\s*\\{'
                    + '|^\\s*global\\s');
                return {
                    Program() {
                        const all = context.sourceCode
                            .getAllComments();
                        for (const c of all) {
                            if (c.type === 'Shebang'
                                || kept.test(c.value)) {
                                continue;
                            }
                            context.report({
                                loc: c.loc, messageId: 'found'
                            });
                        }
                    }
                };
            }
        },
        'no-dashes': {
            meta: {
                type: 'suggestion',
                schema: [],
                messages: {
                    found: 'No em dash or en dash. Write a comma, '
                        + 'a colon or a new sentence.'
                }
            },
            create(context) {
                return {
                    Program() {
                        const source = context.sourceCode;
                        const dashes = /[\u2013\u2014]/g;
                        for (const m of source.text.matchAll(dashes)) {
                            context.report({
                                loc: source.getLocFromIndex(m.index),
                                messageId: 'found'
                            });
                        }
                    }
                };
            }
        }
    }
};

const syntax = (selector, message) => ({ selector, message });
const SHAPES = [
    syntax(
        'ForStatement[test=null]',
        'No endless loop: give it a condition, or a function that calls '
            + 'itself and returns early.'
    ),
    syntax(
        'VariableDeclarator[id.typeAnnotation=undefined]'
            + ' > ArrowFunctionExpression[body.type="BlockStatement"]',
        'A function with a body is a declaration: function name() {}.'
    ),
    syntax(
        ':matches(Program, ExportNamedDeclaration) > VariableDeclaration'
            + ' > VariableDeclarator > Literal[regex.flags=/[gy]/]',
        'A regex with g remembers where it stopped: keep it inside the '
            + 'function that uses it.'
    )
];
const NESTED = syntax(
    ':function :matches(FunctionDeclaration,'
        + ' VariableDeclarator > ArrowFunctionExpression,'
        + ' VariableDeclarator > FunctionExpression)',
    'No function inside another: a method of a class when they share '
        + 'variables, or a function of the file.'
);

export default [
    { ignores: ['dist'] },
    ...tseslint.configs.recommended,
    {
        files: ['**/*.{ts,tsx}'],
        rules: {
            '@typescript-eslint/consistent-type-imports': 'error',
            '@typescript-eslint/no-non-null-assertion': 'error',
            'eqeqeq': ['error', 'always'],
            'no-else-return': ['error', { allowElseIf: false }],
            'no-lonely-if': 'error',
            'no-nested-ternary': 'error',
            'no-unneeded-ternary': 'error',
            'no-useless-return': 'error',
            'max-depth': ['error', 3],
            'no-constant-condition': ['error', { checkLoops: 'all' }],
            'no-restricted-syntax': ['error', ...SHAPES],
            '@typescript-eslint/naming-convention': ['error', {
                selector: 'typeLike', format: ['PascalCase']
            }],
            'no-empty': 'error'
        }
    },
    {
        files: [
            'cli.ts', '{server,shared}/**/*.ts', 'web/src/**/*.{ts,tsx}'
        ],
        languageOptions: {
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname
            }
        },
        rules: {
            '@typescript-eslint/no-floating-promises': ['error', {
                allowForKnownSafeCalls: [{
                    from: 'package',
                    package: 'node:test',
                    name: ['test', 'it', 'describe']
                }]
            }],
            '@typescript-eslint/no-misused-promises': 'error',
            '@typescript-eslint/switch-exhaustiveness-check': ['error', {
                considerDefaultExhaustiveForUnions: true
            }]
        }
    },
    {
        files: ['cli.ts', 'server/**/*.ts'],
        rules: {
            'no-restricted-syntax': ['error', ...SHAPES, NESTED]
        }
    },
    {
        plugins: { local },
        rules: {
            'local/no-comments': 'error',
            'local/no-dashes': 'error'
        }
    },
    {
        files: ['**/*.{ts,tsx}'],
        plugins: { '@stylistic': stylistic },
        rules: {
            '@stylistic/indent': ['error', 4],
            '@stylistic/semi': ['error', 'always'],
            '@stylistic/quotes': ['error', 'single', { avoidEscape: true }],
            '@stylistic/comma-dangle': ['error', 'never'],
            '@stylistic/comma-spacing': 'error',
            '@stylistic/no-mixed-operators': ['error', {
                groups: [['&&', '||']]
            }],
            '@stylistic/max-len': ['error', {
                code: 80, ignoreStrings: true, ignoreTemplateLiterals: true
            }],
            '@typescript-eslint/no-unused-vars': ['error', {
                argsIgnorePattern: '^_',
                varsIgnorePattern: '^_'
            }],
            curly: ['error', 'all']
        }
    },
    {
        files: ['web/**/*.{ts,tsx}'],
        rules: {
            '@stylistic/max-len': ['error', {
                code: 100,
                ignorePattern: "className=|class=|`|'[^']{40,}'"
            }]
        }
    },
    {
        files: ['server/**/*.ts'],
        rules: server()
    },
    {
        files: ['server/core/**/*.ts'],
        rules: server(HTTP)
    },
    {
        files: ['server/apps/shared/**/*.ts'],
        rules: server(otherApps('shared'))
    },
    ...APPS.map(app => ({
        files: [`server/apps/${app}/**/*.ts`],
        rules: server(otherApps(app))
    })),
    //: if mcp
    {
        files: ['server/apps/mcp/runtime/**/*.ts'],
        rules: server(MCP_RUNTIME)
    },
    //: end
    {
        files: ['cli.ts'],
        rules: side('web', 'The UI: what both sides need goes in shared/.', {
            regex: '^\\./web/',
            message: 'The UI: what both sides need goes in shared/.'
        })
    },
    {
        files: ['web/**/*.{ts,tsx}'],
        rules: side(
            'server',
            'The server: what both sides need goes in shared/.',
            CLIMBS
        )
    },
    {
        files: ['shared/**/*.ts'],
        rules: side('server|web', 'shared/ imports neither side.', {
            regex: '^[^.]',
            message: 'shared/ imports no package: the UI would carry it too.'
        })
    },
    {
        files: ['web/src/components/ui/**/*.{ts,tsx}'],
        rules: {
            '@stylistic/indent': 'off',
            '@stylistic/max-len': 'off',
            '@stylistic/quotes': 'off',
            '@stylistic/comma-dangle': 'off',
            'no-restricted-syntax': 'off'
        }
    }
];

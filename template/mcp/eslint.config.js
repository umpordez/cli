import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';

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
                        const all = context.sourceCode.getAllComments();
                        for (const c of all) {
                            if (c.type === 'Shebang' || kept.test(c.value)) {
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

const OTHER_PACKAGES = {
    regex: '^(\\.\\./)+(server|ui|mobile)/',
    message: 'Another package of the project: nothing is imported '
        + 'across packages.'
};

const CLIMBS = {
    regex: '^(\\.\\./){2,}',
    message: 'Two folders up: a tool gets what it needs from '
        + "'../kit.js', and a test in tests/ from '../src/…'."
};

const WIRING = {
    regex: '(^|/)(registry|main|config)\\.js$',
    message: 'The registry, the configuration and main import the '
        + 'tools and the services, never the reverse.'
};

const OUTSIDE_RUNTIME = {
    regex: '^\\./(?!(server|http|tool|request-log)\\.js$)',
    message: 'server.ts, http.ts, tool.ts and request-log.ts are the '
        + 'same in every project: they import each other and packages, '
        + 'never this server.'
};

const OUTSIDE_TUNNEL = {
    regex: '^\\.\\./(?!(server|http|tool|request-log)\\.js$)',
    message: 'src/tunnel/ is the same in every project too: it imports '
        + 'its own files, those four and packages.'
};

const OUTSIDE_TOOL = {
    regex: '^\\.\\./(?!(kit|testing)\\.js$)',
    message: 'A tool imports its own files and ../kit.js, never '
        + 'another tool: what two tools need is a service.'
};

const bans = (...patterns) => ({
    'no-restricted-imports': ['error', {
        patterns: [OTHER_PACKAGES, CLIMBS, ...patterns]
    }]
});

export default [
    { ignores: ['dist'] },
    ...tseslint.configs.recommended,
    {
        files: ['**/*.ts'],
        languageOptions: {
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname
            }
        },
        rules: {
            '@typescript-eslint/consistent-type-imports': 'error',
            '@typescript-eslint/no-non-null-assertion': 'error',
            'eqeqeq': ['error', 'always'],
            'no-empty': 'error',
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
        plugins: { local },
        rules: {
            'local/no-comments': 'error',
            'local/no-dashes': 'error'
        }
    },
    {
        files: ['**/*.ts'],
        plugins: { '@stylistic': stylistic },
        rules: {
            '@stylistic/indent': ['error', 4],
            '@stylistic/semi': ['error', 'always'],
            '@stylistic/quotes': ['error', 'single', {
                avoidEscape: true
            }],
            '@stylistic/max-len': ['error', {
                code: 80, ignoreStrings: true, ignoreTemplateLiterals: true,
                ignoreRegExpLiterals: true
            }],
            '@typescript-eslint/no-unused-vars': ['error', {
                argsIgnorePattern: '^_',
                varsIgnorePattern: '^_'
            }],
            '@typescript-eslint/no-explicit-any': 'error',
            curly: ['error', 'all'],
            ...bans()
        }
    },
    {
        files: [
            'src/{services,resources,prompts}/**/*.ts',
            'src/{auth,errors,logger,root,terminal,untrusted}.ts'
        ],
        rules: bans(WIRING)
    },
    {
        files: ['src/{server,http,tool,request-log}.ts'],
        rules: bans(OUTSIDE_RUNTIME)
    },
    {
        files: ['src/tunnel/*.ts'],
        rules: bans(OUTSIDE_TUNNEL)
    },
    {
        files: ['src/tools/*.ts'],
        rules: bans(WIRING)
    },
    {
        files: ['src/tools/*/**/*.ts'],
        rules: bans(OUTSIDE_TOOL)
    }
];

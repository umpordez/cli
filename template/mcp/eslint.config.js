import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';

const noComments = {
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
    regex: '(^|/)(registry|app|main|http-server)\\.js$',
    message: 'The registry and the transports import the tools, the '
        + 'services and the protocol, never the reverse.'
};

const OUTSIDE_PROTOCOL = {
    regex: '^\\.\\./',
    message: 'protocol/ is MCP itself and knows nothing of this server: '
        + 'it imports its own files only.'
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
        files: ['**/*.{ts,js,cjs,mjs}'],
        plugins: { local: noComments },
        rules: { 'local/no-comments': 'error' }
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
            'src/{config,errors,logger,root,untrusted}.ts'
        ],
        rules: bans(WIRING)
    },
    {
        files: ['src/protocol/**/*.ts'],
        rules: bans(OUTSIDE_PROTOCOL)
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

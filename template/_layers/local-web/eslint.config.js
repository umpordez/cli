import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';

const side = (name, message, ...more) => ({
    'no-restricted-imports': ['error', {
        patterns: [{ regex: `^(\\.\\./)+(${name})/`, message }, ...more]
    }]
});

const CLIMBS = {
    regex: '^(\\.\\./){2,}',
    message: "Import with the alias: '@/…' is web/src, '@shared/…' "
        + 'is shared/.'
};

export default [
    { ignores: ['dist'] },
    ...tseslint.configs.recommended,
    {
        files: ['**/*.{ts,tsx}'],
        plugins: { '@stylistic': stylistic },
        rules: {
            '@stylistic/indent': ['error', 4],
            '@stylistic/semi': ['error', 'always'],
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
        rules: side('web', 'The UI: what both sides need goes in shared/.')
    },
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
        rules: side('server|web', 'shared/ imports neither side.')
    },
    {
        files: ['web/src/components/ui/**/*.{ts,tsx}'],
        rules: {
            '@stylistic/indent': 'off',
            '@stylistic/max-len': 'off'
        }
    }
];

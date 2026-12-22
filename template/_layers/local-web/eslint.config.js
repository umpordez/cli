import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';

// Import bans: the two sides never import each other, not even a
// type. What both need lives in shared/, which imports neither.
const side = (name, message, ...more) => ({
    'no-restricted-imports': ['error', {
        patterns: [{ regex: `^(\\.\\./)+(${name})/`, message }, ...more]
    }]
});

// web/ has aliases (`@/` is web/src, `@shared/` is shared/: tsconfig
// and vite.config.ts), so nothing there climbs two folders. server/
// has none, on purpose: tsc compiles it to dist/ and node runs it as
// it is, so it reaches shared/ with `../../shared/…`.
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
            // Underscore prefix = intentionally unused (e.g. the
            // mandatory 4th arg of an Express error handler).
            '@typescript-eslint/no-unused-vars': ['error', {
                argsIgnorePattern: '^_',
                varsIgnorePattern: '^_'
            }],
            curly: ['error', 'all']
        }
    },
    {
        // JSX nests deep, and Tailwind classes can't wrap.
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
        // cli.ts is at the root: from there the UI is `./web/`.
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
        // shadcn/ui components keep their original formatting.
        files: ['web/src/components/ui/**/*.{ts,tsx}'],
        rules: {
            '@stylistic/indent': 'off',
            '@stylistic/max-len': 'off'
        }
    }
];

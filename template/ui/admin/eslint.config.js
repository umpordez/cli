import tseslint from "typescript-eslint";
import stylistic from "@stylistic/eslint-plugin";

export default [
    ...tseslint.configs.recommended,
    {
        files: ["**/*.{ts,tsx}"],
        plugins: {
            "@stylistic": stylistic
        },
        rules: {
            "@stylistic/indent": ["error", 4],
            "@stylistic/semi": ["error", "always"],
            // ignorePattern: Tailwind utility strings don't wrap
            // without hurting grep-ability; logic lines stay at 80.
            // Deeply nested JSX + 4-space indent makes a hard 80
            // unrealistic here — new logic code should still aim
            // for 80 (the server and mobile packages enforce it);
            // 100 is the hard cap. Utility-class strings, template
            // literals and long string literals are exempt: they
            // can't wrap without hurting grep-ability.
            "@stylistic/max-len": ["error", {
                "code": 100,
                "ignorePattern": "className=|class=|`|'[^']{40,}'"
            }],
            // Underscore prefix = intentionally unused.
            "@typescript-eslint/no-unused-vars": ["error", {
                "argsIgnorePattern": "^_",
                "varsIgnorePattern": "^_"
            }],
            "curly": ["error", "all"]
        }
    },
    {
        // Vendored shadcn/ui primitives keep upstream formatting
        // (2-space indent, long className strings). Don't fork them
        // for style — see CLAUDE.md.
        files: ["src/components/ui/**/*.{ts,tsx}"],
        rules: {
            "@stylistic/indent": "off",
            "@stylistic/max-len": "off"
        }
    }
];

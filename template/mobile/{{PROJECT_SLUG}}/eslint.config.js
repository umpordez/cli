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
            // ignorePattern: SVG path data (brand icons) can't be
            // wrapped without corrupting the artwork.
            "@stylistic/max-len": ["error", {
                "code": 80,
                "ignorePattern": "\\sd=\""
            }],
            // Underscore prefix = intentionally unused (e.g. a screen
            // that takes navigation props but doesn't read them yet).
            "@typescript-eslint/no-unused-vars": ["error", {
                "argsIgnorePattern": "^_",
                "varsIgnorePattern": "^_"
            }],
            "curly": ["error", "all"]
        }
    }
];

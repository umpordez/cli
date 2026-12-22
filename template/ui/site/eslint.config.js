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
            "@stylistic/max-len": ["error", { "code": 80 }],
            // Underscore prefix = intentionally unused (e.g. the
            // mandatory 4th arg of an Express error handler).
            "@typescript-eslint/no-unused-vars": ["error", {
                "argsIgnorePattern": "^_",
                "varsIgnorePattern": "^_"
            }],
            "curly": ["error", "all"],
            // The packages of the project never import each other,
            // and no file here is deep enough to climb two folders
            // and still be in the site.
            "no-restricted-imports": ["error", {
                "patterns": [{
                    "regex": "^(\\.\\./)+(server|mobile|admin)/",
                    "message": "Another package of the project: "
                        + "nothing is imported across packages."
                }, {
                    "regex": "^(\\.\\./){2,}",
                    "message": "Two folders up: keep the site flat, "
                        + "or give it an alias first."
                }]
            }]
        }
    }
];

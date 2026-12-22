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
            "@typescript-eslint/no-unused-vars": ["error", {
                "argsIgnorePattern": "^_",
                "varsIgnorePattern": "^_"
            }],
            "curly": ["error", "all"],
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

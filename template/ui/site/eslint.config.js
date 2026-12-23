import tseslint from "typescript-eslint";
import stylistic from "@stylistic/eslint-plugin";

const local = {
    rules: {
        "no-comments": {
            meta: {
                type: "suggestion",
                schema: [],
                messages: {
                    found: "No comments. Say it in the code or in "
                        + "the commit."
                }
            },
            create(context) {
                const kept = new RegExp("eslint-|@ts-(expect-error"
                    + "|ignore|nocheck)|^/\\s*<|@type\\s*\\{"
                    + "|^\\s*global\\s");
                return {
                    Program() {
                        const all = context.sourceCode
                            .getAllComments();
                        for (const c of all) {
                            if (c.type === "Shebang"
                                || kept.test(c.value)) {
                                continue;
                            }
                            context.report({
                                loc: c.loc, messageId: "found"
                            });
                        }
                    }
                };
            }
        },
        "no-dashes": {
            meta: {
                type: "suggestion",
                schema: [],
                messages: {
                    found: "No em dash or en dash. Write a comma, "
                        + "a colon or a new sentence."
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
                                messageId: "found"
                            });
                        }
                    }
                };
            }
        }
    }
};

export default [
    ...tseslint.configs.recommended,
    {
        files: ["**/*.{ts,tsx}"],
        rules: {
            "@typescript-eslint/consistent-type-imports": "error",
            "@typescript-eslint/no-non-null-assertion": "error",
            "eqeqeq": ["error", "always"],
            "no-empty": "error"
        }
    },
    {
        files: ["**/*.{ts,tsx}"],
        languageOptions: {
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname
            }
        },
        rules: {
            "@typescript-eslint/no-floating-promises": ["error", {
                allowForKnownSafeCalls: [{
                    from: "package",
                    package: "node:test",
                    name: ["test", "it", "describe"]
                }]
            }],
            "@typescript-eslint/no-misused-promises": "error",
            "@typescript-eslint/switch-exhaustiveness-check": ["error", {
                considerDefaultExhaustiveForUnions: true
            }]
        }
    },
    {
        plugins: { local },
        rules: {
            "local/no-comments": "error",
            "local/no-dashes": "error"
        }
    },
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
                    "regex": "^((\\.\\./)+|(/|file:)(.*/)?)"
                        + "(server|mobile|admin)/",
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

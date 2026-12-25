import tseslint from "typescript-eslint";
import stylistic from "@stylistic/eslint-plugin";

const OTHER_PACKAGES = {
    regex: "^((\\.\\./)+|(/|file:)(.*/)?)(server|ui/admin|ui/site)/",
    message: "Another package of the project: nothing is imported "
        + "across packages."
};

const CLIMBS = {
    regex: "^(\\.\\./){2,}",
    message: "Import with the alias: '@/…' is src/."
};

const SCREENS = {
    group: ["**/pages/**", "@/pages/**"],
    message: "Shared code does not import a screen: move what it "
        + "needs to components/, hooks/ or services/."
};

const OTHER_FEATURES = {
    regex: "^\\.\\./(?!\\.\\./)",
    message: "Another feature's folder: what two features need lives "
        + "in components/, hooks/ or services/."
};

const bans = (...patterns) => ({
    "no-restricted-imports": ["error", { patterns }]
});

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

const syntax = (selector, message) => ({ selector, message });
const SHAPES = [
    syntax(
        "ForStatement[test=null]",
        "No endless loop: give it a condition, or a function that calls "
            + "itself and returns early."
    ),
    syntax(
        "VariableDeclarator[id.typeAnnotation=undefined]"
            + " > ArrowFunctionExpression[body.type='BlockStatement']",
        "A function with a body is a declaration: function name() {}."
    ),
    syntax(
        ":matches(Program, ExportNamedDeclaration) > VariableDeclaration"
            + " > VariableDeclarator > Literal[regex.flags=/[gy]/]",
        "A regex with g remembers where it stopped: keep it inside the "
            + "function that uses it."
    )
];

export default [
    ...tseslint.configs.recommended,
    {
        files: ["**/*.{ts,tsx}"],
        rules: {
            "@typescript-eslint/consistent-type-imports": "error",
            "@typescript-eslint/no-non-null-assertion": "error",
            "eqeqeq": ["error", "always"],
            "no-else-return": ["error", { "allowElseIf": false }],
            "no-lonely-if": "error",
            "no-nested-ternary": "error",
            "no-unneeded-ternary": "error",
            "no-useless-return": "error",
            "max-depth": ["error", 3],
            "no-constant-condition": ["error", { "checkLoops": "all" }],
            "no-restricted-syntax": ["error", ...SHAPES],
            "@typescript-eslint/naming-convention": ["error", {
                "selector": "typeLike", "format": ["PascalCase"]
            }],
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
            "@stylistic/quotes": ["error", "single", { "avoidEscape": true }],
            "@stylistic/comma-dangle": ["error", "never"],
            "@stylistic/comma-spacing": "error",
            "@stylistic/no-mixed-operators": ["error", {
                "groups": [["&&", "||"]]
            }],
            "@stylistic/max-len": ["error", {
                "code": 80,
                "ignorePattern": "\\sd=\""
            }],
            "@typescript-eslint/no-unused-vars": ["error", {
                "argsIgnorePattern": "^_",
                "varsIgnorePattern": "^_"
            }],
            "curly": ["error", "all"],
            ...bans(OTHER_PACKAGES, CLIMBS)
        }
    },
    {
        files: [
            "src/{components,contexts,hooks,i18n,services,theme,utils}/**"
        ],
        rules: bans(OTHER_PACKAGES, CLIMBS, SCREENS)
    },
    {
        files: ["src/pages/*/**/*.{ts,tsx}"],
        rules: bans(OTHER_PACKAGES, CLIMBS, SCREENS)
    },
    {
        files: ["src/pages/*/*.{ts,tsx}"],
        rules: bans(OTHER_PACKAGES, CLIMBS, SCREENS, OTHER_FEATURES)
    }
];

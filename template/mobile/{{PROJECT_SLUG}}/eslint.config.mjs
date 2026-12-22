import tseslint from "typescript-eslint";
import stylistic from "@stylistic/eslint-plugin";

// Import bans. The rule is given whole to each group of files, so
// every list below starts with the one before it.

// The packages of the project never import each other: what the app
// and the server both know travels over the API.
const OTHER_PACKAGES = {
    regex: "^(\\.\\./)+(server|ui/admin|ui/site)/",
    message: "Another package of the project: nothing is imported "
        + "across packages."
};

// `@/` is src/ (tsconfig paths: Metro, tsc and the test runner all
// read them), so no file climbs two folders to find another.
const CLIMBS = {
    regex: "^(\\.\\./){2,}",
    message: "Import with the alias: '@/…' is src/."
};

// Screens are reached only by src/routes.
const SCREENS = {
    group: ["**/pages/**", "@/pages/**"],
    message: "Shared code does not import a screen: move what it "
        + "needs to components/, hooks/ or services/."
};

// From src/pages/<feature>/X.tsx, `../` followed by a name is another
// feature's folder. A file deeper in the feature may use `../`, which
// is still its own folder: SCREENS and CLIMBS keep it from the rest.
const OTHER_FEATURES = {
    regex: "^\\.\\./(?!\\.\\./)",
    message: "Another feature's folder: what two features need lives "
        + "in components/, hooks/ or services/."
};

const bans = (...patterns) => ({
    "no-restricted-imports": ["error", { patterns }]
});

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

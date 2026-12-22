import tseslint from "typescript-eslint";
import stylistic from "@stylistic/eslint-plugin";

// Import bans. The rule is given whole to each group of files, so
// every list below starts with OTHER_PACKAGES and CLIMBS.

// The packages of the project never import each other: the apps know
// the server by its API (docs/api.md), not by its files.
const OTHER_PACKAGES = {
    regex: "^(\\.\\./)+(mobile|ui)/",
    message: "Another package of the project: nothing is imported "
        + "across packages."
};

// The aliases (`#core/…`, `#shared/…`, `#api/…`, `#root/…`,
// `#tests/…`) are the `imports` of package.json, which node reads
// too: no file climbs two folders to find another.
const CLIMBS = {
    regex: "^(\\.\\./){2,}",
    message: "Import with an alias: '#core/…', '#shared/…', "
        + "'#api/…', '#root/…'."
};

// Groups are gitignore patterns, where a line that starts with `#` is
// a comment: the aliases are written `\\#api`.
const from = (group, message) => ({ group, message });
const HTTP = from(
    ["\\#api/**", "\\#shared/**", "**/apps/**"],
    "core/ does not know HTTP: apps/ imports core/, never the reverse."
);
const MAIN_API = from(
    ["\\#api/**", "**/apps/api/**"],
    "The main API: what both APIs need lives in apps/shared/."
);
const SITE_API = from(
    ["**/site-api/**"],
    "The public API: what both APIs need lives in apps/shared/."
);

const bans = (patterns, paths = []) => ({
    "no-restricted-imports": ["error", {
        patterns: [OTHER_PACKAGES, CLIMBS, ...patterns],
        paths
    }]
});
// Only core/ opens the database: a route calls a model.
const KNEX = [{
    name: "knex",
    message: "No knex in a route: write a model method."
}];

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
            ...bans([])
        }
    },
    {
        files: ["{core,i18n,emails,migrations}/**/*.ts"],
        rules: bans([HTTP])
    },
    {
        files: ["apps/api/**/*.ts"],
        rules: bans([SITE_API], KNEX)
    },
    {
        files: ["apps/site-api/**/*.ts"],
        rules: bans([MAIN_API], KNEX)
    },
    {
        files: ["apps/shared/**/*.ts"],
        rules: bans([MAIN_API, SITE_API], KNEX)
    }
];

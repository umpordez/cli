import tseslint from "typescript-eslint";
import stylistic from "@stylistic/eslint-plugin";

const OTHER_PACKAGES = {
    regex: "^(\\.\\./)+(mobile|ui)/",
    message: "Another package of the project: nothing is imported "
        + "across packages."
};

const CLIMBS = {
    regex: "^(\\.\\./){2,}",
    message: "Import with an alias: '#core/…', '#shared/…', "
        + "'#api/…', '#root/…'."
};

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

import tseslint from "typescript-eslint";
import stylistic from "@stylistic/eslint-plugin";

const OTHER_PACKAGES = {
    regex: "^(\\.\\./)+(server|ui/admin|ui/site)/",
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

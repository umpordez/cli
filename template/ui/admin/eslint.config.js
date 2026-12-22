import tseslint from "typescript-eslint";
import stylistic from "@stylistic/eslint-plugin";

// Import bans. The rule is given whole to each group of files, so
// every list below starts with the one before it.

// The packages of the project never import each other: the admin
// knows the server by its API (docs/api.md), not by its files.
const OTHER_PACKAGES = {
    regex: "^(\\.\\./)+(server|mobile|site)/",
    message: "Another package of the project: nothing is imported "
        + "across packages."
};

// `@/` is src/ (tsconfig paths, and the alias of vite.config.ts), so
// no file climbs two folders to find another.
const CLIMBS = {
    regex: "^(\\.\\./){2,}",
    message: "Import with the alias: '@/…' is src/."
};

// Pages are reached only by src/router.tsx; inside its own folder a
// page imports with `./`. With CLIMBS, that holds at any depth under
// src/pages/.
const PAGES = {
    group: ["@/pages/**"],
    message: "Only the router imports a page: move what two pages "
        + "need to components/, hooks/ or lib/."
};

// From src/pages/<area>/x.tsx, `../` followed by a name is another
// area's folder.
const OTHER_AREAS = {
    regex: "^\\.\\./(?!\\.\\./)",
    message: "Another folder of pages: what two of them need lives "
        + "in components/, hooks/ or lib/."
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
            "curly": ["error", "all"],
            ...bans(OTHER_PACKAGES, CLIMBS, PAGES)
        }
    },
    {
        files: ["src/router.tsx"],
        rules: bans(OTHER_PACKAGES, CLIMBS)
    },
    {
        files: ["src/pages/*/*.{ts,tsx}"],
        rules: bans(OTHER_PACKAGES, CLIMBS, PAGES, OTHER_AREAS)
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

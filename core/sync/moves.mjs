import fs from 'node:fs';
import path from 'node:path';
import { cyan } from '../terminal.mjs';
import { hasMcpApp, hasMcpServer, isLocalWeb } from '../flags.mjs';

const PLAY_KEY = 'scripts/release/extract-play-key.mjs';
const SCRIPT_FOLDERS = {
    app: [
        'bump-version.sh', 'clean-appledouble.sh', 'db.sh',
        'install-native.sh', 'prebuild.sh', 'run-ios.sh'
    ],
    deploy: ['cert.sh', 'deploy.sh', 'nginx.sh', 'setup.sh'],
    release: [
        'archive-ios.sh', 'build-android.sh', 'pre-release.mjs',
        'release-android.sh', 'release-preflight.sh', 'submit-review.mjs'
    ],
    shots: [
        'frame-shots.mjs', 'gen-mockups.mjs', 'screenshots-capture.sh',
        'screenshots.flow.yaml', 'shots.sh'
    ],
    store: [
        'app-store-pull.mjs', 'check-store.mjs', 'play-listing.mjs',
        'store-creatives.mjs', 'store-listing.mjs', 'store-screenshots.mjs'
    ]
};
export const SCRIPTS_MOVED = {
    ...Object.fromEntries(
        Object.entries(SCRIPT_FOLDERS).flatMap(([folder, names]) =>
            names.map(name =>
                [`scripts/${name}`, `scripts/${folder}/${name}`]))
    ),
    'scripts/extract-play-key.js': PLAY_KEY
};
export const SCRIPTS_RENAMED = {
    'scripts/release/extract-play-key.js': PLAY_KEY
};
const MCP = 'server/apps/mcp';
const MOVED = {
    ...SCRIPTS_MOVED,
    ...SCRIPTS_RENAMED,
    'server/core/models/base.ts': 'server/core/models/base-model.ts',
    'server/dirname.ts': 'server/core/dirname.ts',
    [`${MCP}/runtime/tunnel/access.ts`]: `${MCP}/runtime/tunnel/grants.ts`,
    [`${MCP}/runtime/tunnel/door.ts`]: `${MCP}/runtime/tunnel/oauth.ts`,
    [`${MCP}/runtime/tunnel/way.ts`]:
        `${MCP}/runtime/tunnel/saved-tunnel.ts`,
    [`${MCP}/tools/kit.ts`]: `${MCP}/tools/toolkit.ts`,
    [`${MCP}/middlewares/mcp-token.ts`]:
        `${MCP}/middlewares/try-set-mcp-user.ts`,
    'mobile/{{PROJECT_SLUG}}/src/services/pkce.ts':
        'mobile/{{PROJECT_SLUG}}/src/services/sign-in/pkce.ts',
    'mobile/{{PROJECT_SLUG}}/CHANGELOG.md': 'CHANGELOG.md',
    'docs/store.md': 'STORE.md',
    'mobile/{{PROJECT_SLUG}}/docs/store-listing.md': 'STORE.md',
    'docs/product.md': 'ROADMAP.md'
};

const MCP_EXAMPLES = ['count_words', 'find_notes', 'read_note'];
const MCP_ONLY_MOVED = {
    'mcp/.env.sample': 'server/.env.sample',
    'mcp/package.json': 'server/package.json',
    'mcp/tsconfig.json': 'server/tsconfig.json',
    'mcp/tsconfig.build.json': 'server/tsconfig.build.json',
    'mcp/eslint.config.js': 'server/eslint.config.js',
    'mcp/bin/{{PROJECT_SLUG}}-mcp.cjs': 'server/bin/{{PROJECT_SLUG}}-mcp.cjs',
    'mcp/notes/welcome.txt': 'server/notes/welcome.txt',
    'mcp/src/main.ts': 'server/apps/mcp/app.ts',
    ...Object.fromEntries([
        'auth', 'config', 'registry', 'untrusted',
        'prompts/summarize-note', 'resources/notes-index'
    ].map(name => [`mcp/src/${name}.ts`, `server/apps/mcp/${name}.ts`])),
    'mcp/src/tools/kit.ts': 'server/apps/mcp/tools/toolkit.ts',
    'mcp/src/services/notes.ts': 'server/core/notes.ts',
    'mcp/src/tools/testing.ts': 'server/tests/mcp/helpers.ts',
    ...Object.fromEntries(MCP_EXAMPLES.flatMap(name => {
        const file = name.replaceAll('_', '-');
        return [
            [`mcp/src/tools/${name}/tool.ts`,
                `server/apps/mcp/tools/${file}.ts`],
            [`mcp/src/tools/${name}/tool.test.ts`,
                `server/tests/mcp/${file}.test.ts`]
        ];
    })),
    ...Object.fromEntries(['config', 'e2e', 'http', 'oauth', 'tunnel'].map(
        name => [`mcp/tests/${name}.test.ts`,
            `server/tests/mcp/${name}.test.ts`]
    ))
};
const LOCAL_WEB_MOVED = {
    'server/app.ts': 'server/apps/api/app.ts',
    'server/routes/items.ts': 'server/apps/api/routes/items.ts',
    'server/http.ts': 'server/apps/shared/http.ts',
    'server/request-logger.ts':
        'server/apps/shared/middlewares/request-logger.ts',
    ...Object.fromEntries([
        'config', 'db', 'env', 'errors', 'models/items', 'models/worker-runs'
    ].map(name => [`server/${name}.ts`, `server/core/${name}.ts`])),
    ...Object.fromEntries(['', 'apps/'].flatMap(folder => [
        [`server/${folder}extra.ts`, 'server/apps/piece.ts'],
        [`server/${folder}extras.ts`, 'server/apps/pieces.ts'],
        ...['mcp', 'worker'].map(name => [
            `server/${folder}${name}/extra.ts`, `server/apps/${name}/piece.ts`
        ])
    ])),
    'web/src/pages/extras.ts': 'web/src/pages/pieces.ts',
    'web/src/i18n/extras.ts': 'web/src/i18n/pieces.ts',
    'server/tools.ts': 'server/apps/mcp/tools.ts',
    'server/mcp/http.ts': 'server/apps/mcp/health.ts',
    'server/apps/mcp/http.ts': 'server/apps/mcp/health.ts',
    ...Object.fromEntries([
        'mcp/app', 'mcp/env', 'mcp/prompts', 'mcp/routes', 'mcp/tunnel',
        'worker/app', 'worker/client', 'worker/env', 'worker/lock',
        'worker/routes', 'worker/runner', 'worker/task'
    ].map(name => [`server/${name}.ts`, `server/apps/${name}.ts`]))
};

export function isMcpAlone(details) {
    return hasMcpServer(details) && !hasMcpApp(details);
}

export function movesFor(details) {
    return Object.fromEntries(Object.entries({
        ...MOVED,
        ...isMcpAlone(details) ? MCP_ONLY_MOVED : {},
        ...isLocalWeb(details) ? LOCAL_WEB_MOVED : {}
    }).map(paths => paths.map(rel =>
        rel.replaceAll('{{PROJECT_SLUG}}', details.slug))));
}

export async function applyMoves(projectDir, hashes, template, moves) {
    const moved = [];
    for (const [oldRel, newRel] of Object.entries(moves)) {
        if (!hashes[oldRel] || hashes[newRel] || !template.has(newRel)
            || template.has(oldRel)) {
            continue;
        }
        const oldAbs = path.join(projectDir, oldRel);
        const newAbs = path.join(projectDir, newRel);
        if (fs.existsSync(newAbs)) {
            continue;
        }
        hashes[newRel] = hashes[oldRel];
        delete hashes[oldRel];
        if (!fs.existsSync(oldAbs)) {
            continue;
        }
        await fs.promises.mkdir(path.dirname(newAbs), { recursive: true });
        await fs.promises.rename(oldAbs, newAbs);
        console.log(cyan('  →') + ` ${oldRel} → ${newRel}`);
        moved.push(oldRel);
    }
    return moved;
}

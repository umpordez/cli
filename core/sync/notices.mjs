import { dim, yellow } from '../terminal.mjs';
import { hasMcpApp, isLocalWeb } from '../flags.mjs';
import { SCRIPTS_MOVED, isMcpAlone } from './moves.mjs';

const leftByHand = ({ unread }, kept) => [
    ...unread, ...kept.filter(rel => rel.endsWith('eslint.config.js'))
];

const importsRenamed = ({ renamedImports, removed }) =>
    renamedImports.renamed.filter(rel => !removed.includes(rel));

const namesChanged = ({ renamedNames, removed }) =>
    renamedNames.renamed.filter(rel => !removed.includes(rel));

const NOTICES = [
    {
        when: ({ dropped }) => dropped.length > 0,
        title: 'The template no longer ships these, and you had edited '
            + 'them\n  or a file of yours imports them.',
        text: 'They stay as they are and are yours from now on: '
            + 'keep, move or delete them.',
        files: ({ dropped }) => dropped
    },
    {
        when: ({ had }) => Object.keys(SCRIPTS_MOVED).some(rel => had[rel]),
        title: 'scripts/ has a folder for each subject now.',
        text: 'umpordez run lists them, and runs one by its name as '
            + 'before. A path you wrote\n  somewhere (a cron, a CI, a '
            + 'script of yours) needs the folder: a deploy is\n  '
            + './scripts/deploy/deploy.sh. In a script you had edited, '
            + 'the root of the\n  project is one more folder up.'
    },
    {
        when: ({ had, details }) =>
            isLocalWeb(details) && had['server/app.ts'],
        title: 'server/ is core/ and apps/ now: api, shared, mcp and worker.',
        text: 'A route of yours moves by hand to server/apps/api/routes/ '
            + 'and a model to\n  server/core/models/. They, and what you '
            + 'had edited, still import from the old\n  places: #core/, '
            + '#apps-shared/ (server/apps/shared/) and #shared/ (shared/). '
            + 'npm\n  run typecheck lists them.'
    },
    {
        when: update => importsRenamed(update).length > 0,
        title: 'An import has the name of its folder now: #apps/, #console/ '
            + 'and\n  #shared/, which is shared/. #apps-shared/ is '
            + 'server/apps/shared/.',
        text: 'Your files import by the new names already:',
        files: importsRenamed
    },
    {
        when: ({ renamedImports, kept }) => renamedImports.isOld
            && leftByHand(renamedImports, kept).length > 0,
        title: 'These still have the old names, #root/, #api/ and #mcp/:',
        text: 'You had edited them, so change the names by hand.',
        files: ({ renamedImports, kept }) => leftByHand(renamedImports, kept)
    },
    {
        when: update => namesChanged(update).length > 0,
        title: 'Some files and names of the template changed.',
        text: 'These are yours and use the new ones already:',
        files: namesChanged
    },
    {
        when: ({ renamedNames }) => renamedNames.clashing.length > 0,
        title: 'These still use a name that changed.',
        text: 'The new one was already taken in the file, so change it '
            + 'by hand.',
        files: ({ renamedNames }) => renamedNames.clashing
    },
    {
        when: ({ had, details }) =>
            had['mcp/package.json'] && isMcpAlone(details),
        title: 'The MCP server lives in server/ now: core/ and apps/mcp/.',
        text: 'A tool of yours in mcp/src/tools/ moves by hand to '
            + 'server/apps/mcp/tools/,\n  and a file you had edited still '
            + 'imports from the old places.\n  Then: npm install, npm run '
            + 'build and npm link in server/, and an AI app that\n  runs '
            + 'the file by its path needs the new one. mcp/ can go once '
            + 'nothing of\n  yours is left in it.'
    },
    {
        when: ({ had, details }) =>
            had['mcp/package.json'] && hasMcpApp(details),
        title: 'The MCP server is an app of the server now: '
            + 'server/apps/mcp/.',
        text: 'A tool of yours in mcp/ moves by hand to '
            + 'server/apps/mcp/tools/.\n  Each person has a token of '
            + 'their own: the shared token, OAuth and the\n  command '
            + 'are gone. Then: npm install and npm run migrate:latest '
            + 'in server/.'
    }
];

export function sayNotices(update) {
    for (const { title, text, files } of
        NOTICES.filter(({ when }) => when(update))) {
        console.log('');
        console.log(yellow(`  ${title}`));
        console.log(dim(`  ${text}`));
        for (const rel of files?.(update) ?? []) {
            console.log(dim(`    ${rel}`));
        }
    }
}

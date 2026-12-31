#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import {
    existsSync, mkdtempSync, readFileSync, realpathSync, rmSync,
    writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';

const HELP = `release github: publishes a version as a release on GitHub.
The tag is pushed, and the description is the section of that version
in CHANGELOG.md. It needs git and gh, the GitHub command.

  umpordez release github          the newest version of the changelog
  umpordez release github 1.2.3    that version
  umpordez release github --all    every version of the changelog with
                                   no release yet, oldest first

  --dry               shows what it would do, changes nothing
  --yes               does not ask
  --draft             a draft
  --prerelease        marked as a pre-release
  --update            rewrites title and notes of a release already there
  --at <commit>       where the tag goes when there is none yet
  --notes <file>      the description, in place of the changelog section
  --title <text>      the title, in place of the tag
  --changelog <file>  default CHANGELOG.md at the root of the repository

It checks all of this first, and with one problem nothing is sent:

- gh is installed and logged in, and origin is a repository of GitHub;
- the version has a section in the changelog, with something written;
- the tag has a commit: the one it is on, or --at, or the newest commit
  named "1.2.3: what it brings" or "release 1.2.3";
- that commit is already on GitHub. A branch is never pushed from here:
  git push is yours.

Then it creates the tag v<version> where there is none (<app>-v<version>
in a project with more than one app), pushes the tag and creates the
release. The lines of the changelog are joined, since GitHub breaks a
release where the text breaks, and the last line links to what changed
since the version before.

A release already there is skipped, so a second run goes on from where
the first one stopped. With --all, a version with no commit to tag is
skipped too, and said.`;

const SWITCHES = [
    '--all', '--dry', '--yes', '--draft', '--prerelease', '--update'
];
const VALUED = ['--at', '--notes', '--title', '--changelog'];
const ONE_VERSION_ONLY = ['--at', '--notes', '--title'];
const VERSION = /^v?(\d+\.\d+(\.\d+)*([-+][\w.+-]+)?)$/;
const VERSION_HEADING = /^## +\[?v?(\d+\.\d+(?:\.\d+)*(?:[-+][\w.+-]+)?)\]?/;
const FENCE = /^\s*(```|~~~)/;
const LIST_ITEM = /^\s*([-*+]|(\d+)[.)])\s+\S/;
const HEADING = /^\s{0,3}#{1,6}(\s|$)/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const LINK_DEFINITION = /^\[[^\]]+\]:\s+\S+\s*$/;
const GITHUB_URL =
    /(?:^|[@/])github\.com[:/]+([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/;
const PLAN_LINES = 3;

class Unwrapper {
    lines = [];
    paragraph = null;
    fence = null;
    isInList = false;
    isNumbered = false;

    unwrap(text) {
        for (const raw of text.replaceAll('\r\n', '\n').split('\n')) {
            this.read(raw);
            if (raw.endsWith('\\') || raw.endsWith('  ')) {
                this.endParagraph();
            }
        }
        this.endParagraph();
        return this.lines.join('\n');
    }

    read(raw) {
        const line = raw.trimEnd();
        const mark = line.match(FENCE)?.[1];
        if (this.fence || mark) {
            this.readFence(raw, mark);
        } else if (this.standsAlone(line)) {
            this.keep(line);
            this.isInList &&= !HEADING.test(line);
        } else if (this.startsItem(line)) {
            this.endParagraph();
            this.paragraph = line;
            this.isInList = true;
        } else if (this.isCode(line)) {
            this.keep(raw);
        } else {
            this.addToParagraph(line);
        }
    }

    readFence(raw, mark) {
        this.keep(raw);
        this.fence = fenceAfter(this.fence, mark);
    }

    standsAlone(line) {
        const start = line.trimStart().charAt(0);
        return ['', '|', '>'].includes(start)
            || HEADING.test(line) || RULE.test(line);
    }

    startsItem(line) {
        const [found, , number] = line.match(LIST_ITEM) ?? [];
        const isItem = found !== undefined && (number === undefined
            || number === '1' || this.paragraph === null || this.isNumbered);
        if (isItem) {
            this.isNumbered = number !== undefined;
        }
        return isItem;
    }

    isCode(line) {
        return this.paragraph === null && !this.isInList
            && (line.startsWith('    ') || line.startsWith('\t'));
    }

    addToParagraph(line) {
        if (this.paragraph === null) {
            this.isInList &&= line !== line.trimStart();
            this.paragraph = line;
            return;
        }
        this.paragraph += ` ${line.trim()}`;
    }

    keep(line) {
        this.endParagraph();
        this.lines.push(line);
    }

    endParagraph() {
        if (this.paragraph !== null) {
            this.lines.push(this.paragraph);
            this.paragraph = null;
        }
    }
}

export const unwrap = text => new Unwrapper().unwrap(text);

function partOf(text, part) {
    if (!part) {
        return text;
    }
    const kept = [];
    let isInside = false;
    for (const line of text.split('\n')) {
        if (line.startsWith('# ')) {
            isInside = line.trim() === `# ${part}`;
        } else if (isInside) {
            kept.push(line);
        }
    }
    return kept.join('\n');
}

function fenceAfter(fence, mark) {
    if (!fence) {
        return mark;
    }
    return mark === fence ? null : fence;
}

export function versionsOf(text, part = '') {
    const versions = [];
    let open = null;
    let fence = null;
    const lines = partOf(text.replaceAll('\r\n', '\n'), part).split('\n');
    for (const line of lines) {
        const mark = line.match(FENCE)?.[1];
        if (fence || mark) {
            open?.lines.push(line);
            fence = fenceAfter(fence, mark);
        } else if (/^##? /.test(line)) {
            const version = line.match(VERSION_HEADING)?.[1];
            open = version ? { version, lines: [] } : null;
            if (open) {
                versions.push(open);
            }
        } else if (!LINK_DEFINITION.test(line)) {
            open?.lines.push(line);
        }
    }
    return versions.map(({ version, lines: body }) => ({
        version, text: body.join('\n').trim()
    }));
}

export function repositoryOf(url) {
    const [, owner, name] = (url ?? '').trim().match(GITHUB_URL) ?? [];
    return owner ? `${owner}/${name}` : null;
}

export function tagOf(version, app = '') {
    return `${app ? `${app}-` : ''}v${version}`;
}

export function describe({ text, repository, previous, tag }) {
    const body = unwrap(text).trim();
    return previous
        ? `${body}\n\n**Full changelog**: https://github.com/${repository}`
            + `/compare/${previous}...${tag}\n`
        : `${body}\n`;
}

function parseArgs(args) {
    const options = { version: null, flags: new Set() };
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (SWITCHES.includes(arg) || arg === '--help' || arg === '-h') {
            options.flags.add(arg);
        } else if (VALUED.includes(arg)) {
            i += 1;
            if (args[i] === undefined || args[i].startsWith('--')) {
                throw new Error(`${arg} needs a value.\n`
                    + 'Try: umpordez release github --help');
            }
            options[arg.slice(2)] = args[i];
        } else if (VERSION.test(arg) && !options.version) {
            options.version = arg.match(VERSION)[1];
        } else {
            throw new Error(`Unknown argument: ${arg}\n`
                + 'Try: umpordez release github --help');
        }
    }
    const has = flag => options.flags.has(flag);
    if (has('--all') && options.version) {
        throw new Error('--all is every version: it takes none.');
    }
    const alone = ONE_VERSION_ONLY
        .find(flag => options[flag.slice(2)] !== undefined);
    if (has('--all') && alone) {
        throw new Error(`${alone} is for one version, not for --all.`);
    }
    return { ...options, has };
}

function run(command, rest, cwd) {
    const { status, stdout, stderr, error } = spawnSync(
        command, rest, { cwd, encoding: 'utf8' }
    );
    return {
        isOk: status === 0,
        isMissing: error?.code === 'ENOENT',
        out: (stdout ?? '').trim(),
        why: (error?.message ?? stderr ?? '').trim()
    };
}

function indented(text, by = '  ') {
    return text.split('\n').map(line => `${by}${line}`.trimEnd())
        .join('\n');
}

function escaped(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function makeRepository(root, app) {
    const git = (...rest) => run('git', rest, root);
    return {
        root,
        git,
        commitOf(name) {
            const { isOk, out } = git(
                'rev-parse', '--verify', '--quiet', `${name}^{commit}`
            );
            return isOk ? out : null;
        },
        releaseCommit(version) {
            const subject = new RegExp(`^(v?${escaped(version)}([: ].*)?`
                + `|release v?${escaped(version)})$`);
            const only = app.name && app.path
                && existsSync(join(root, app.path)) ? ['--', app.path] : [];
            return git('log', '--format=%H %s', ...only).out.split('\n')
                .find(line => subject.test(line.slice(line.indexOf(' ') + 1)))
                ?.split(' ')[0] ?? null;
        },
        isOnRemote(commit) {
            return git('branch', '-r', '--contains', commit).out.split('\n')
                .some(line => line.trim().startsWith('origin/'));
        },
        subjectOf(commit) {
            return git('log', '-1', '--format=%s', commit).out;
        }
    };
}

function findRepository(repository) {
    const urls = [
        repository.git('remote', 'get-url', 'origin'),
        repository.git('config', '--get', 'remote.origin.url')
    ].filter(({ isOk }) => isOk).map(({ out }) => out);
    if (!urls.length) {
        return {
            problem: 'No remote named origin.\nThe release goes to the '
                + 'repository of GitHub that origin points to: '
                + 'git remote add origin <url>'
        };
    }
    const name = urls.map(repositoryOf).find(Boolean);
    return name ? { name } : {
        problem: `origin is not a repository of GitHub.\nIt is ${urls[0]}`
    };
}

function checkGh(root) {
    const status = run('gh', ['auth', 'status'], root);
    if (status.isMissing) {
        return 'gh is not installed.\nIt is the GitHub command: '
            + 'brew install gh, then gh auth login';
    }
    return status.isOk ? null
        : `gh is not logged in.\nRun: gh auth login\n${indented(status.why)}`;
}

function remoteTags(repository) {
    const { isOk, out, why } = repository.git(
        'ls-remote', '--tags', 'origin'
    );
    if (!isOk) {
        return {
            problem: 'origin did not answer.\n'
                + indented(why || 'git ls-remote --tags origin failed')
        };
    }
    return {
        tags: new Set(out.split('\n').filter(Boolean).map(line =>
            line.split('\t')[1].replace('refs/tags/', '')
                .replace(/\^\{\}$/, '')))
    };
}

function listReleases(root, name) {
    const list = run('gh', [
        'release', 'list', '--repo', name, '--limit', '1000',
        '--json', 'tagName'
    ], root);
    if (!list.isOk) {
        return {
            problem: `gh could not list the releases of ${name}.\n`
                + indented(list.why)
        };
    }
    return {
        tags: new Set(JSON.parse(list.out || '[]')
            .map(({ tagName }) => tagName))
    };
}

function findReleases(root, name, tags) {
    const there = new Set();
    for (const tag of tags) {
        const view = run('gh', ['release', 'view', tag, '--repo', name], root);
        if (view.isOk) {
            there.add(tag);
        } else if (view.why && !/not found/i.test(view.why)) {
            return {
                problem: `gh could not ask for the release ${tag}.\n`
                    + indented(view.why)
            };
        }
    }
    return { tags: there };
}

function readNotes(options) {
    if (options.notes === undefined) {
        return {};
    }
    const file = resolve(options.notes);
    if (!existsSync(file)) {
        return { problem: `No file ${options.notes}.\n--notes takes the `
            + 'file with the description.' };
    }
    const text = readFileSync(file, 'utf8').trim();
    return text ? { text }
        : { problem: `Nothing written in ${options.notes}.` };
}

function findCommit({ version, tag }, repository, options) {
    const tagged = repository.commitOf(`refs/tags/${tag}`);
    const asked = options.at === undefined
        ? null : repository.commitOf(options.at);
    if (options.at !== undefined && !asked) {
        return { problem: `No commit ${options.at} here.` };
    }
    if (tagged && asked && tagged !== asked) {
        return {
            problem: `The tag ${tag} is already on ${tagged.slice(0, 9)}, `
                + `not on ${options.at}.`
        };
    }
    const commit = tagged ?? asked ?? repository.releaseCommit(version);
    return commit ? { commit, isTagged: Boolean(tagged) } : {
        skip: `no commit "${version}: ..." or "release ${version}"`,
        problem: `No commit of ${version} to tag.\nNone is named `
            + `"${version}: ..." or "release ${version}". Say which one: `
            + '--at <commit>'
    };
}

function planOne(entry, context) {
    const { repository, options, there, remote, app } = context;
    const { version, tag } = entry;
    const item = {
        version, tag,
        title: options.title ?? (app.name ? `${app.name} v${version}` : tag),
        text: context.notes ?? entry.text
    };
    if (!item.text) {
        return {
            ...item,
            skip: 'nothing written in the changelog',
            problem: `Nothing written for ${version}.\nIts section of `
                + `${context.changelog.name} is empty.`
        };
    }
    if (there.has(tag)) {
        return options.has('--update')
            ? { ...item, action: 'update', isTagged: true, isPushed: true }
            : { ...item, skip: 'already there', isThere: true };
    }
    const found = findCommit(item, repository, options);
    if (!found.commit) {
        return { ...item, ...found };
    }
    if (!found.isTagged && remote.has(tag)) {
        return {
            ...item,
            problem: `The tag ${tag} is on GitHub and not here.\n`
                + 'Bring it: git fetch --tags'
        };
    }
    if (!repository.isOnRemote(found.commit)) {
        return {
            ...item,
            problem: `The commit of ${version}, ${found.commit.slice(0, 9)}, `
                + 'is not on GitHub.\npush first: git push'
        };
    }
    return {
        ...item, ...found, action: 'create', isPushed: remote.has(tag)
    };
}

function withDescriptions(items, known, published, name) {
    const tags = new Set(known);
    const out = new Set([
        ...published,
        ...items.filter(item => item.action).map(item => item.tag)
    ]);
    return items.map(item => {
        const previous = item.older.find(tag => tags.has(tag)) ?? null;
        if (item.action || item.isThere) {
            tags.add(item.tag);
        }
        return item.action ? {
            ...item,
            previous,
            isLatest: !item.newer.some(tag => out.has(tag)),
            description: describe({
                text: item.text, repository: name, previous, tag: item.tag
            })
        } : item;
    });
}

function releaseWords(item, options) {
    if (item.action === 'update') {
        return 'there, title and notes to rewrite';
    }
    const marks = [
        options.has('--draft') ? 'a draft' : null,
        options.has('--prerelease') ? 'a pre-release' : null,
        item.isLatest ? null : 'not the latest'
    ].filter(Boolean);
    return `to create${marks.length ? `, ${marks.join(', ')}` : ''}`;
}

function tagWords(item) {
    if (item.isTagged) {
        return item.isPushed ? 'there' : 'there, to push';
    }
    return 'to create and push';
}

function skippedWords({ tag, isThere, skip }) {
    return `${tag}: ${isThere ? '' : 'skipped, '}${skip}`;
}

function showItem(item, options, isWhole) {
    if (!item.action) {
        console.log(`\n${skippedWords(item)}`);
        return;
    }
    const lines = item.description.trim().split('\n');
    const shown = isWhole ? lines : lines.filter(Boolean).slice(0, PLAN_LINES)
        .map(line => line.length > 76 ? `${line.slice(0, 73)}...` : line);
    const rest = lines.filter(Boolean).length - shown.length;
    console.log([
        `\n${item.tag}`,
        ...(item.commit ? [`  commit   ${item.commit.slice(0, 9)}, `
            + item.subject] : []),
        `  tag      ${tagWords(item)}`,
        `  release  ${releaseWords(item, options)}`,
        `  title    ${item.title}`,
        '  notes',
        indented(shown.join('\n'), '    '),
        ...(!isWhole && rest > 0 ? [`    (${rest} more)`] : [])
    ].join('\n'));
}

async function confirm(options) {
    if (options.has('--yes')) {
        return true;
    }
    if (!process.stdin.isTTY) {
        throw new Error('No terminal to ask in: run it again with --yes. '
            + 'Nothing was sent.');
    }
    const ask = createInterface({
        input: process.stdin, output: process.stdout
    });
    const answer = await ask.question('\nGo on? [y/N] ');
    ask.close();
    return ['y', 's'].includes(answer.trim().charAt(0).toLowerCase());
}

function must({ isOk, out, why }) {
    if (!isOk) {
        throw new Error(why || 'it failed, with no reason given');
    }
    return out;
}

function sendOne(item, context, folder) {
    const { repository, options, name, app } = context;
    const notes = join(folder, `${item.tag.replaceAll('/', '-')}.md`);
    writeFileSync(notes, item.description);
    if (!item.isTagged) {
        must(repository.git('tag', '-a', item.tag, item.commit,
            '-m', `release ${item.version}`));
    }
    if (!item.isPushed) {
        must(repository.git('push', 'origin', item.tag));
    }
    const said = ['--title', item.title, '--notes-file', notes];
    if (item.action === 'update') {
        return must(run('gh', [
            'release', 'edit', item.tag, '--repo', name, ...said
        ], repository.root));
    }
    const isDraft = options.has('--draft');
    return must(run('gh', [
        'release', 'create', item.tag, '--repo', name, '--verify-tag',
        ...said,
        ...(isDraft ? ['--draft'] : []),
        ...(options.has('--prerelease') ? ['--prerelease'] : []),
        ...(!item.isLatest && !app.name && !isDraft
            ? ['--latest=false'] : [])
    ], repository.root));
}

function trySend(item, context, folder) {
    try {
        const url = sendOne(item, context, folder).split('\n').pop();
        console.log(`${item.tag}: ${url}`);
        const word = item.action === 'update' ? 'rewritten' : 'released';
        return { said: `${word}, ${url}`, isFailed: false };
    } catch (err) {
        console.error(`\n${item.tag}: ${err.message}`);
        return { said: 'FAILED, the reason is above', isFailed: true };
    }
}

function sendAll(items, context) {
    const folder = mkdtempSync(join(tmpdir(), 'github-release-'));
    const report = [];
    let isStopped = false;
    for (const item of items) {
        if (!item.action) {
            report.push(skippedWords(item));
            continue;
        }
        if (isStopped) {
            report.push(`${item.tag}: not started, nothing was sent`);
            continue;
        }
        const { said, isFailed } = trySend(item, context, folder);
        report.push(`${item.tag}: ${said}`);
        isStopped = isFailed;
    }
    rmSync(folder, { recursive: true, force: true });
    console.log(`\n${report.join('\n')}`);
    if (isStopped) {
        console.log('Run it again once it is fixed: it goes on from there.');
        process.exitCode = 1;
    }
}

function readChangelog(root, options, part) {
    const file = options.changelog === undefined
        ? join(root, 'CHANGELOG.md') : resolve(options.changelog);
    const name = options.changelog ?? 'CHANGELOG.md';
    if (!existsSync(file)) {
        return { name, versions: [], problem: `No ${name} here.\n`
            + 'The versions and their descriptions come from it.' };
    }
    const versions = versionsOf(readFileSync(file, 'utf8'), part);
    return versions.length ? { name, versions } : {
        name, versions,
        problem: `No version in ${name}${part ? `, under "# ${part}"` : ''}.`
            + '\nA version is a heading: ## 1.2.3, or ## [1.2.3] - 2026-01-31'
    };
}

function pick(changelog, options) {
    const isAll = options.has('--all');
    const all = changelog.versions;
    const wanted = options.version ?? all[0]?.version;
    const picked = isAll ? all : all.filter(v => v.version === wanted);
    if (!isAll && wanted && !picked.length) {
        return {
            picked,
            problem: `No section for ${wanted} in ${changelog.name}.\n`
                + `Write what it brings under: ## ${wanted}`
        };
    }
    return { picked };
}

function failIfAny(found) {
    const problems = found.filter(Boolean);
    if (!problems.length) {
        return;
    }
    throw new Error(`\nNot ready:\n\n${problems.join('\n\n')}\n\n`
        + 'Nothing was sent.');
}

function readContext(options) {
    const { isOk, out: root } = run(
        'git', ['rev-parse', '--show-toplevel'], process.cwd()
    );
    failIfAny([!isOk && 'Not inside a git repository.\nThe release is of '
        + 'the repository of the current folder.']);
    const app = {
        name: process.env.UMPORDEZ_APP_NAME ?? '',
        path: process.env.UMPORDEZ_APP ?? ''
    };
    const repository = makeRepository(root, app);
    const changelog = readChangelog(
        root, options, process.env.UMPORDEZ_CHANGELOG ?? ''
    );
    const { picked, problem: noSection } = pick(changelog, options);
    const origin = findRepository(repository);
    const notes = readNotes(options);
    const noGh = checkGh(root);
    const none = { tags: new Set() };
    const remote = origin.name ? remoteTags(repository) : none;
    const there = origin.name && !noGh
        ? releasesOf(root, origin.name, picked, app, options) : none;
    failIfAny([
        noGh, origin.problem, changelog.problem, noSection, notes.problem,
        remote.problem, there.problem
    ]);
    return {
        repository, options, app, changelog, picked,
        name: origin.name, notes: notes.text,
        there: there.tags, remote: remote.tags
    };
}

function releasesOf(root, name, picked, app, options) {
    return options.has('--all')
        ? listReleases(root, name)
        : findReleases(root, name, picked
            .map(({ version }) => tagOf(version, app.name)));
}

function planAll(context) {
    const { repository, options, changelog, app, name } = context;
    const tags = changelog.versions
        .map(({ version }) => tagOf(version, app.name));
    const planned = context.picked.map(entry => {
        const at = changelog.versions.indexOf(entry);
        return {
            ...planOne({ ...entry, tag: tags[at] }, context),
            older: tags.slice(at + 1),
            newer: tags.slice(0, at)
        };
    }).reverse();
    failIfAny(planned
        .filter(({ skip }) => !(options.has('--all') && skip))
        .map(({ problem }) => problem));
    const local = repository.git('tag', '--list').out.split('\n');
    const published = [...context.remote, ...context.there];
    return withDescriptions(
        planned, [...local, ...published], published, name
    ).map(item => item.commit
        ? { ...item, subject: repository.subjectOf(item.commit) } : item);
}

function showPlan(items, { name, options }) {
    const isAll = options.has('--all');
    console.log(`GitHub releases of ${name}`);
    for (const item of items) {
        showItem(item, options, !isAll);
    }
    if (isAll) {
        const { length } = items.filter(item => item.action);
        console.log(`\n${length} to send, ${items.length - length} skipped.`);
    }
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    if (options.has('--help') || options.has('-h')) {
        console.log(HELP);
        return;
    }
    const context = readContext(options);
    const items = planAll(context);
    showPlan(items, context);
    if (options.has('--dry')) {
        console.log('\nNothing was sent.');
        return;
    }
    if (!items.some(item => item.action)) {
        console.log('\nNothing left to do.');
        return;
    }
    if (!await confirm(options)) {
        console.log('Nothing was sent.');
        process.exitCode = 1;
        return;
    }
    console.log('');
    sendAll(items, context);
}

const isCommand = process.argv[1]
    && import.meta.url
        === pathToFileURL(realpathSync(process.argv[1])).href;

if (isCommand) {
    main().catch(err => {
        console.error(err.message);
        process.exitCode = 1;
    });
}

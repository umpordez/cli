import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { commentsIn } from './comments.mjs';
import {
    describe as describeRelease, repositoryOf, tagOf, unwrap, versionsOf
} from '../template/scripts/github-release.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, '..', 'template', 'scripts',
    'github-release.mjs');
const OWN_CHANGELOG = path.join(HERE, '..', 'CHANGELOG.md');
const GITHUB = 'git@github.com:acme/app.git';
const RELEASES = 'https://github.com/acme/app/releases/tag/';
const COMPARE = 'https://github.com/acme/app/compare/';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-gh-release-'));
const NODE_BIN = path.dirname(process.execPath);
const GIT_BIN = path.dirname(execFileSync('which', ['git'], {
    encoding: 'utf8'
}).trim());

const CHANGELOG = `# Changelog

What shipped, newest first.

## [Unreleased]

- Not out yet.

## [1.2.0] - 2026-02-10

### Added
- **A thing that is wrapped.** It goes over
  two lines, and a third
  one.
- A short one.

## 1.1.0

The second version, written
as a paragraph.

## 1.0.0

- The first version.
`;

const FAKE_GH = `#!/usr/bin/env node
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { GH_STATE, GH_LOG, GH_REMOTE } = process.env;
const args = process.argv.slice(2);
const state = JSON.parse(fs.readFileSync(GH_STATE, 'utf8'));
const valueOf = flag =>
    args.includes(flag) ? args[args.indexOf(flag) + 1] : null;
const notesFile = valueOf('--notes-file');
const notes = notesFile ? fs.readFileSync(notesFile, 'utf8') : null;
fs.appendFileSync(GH_LOG, JSON.stringify({ args, notes }) + '\\n');
const stop = text => {
    process.stderr.write(text + '\\n');
    process.exit(1);
};
const save = () => fs.writeFileSync(GH_STATE, JSON.stringify(state));
const [area, verb, tag] = args;
if (area === 'auth') {
    if (!state.isLoggedIn) {
        stop('You are not logged into any GitHub hosts.');
    }
    console.log('Logged in to github.com');
    process.exit(0);
}
if (area !== 'release' || valueOf('--repo') !== 'acme/app') {
    stop('unexpected: ' + args.join(' '));
}
const found = state.releases.find(release => release.tagName === tag);
const url = 'https://github.com/acme/app/releases/tag/' + tag;
if (verb === 'list') {
    console.log(JSON.stringify(state.releases
        .map(({ tagName }) => ({ tagName }))));
} else if (verb === 'view') {
    if (!found) {
        stop('release not found');
    }
    console.log(found.title);
} else if (verb === 'create') {
    if (state.fail === tag) {
        stop('HTTP 500: told to fail');
    }
    if (found) {
        stop('a release with the same tag name already exists');
    }
    const there = execFileSync('git', [
        '--git-dir', GH_REMOTE, 'tag', '--list', tag
    ], { encoding: 'utf8' }).trim();
    if (!there || !args.includes('--verify-tag')) {
        stop('tag ' + tag + ' is not on the remote');
    }
    state.releases.push({
        tagName: tag, title: valueOf('--title'), notes,
        isDraft: args.includes('--draft'),
        isPrerelease: args.includes('--prerelease'),
        isLatest: !args.includes('--latest=false')
    });
    save();
    console.log(url);
} else if (verb === 'edit') {
    if (!found) {
        stop('release not found');
    }
    found.title = valueOf('--title');
    found.notes = notes;
    save();
    console.log(url);
} else {
    stop('unexpected: ' + args.join(' '));
}
`;

let boxes = 0;

function makeBox({ changelog = CHANGELOG, origin = GITHUB } = {}) {
    boxes += 1;
    const dir = path.join(root, `box-${boxes}`);
    const repo = path.join(dir, 'repo');
    const remote = path.join(dir, 'remote.git');
    const bin = path.join(dir, 'bin');
    const state = path.join(dir, 'gh.json');
    const log = path.join(dir, 'gh.log');
    fs.mkdirSync(repo, { recursive: true });
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'gh'), FAKE_GH, { mode: 0o755 });
    fs.writeFileSync(state, JSON.stringify({
        isLoggedIn: true, releases: [], fail: null
    }));
    fs.writeFileSync(log, '');
    const env = {
        ...process.env,
        HOME: dir,
        PATH: [bin, NODE_BIN, GIT_BIN, '/usr/bin', '/bin'].join(':'),
        GH_STATE: state,
        GH_LOG: log,
        GH_REMOTE: remote,
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_AUTHOR_NAME: 'Test',
        GIT_AUTHOR_EMAIL: 'test@example.com',
        GIT_COMMITTER_NAME: 'Test',
        GIT_COMMITTER_EMAIL: 'test@example.com'
    };
    for (const name of Object.keys(env)) {
        if (name.startsWith('UMPORDEZ_') || name.startsWith('GH_TOKEN')) {
            delete env[name];
        }
    }
    const git = (...args) => execFileSync('git', args, {
        cwd: repo, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
    }).trim();
    const box = {
        dir, repo, remote, env, git,
        write(rel, text) {
            fs.mkdirSync(path.dirname(path.join(repo, rel)), {
                recursive: true
            });
            fs.writeFileSync(path.join(repo, rel), text);
        },
        commit(subject, rel = 'work.txt') {
            box.write(rel, `${subject}\n`);
            git('add', '-A');
            git('commit', '-q', '-m', subject);
            return git('rev-parse', 'HEAD');
        },
        push: () => git('push', '-q', 'origin', 'main'),
        run(args, extra = {}) {
            const { status, stdout, stderr } = spawnSync(
                process.execPath, [SCRIPT, ...args],
                { cwd: repo, env: { ...env, ...extra }, encoding: 'utf8' }
            );
            return { status, stdout, stderr };
        },
        state: () => JSON.parse(fs.readFileSync(state, 'utf8')),
        setState: change => fs.writeFileSync(state, JSON.stringify({
            ...box.state(), ...change
        })),
        calls: () => fs.readFileSync(log, 'utf8').split('\n')
            .filter(Boolean).map(line => JSON.parse(line)),
        sent: verb => box.calls().filter(({ args }) =>
            args[0] === 'release' && args[1] === verb),
        localTags: () => git('tag', '--list').split('\n').filter(Boolean),
        remoteTags: () => execFileSync('git', [
            '--git-dir', remote, 'tag', '--list'
        ], { encoding: 'utf8' }).split('\n').filter(Boolean),
        remoteTagCommit: tag => execFileSync('git', [
            '--git-dir', remote, 'rev-parse', `${tag}^{commit}`
        ], { encoding: 'utf8' }).trim()
    };
    execFileSync('git', ['init', '-q', '--bare', remote], { env });
    git('init', '-q', '-b', 'main');
    git('remote', 'add', 'origin', origin);
    if (origin === GITHUB) {
        git('config', `url.${remote}.insteadOf`, GITHUB);
    }
    box.write('CHANGELOG.md', changelog);
    return box;
}

function releasedBox(options) {
    const box = makeBox(options);
    const commits = {
        '1.0.0': box.commit('1.0.0: the first one'),
        '1.1.0': box.commit('1.1.0: the second one'),
        '1.2.0': box.commit('release 1.2.0'),
        later: box.commit('login: something after the release')
    };
    box.push();
    return { box, commits };
}

after(() => fs.rmSync(root, { recursive: true, force: true }));

describe('github-release: the file', () => {
    const source = fs.readFileSync(SCRIPT, 'utf8');

    it('has no placeholder, no comment and no dash', () => {
        assert.doesNotMatch(source, /\{\{[A-Z_]+\}\}/);
        assert.deepEqual(commentsIn('github-release.mjs', source), []);
        const dashes = new RegExp('[\\u2013\\u2014]');
        assert.doesNotMatch(source, dashes);
        assert.doesNotMatch(
            fs.readFileSync(fileURLToPath(import.meta.url), 'utf8'), dashes
        );
        assert.deepEqual(commentsIn(
            'github-release.test.mjs',
            fs.readFileSync(fileURLToPath(import.meta.url), 'utf8')
        ), []);
    });

    it('imports only node: modules', () => {
        const from = [...source.matchAll(/from '([^']+)'/g)]
            .map(match => match[1]);
        assert.ok(from.length > 3);
        assert.deepEqual(from.filter(name => !name.startsWith('node:')), []);
        assert.doesNotMatch(source, /import\(/);
    });

    it('stays under 80 columns', () => {
        assert.deepEqual(
            source.split('\n').filter(line => line.length > 80), []
        );
    });
});

describe('github-release: the changelog', () => {
    it('reads both forms of heading, and never Unreleased', () => {
        const versions = versionsOf(CHANGELOG);
        assert.deepEqual(
            versions.map(({ version }) => version),
            ['1.2.0', '1.1.0', '1.0.0']
        );
        assert.equal(versions[2].text, '- The first version.');
        assert.match(versions[0].text, /^### Added\n- \*\*A thing/);
        assert.doesNotMatch(versions[0].text, /1\.2\.0|2026/);
    });

    it('takes the builds of a heading, and leaves link definitions', () => {
        const versions = versionsOf([
            '## [2.0.0] - 2026-03-01 (Android versionCode 7, iOS build 9)',
            '', '- Two.', '', '## [1.0.0] - 2026-01-01', '', '',
            '[2.0.0]: https://github.com/acme/app/compare/v1.0.0...v2.0.0'
        ].join('\n'));
        assert.deepEqual(versions, [
            { version: '2.0.0', text: '- Two.' },
            { version: '1.0.0', text: '' }
        ]);
    });

    it('a heading inside a code fence is not a version', () => {
        const versions = versionsOf(
            '## 1.0.0\n\n```md\n## 0.9.0\n```\n\nAfter.\n'
        );
        assert.equal(versions.length, 1);
        assert.match(versions[0].text, /## 0\.9\.0\n```\n\nAfter\.$/);
    });

    it('reads only the part of one app', () => {
        const text = '# Changelog\n\n# rider\n\n## [2.0.0] - 2026-01-01\n\n'
            + '- Rider.\n\n# driver\n\n## [1.5.0] - 2026-01-02\n\n- Driver.\n';
        assert.deepEqual(versionsOf(text, 'driver'), [
            { version: '1.5.0', text: '- Driver.' }
        ]);
        assert.deepEqual(versionsOf(text, 'rider'), [
            { version: '2.0.0', text: '- Rider.' }
        ]);
        assert.deepEqual(versionsOf(text, 'nobody'), []);
    });
});

describe('github-release: unwrap', () => {
    it('joins the lines of a paragraph', () => {
        assert.equal(
            unwrap('One line\nand another\nand a third.\n\nNext\none.'),
            'One line and another and a third.\n\nNext one.'
        );
    });

    it('joins the lines of a list item, and keeps each item', () => {
        assert.equal(unwrap([
            '- **Bold lead.** Then text that',
            '  goes on.',
            '- Second',
            '  item.',
            '* Third.',
            '1. Fourth,',
            '   wrapped.',
            '2. Fifth.',
            '- Item (see',
            '  7) and more.'
        ].join('\n')), [
            '- **Bold lead.** Then text that goes on.',
            '- Second item.',
            '* Third.',
            '1. Fourth, wrapped.',
            '2. Fifth.',
            '- Item (see 7) and more.'
        ].join('\n'));
    });

    it('keeps nested items where they are', () => {
        assert.equal(unwrap([
            '- Outer that',
            '  wraps:',
            '  - inner that',
            '    wraps too',
            '  - inner two',
            '- Outer two'
        ].join('\n')), [
            '- Outer that wraps:',
            '  - inner that wraps too',
            '  - inner two',
            '- Outer two'
        ].join('\n'));
    });

    it('keeps a second paragraph of an item indented', () => {
        assert.equal(
            unwrap('- Item\n  first.\n\n  More of\n  it.\n\nOut\nside.'),
            '- Item first.\n\n  More of it.\n\nOut side.'
        );
    });

    it('leaves a code fence, a table and a heading alone', () => {
        const fence = '```bash\nnpm i\n  npm test\n\nnpm run build\n```';
        const table = '| A | B |\n|---|---|\n| 1 | 2 |';
        assert.equal(
            unwrap(`Before\nit.\n${fence}\nAfter\nit.`),
            `Before it.\n${fence}\nAfter it.`
        );
        assert.equal(
            unwrap(`Before\nit.\n${table}\n\n### Added\nText\nhere.`),
            `Before it.\n${table}\n\n### Added\nText here.`
        );
        assert.equal(
            unwrap('- Item:\n  ```\n  a\n  b\n  ```\n  and\n  more.'),
            '- Item:\n  ```\n  a\n  b\n  ```\n  and more.'
        );
    });

    it('leaves an indented code block and a quote alone', () => {
        assert.equal(
            unwrap('Text.\n\n    one\n    two\n\n> said\n> twice'),
            'Text.\n\n    one\n    two\n\n> said\n> twice'
        );
    });

    it('the changelog of this repository: every word, fewer lines', () => {
        const versions = versionsOf(fs.readFileSync(OWN_CHANGELOG, 'utf8'));
        assert.ok(versions.length >= 29, `${versions.length} versions`);
        assert.equal(versions[0].version.split('.').length, 3);
        for (const { version, text } of versions) {
            const out = unwrap(text);
            assert.deepEqual(
                out.split(/\s+/), text.split(/\s+/), `${version}: words`
            );
            let isFenced = false;
            for (const line of out.split('\n')) {
                if (/^\s*```/.test(line)) {
                    isFenced = !isFenced;
                } else if (!isFenced && /^ {2,}\S/.test(line)) {
                    assert.match(
                        line, /^\s+([-*+]|\d+\.) |^\s+\|/,
                        `${version}: a continuation is left: ${line}`
                    );
                }
                const bold = isFenced ? 0 : line.split('**').length - 1;
                assert.equal(bold % 2, 0, `${version}: bold cut: ${line}`);
            }
        }
        const newest = versions.filter(({ version }) =>
            version.startsWith('1.29.'));
        assert.ok(newest.length >= 3);
        for (const { version, text } of newest) {
            const lines = unwrap(text).split('\n').filter(Boolean);
            assert.deepEqual(
                lines.filter(line => !line.startsWith('- ')), [], version
            );
            assert.equal(lines.length, text.split('\n- ').length, version);
        }
    });
});

describe('github-release: names', () => {
    it('finds owner and repository in every form of url', () => {
        for (const url of [
            'git@github.com:acme/app.git', 'git@github.com:acme/app',
            'https://github.com/acme/app.git', 'https://github.com/acme/app',
            'https://github.com/acme/app/', 'ssh://git@github.com/acme/app.git',
            'https://someone@github.com/acme/app.git'
        ]) {
            assert.equal(repositoryOf(url), 'acme/app', url);
        }
        assert.equal(repositoryOf('git@github.com:a-b/c.d.git'), 'a-b/c.d');
        for (const url of [
            'git@gitlab.com:acme/app.git', '/tmp/remote.git',
            'https://notgithub.com/acme/app', ''
        ]) {
            assert.equal(repositoryOf(url), null, url);
        }
    });

    it('names the tag, with the app when there are several', () => {
        assert.equal(tagOf('1.2.3'), 'v1.2.3');
        assert.equal(tagOf('1.2.3', 'rider'), 'rider-v1.2.3');
    });

    it('ends the description with the compare line', () => {
        assert.equal(describeRelease({
            text: 'One\ntwo.', repository: 'acme/app',
            previous: 'v1.0.0', tag: 'v1.1.0'
        }), `One two.\n\n**Full changelog**: ${COMPARE}v1.0.0...v1.1.0\n`);
        assert.equal(describeRelease({
            text: 'One\ntwo.', repository: 'acme/app',
            previous: null, tag: 'v1.0.0'
        }), 'One two.\n');
    });
});

describe('github-release: one version', () => {
    it('the newest by default: tags the release commit and pushes', () => {
        const { box, commits } = releasedBox();
        const { status, stdout, stderr } = box.run(['--yes']);
        assert.equal(status, 0, stderr);
        assert.deepEqual(box.localTags(), ['v1.2.0']);
        assert.deepEqual(box.remoteTags(), ['v1.2.0']);
        assert.equal(box.remoteTagCommit('v1.2.0'), commits['1.2.0']);
        assert.equal(
            box.git('for-each-ref', '--format=%(objecttype) %(subject)',
                'refs/tags/v1.2.0'),
            'tag release 1.2.0'
        );
        const [{ args, notes }] = box.sent('create');
        assert.equal(box.sent('create').length, 1);
        assert.deepEqual(args.slice(0, 9), [
            'release', 'create', 'v1.2.0', '--repo', 'acme/app',
            '--verify-tag', '--title', 'v1.2.0', '--notes-file'
        ]);
        assert.equal(args.length, 10);
        assert.equal(notes, '### Added\n'
            + '- **A thing that is wrapped.** It goes over two lines, and a '
            + 'third one.\n- A short one.\n');
        assert.ok(stdout.includes(`${RELEASES}v1.2.0`), stdout);
        assert.ok(!fs.existsSync(args[9]), 'the notes file is removed');
    });

    it('a named version: not the latest, and the compare line', () => {
        const { box, commits } = releasedBox();
        box.git('tag', 'v1.0.0', commits['1.0.0']);
        assert.equal(box.run(['--yes']).status, 0);
        const { status, stderr } = box.run(['1.1.0', '--yes']);
        assert.equal(status, 0, stderr);
        assert.equal(box.remoteTagCommit('v1.1.0'), commits['1.1.0']);
        const [newest, { args, notes }] = box.sent('create');
        assert.ok(!newest.args.includes('--latest=false'));
        assert.equal(args[2], 'v1.1.0');
        assert.ok(args.includes('--latest=false'));
        assert.equal(notes, 'The second version, written as a paragraph.\n\n'
            + `**Full changelog**: ${COMPARE}v1.0.0...v1.1.0\n`);
        assert.deepEqual(box.remoteTags(), ['v1.1.0', 'v1.2.0']);
    });

    it('an old version is the latest while no newer one is out', () => {
        const { box } = releasedBox();
        const { status, stderr } = box.run(['1.1.0', '--yes']);
        assert.equal(status, 0, stderr);
        assert.ok(!box.sent('create')[0].args.includes('--latest=false'));
    });

    it('takes v1.1.0 as 1.1.0', () => {
        const { box } = releasedBox();
        const { status, stderr } = box.run(['v1.1.0', '--yes']);
        assert.equal(status, 0, stderr);
        assert.equal(box.sent('create')[0].args[2], 'v1.1.0');
    });

    it('a tag already here is used as it is', () => {
        const { box, commits } = releasedBox();
        box.git('tag', 'v1.2.0', commits.later);
        const { status, stdout, stderr } = box.run(['--yes']);
        assert.equal(status, 0, stderr);
        assert.equal(box.remoteTagCommit('v1.2.0'), commits.later);
        assert.equal(
            box.git('cat-file', '-t', 'refs/tags/v1.2.0'), 'commit'
        );
        assert.match(stdout, /tag {6}there, to push/);
    });

    it('--at says where the tag goes', () => {
        const { box, commits } = releasedBox();
        const { status, stderr } = box.run([
            '1.2.0', '--at', commits.later, '--yes'
        ]);
        assert.equal(status, 0, stderr);
        assert.equal(box.remoteTagCommit('v1.2.0'), commits.later);
    });

    it('--at a commit that is not here, or not the one of the tag', () => {
        const { box, commits } = releasedBox();
        const missing = box.run(['--at', 'abc1234', '--yes']);
        assert.equal(missing.status, 1);
        assert.match(missing.stderr, /No commit abc1234 here\./);
        box.git('tag', 'v1.2.0', commits['1.2.0']);
        const other = box.run(['--at', commits.later, '--yes']);
        assert.equal(other.status, 1);
        assert.match(other.stderr, /The tag v1\.2\.0 is already on/);
        assert.deepEqual(box.sent('create'), []);
    });

    it('no commit of the version names --at', () => {
        const box = makeBox();
        box.commit('the whole thing at once');
        box.push();
        const { status, stderr } = box.run(['--yes']);
        assert.equal(status, 1);
        assert.match(stderr, /Not ready:\n\nNo commit of 1\.2\.0 to tag\.\n/);
        assert.match(stderr, /--at <commit>/);
        assert.match(stderr, /Nothing was sent\.\n$/);
        assert.deepEqual(box.localTags(), []);
    });

    it('a commit that was not pushed is refused, and nothing is tagged',
        () => {
            const { box } = releasedBox({
                changelog: CHANGELOG.replace(
                    '## [1.2.0]', '## 1.3.0\n\n- New.\n\n## [1.2.0]'
                )
            });
            box.commit('1.3.0: not pushed yet');
            const { status, stdout, stderr } = box.run(['--yes']);
            assert.equal(status, 1);
            assert.match(stderr, /The commit of 1\.3\.0, \w{9}, is not on/);
            assert.match(stderr, /push first: git push/);
            assert.equal(stdout, '');
            assert.deepEqual(box.localTags(), []);
            assert.deepEqual(box.remoteTags(), []);
            assert.deepEqual(box.sent('create'), []);
            box.push();
            assert.equal(box.run(['--yes']).status, 0);
            assert.deepEqual(box.remoteTags(), ['v1.3.0']);
        });

    it('a version with no section, or with nothing written', () => {
        const { box } = releasedBox({
            changelog: `${CHANGELOG}\n## 0.9.0\n\n## 0.8.0\n\n- Old.\n`
        });
        const absent = box.run(['3.0.0', '--yes']);
        assert.equal(absent.status, 1);
        assert.match(absent.stderr, /No section for 3\.0\.0 in CHANGELOG\.md/);
        const empty = box.run(['0.9.0', '--yes']);
        assert.equal(empty.status, 1);
        assert.match(empty.stderr, /Nothing written for 0\.9\.0\./);
        assert.deepEqual(box.localTags(), []);
    });

    it('--notes, --title, --draft and --prerelease', () => {
        const { box, commits } = releasedBox();
        box.git('tag', 'v1.1.0', commits['1.1.0']);
        fs.writeFileSync(path.join(box.dir, 'notes.md'),
            'Written by hand,\nfor this one.\n');
        const { status, stderr } = box.run([
            '--notes', path.join(box.dir, 'notes.md'), '--title',
            'The big one', '--draft', '--prerelease', '--yes'
        ]);
        assert.equal(status, 0, stderr);
        const [release] = box.state().releases;
        assert.equal(release.title, 'The big one');
        assert.equal(release.isDraft, true);
        assert.equal(release.isPrerelease, true);
        assert.equal(release.notes, 'Written by hand, for this one.\n\n'
            + `**Full changelog**: ${COMPARE}v1.1.0...v1.2.0\n`);
        const empty = box.run(['1.1.0', '--notes', '/nowhere.md', '--yes']);
        assert.equal(empty.status, 1);
        assert.match(empty.stderr, /No file \/nowhere\.md\./);
    });

    it('--changelog reads another file', () => {
        const { box } = releasedBox();
        box.write('docs/HISTORY.md', '## 1.1.0\n\nFrom the other file.\n');
        const { status, stderr } = box.run([
            '--changelog', 'docs/HISTORY.md', '--yes'
        ]);
        assert.equal(status, 0, stderr);
        const [{ args, notes }] = box.sent('create');
        assert.equal(args[2], 'v1.1.0');
        assert.equal(notes, 'From the other file.\n');
        assert.ok(!args.includes('--latest=false'));
    });

    it('runs from a folder inside the repository', () => {
        const { box } = releasedBox();
        fs.mkdirSync(path.join(box.repo, 'deep', 'er'), { recursive: true });
        const { status, stderr } = spawnSync(
            process.execPath, [SCRIPT, '--yes'], {
                cwd: path.join(box.repo, 'deep', 'er'), env: box.env,
                encoding: 'utf8'
            }
        );
        assert.equal(status, 0, stderr);
        assert.deepEqual(box.remoteTags(), ['v1.2.0']);
    });

    it('without --yes and without a terminal it does not send', () => {
        const { box } = releasedBox();
        const { status, stderr } = box.run([]);
        assert.equal(status, 1);
        assert.match(stderr, /No terminal to ask in/);
        assert.deepEqual(box.localTags(), []);
        assert.deepEqual(box.sent('create'), []);
    });
});

describe('github-release: what is already there', () => {
    it('is skipped, and a second run sends nothing', () => {
        const { box } = releasedBox();
        assert.equal(box.run(['--yes']).status, 0);
        const { status, stdout } = box.run(['--yes']);
        assert.equal(status, 0);
        assert.match(stdout, /v1\.2\.0: already there/);
        assert.match(stdout, /Nothing left to do\./);
        assert.equal(box.sent('create').length, 1);
        assert.deepEqual(box.sent('edit'), []);
        assert.equal(box.run([]).status, 0);
    });

    it('--update rewrites its title and notes', () => {
        const { box } = releasedBox();
        assert.equal(box.run(['--yes']).status, 0);
        box.write('CHANGELOG.md', CHANGELOG.replace('A short one', 'Fixed'));
        const { status, stdout, stderr } = box.run([
            '--update', '--title', 'Again', '--yes'
        ]);
        assert.equal(status, 0, stderr);
        const [{ args, notes }] = box.sent('edit');
        assert.deepEqual(args.slice(0, 9), [
            'release', 'edit', 'v1.2.0', '--repo', 'acme/app', '--title',
            'Again', '--notes-file', args[8]
        ]);
        assert.match(notes, /- Fixed\.\n$/);
        assert.equal(box.sent('create').length, 1);
        assert.equal(box.state().releases[0].title, 'Again');
        assert.match(stdout, /title and notes to rewrite/);
    });

    it('a tag that is on GitHub and not here is a problem', () => {
        const { box, commits } = releasedBox();
        box.git('tag', 'v1.2.0', commits['1.2.0']);
        box.git('push', '-q', 'origin', 'v1.2.0');
        box.git('tag', '-d', 'v1.2.0');
        const { status, stderr } = box.run(['--yes']);
        assert.equal(status, 1);
        assert.match(stderr, /The tag v1\.2\.0 is on GitHub and not here\./);
        assert.match(stderr, /git fetch --tags/);
    });

    it('a tag pushed before is not pushed again, and is released', () => {
        const { box, commits } = releasedBox();
        box.git('tag', 'v1.2.0', commits['1.2.0']);
        box.git('push', '-q', 'origin', 'v1.2.0');
        const { status, stdout, stderr } = box.run(['--yes']);
        assert.equal(status, 0, stderr);
        assert.match(stdout, /tag {6}there\n/);
        assert.equal(box.state().releases.length, 1);
    });
});

describe('github-release: gh and origin', () => {
    it('refuses without gh', t => {
        const { box } = releasedBox();
        const empty = path.join(box.dir, 'empty');
        fs.mkdirSync(empty);
        if ([NODE_BIN, GIT_BIN].some(dir =>
            fs.existsSync(path.join(dir, 'gh')))) {
            t.skip('gh lives next to git or node on this machine');
            return;
        }
        const { status, stderr } = box.run(['--yes'], {
            PATH: [empty, NODE_BIN, GIT_BIN].join(':')
        });
        assert.equal(status, 1);
        assert.match(stderr, /Not ready:\n\ngh is not installed\.\n/);
        assert.match(stderr, /brew install gh/);
        assert.match(stderr, /gh auth login/);
        assert.deepEqual(box.localTags(), []);
    });

    it('refuses when gh is not logged in', () => {
        const { box } = releasedBox();
        box.setState({ isLoggedIn: false });
        const { status, stderr } = box.run(['--yes']);
        assert.equal(status, 1);
        assert.match(stderr, /gh is not logged in\.\nRun: gh auth login/);
        assert.deepEqual(box.localTags(), []);
        assert.deepEqual(box.sent('create'), []);
    });

    it('refuses a remote that is not GitHub, with every problem', () => {
        const box = makeBox({ origin: 'git@gitlab.com:acme/app.git' });
        box.commit('release 1.2.0');
        box.setState({ isLoggedIn: false });
        const { status, stderr } = box.run(['4.0.0', '--yes']);
        assert.equal(status, 1);
        assert.match(stderr, /origin is not a repository of GitHub\./);
        assert.match(stderr, /gitlab\.com/);
        assert.match(stderr, /gh is not logged in\./);
        assert.match(stderr, /No section for 4\.0\.0/);
        assert.deepEqual(box.calls().filter(({ args }) =>
            args[0] === 'release'), []);
    });

    it('refuses a repository with no origin', () => {
        const box = makeBox();
        box.commit('release 1.2.0');
        box.git('remote', 'remove', 'origin');
        const { status, stderr } = box.run(['--yes']);
        assert.equal(status, 1);
        assert.match(stderr, /No remote named origin\./);
    });

    it('always names the repository to gh', () => {
        const { box } = releasedBox();
        assert.equal(box.run(['--yes']).status, 0);
        assert.equal(box.run(['--all', '--yes']).status, 0);
        const calls = box.calls().filter(({ args }) =>
            args[0] === 'release');
        assert.ok(calls.length >= 4);
        for (const { args } of calls) {
            assert.equal(args[args.indexOf('--repo') + 1], 'acme/app');
        }
    });

    it('a failure of gh is said, and a second run goes on', () => {
        const { box } = releasedBox();
        box.setState({ fail: 'v1.2.0' });
        const failed = box.run(['--yes']);
        assert.equal(failed.status, 1);
        assert.match(failed.stderr, /v1\.2\.0: HTTP 500: told to fail/);
        assert.match(failed.stdout, /v1\.2\.0: FAILED/);
        assert.deepEqual(box.remoteTags(), ['v1.2.0']);
        box.setState({ fail: null });
        const again = box.run(['--yes']);
        assert.equal(again.status, 0, again.stderr);
        assert.equal(box.state().releases.length, 1);
    });
});

describe('github-release: --dry', () => {
    it('changes nothing, and exits 0 when it could be sent', () => {
        const { box, commits } = releasedBox();
        const { status, stdout, stderr } = box.run(['--dry']);
        assert.equal(status, 0, stderr);
        assert.match(stdout, /GitHub releases of acme\/app/);
        assert.match(stdout, /\nv1\.2\.0\n/);
        assert.ok(stdout.includes(
            `commit   ${commits['1.2.0'].slice(0, 9)}, release 1.2.0`
        ), stdout);
        assert.match(stdout, /tag {6}to create and push/);
        assert.match(stdout, /release {2}to create\n/);
        assert.match(stdout, /title {4}v1\.2\.0/);
        assert.match(stdout, / {4}- \*\*A thing that is wrapped\.\*\* It goes/);
        assert.match(stdout, /Nothing was sent\.\n$/);
        assert.deepEqual(box.localTags(), []);
        assert.deepEqual(box.remoteTags(), []);
        assert.deepEqual(box.sent('create'), []);
        assert.deepEqual(box.sent('edit'), []);
    });

    it('exits 1 with the problems, each with a short first line', () => {
        const box = makeBox();
        const commit = box.commit('everything');
        const { status, stdout, stderr } = box.run([
            '1.2.0', '--at', commit, '--dry'
        ]);
        assert.equal(status, 1);
        assert.equal(stdout, '');
        const [, , , first] = stderr.split('\n');
        assert.equal(stderr.split('\n')[1], 'Not ready:');
        assert.match(
            first, /^The commit of 1\.2\.0, \w{9}, is not on GitHub\.$/
        );
        assert.deepEqual(box.localTags(), []);
        box.push();
        const ready = box.run(['1.2.0', '--at', commit, '--dry']);
        assert.equal(ready.status, 0, ready.stderr);
        assert.deepEqual(box.localTags(), []);
    });

    it('with --all plans every version and sends none', () => {
        const { box } = releasedBox();
        const { status, stdout } = box.run(['--all', '--dry']);
        assert.equal(status, 0);
        assert.match(stdout, /3 to send, 0 skipped\./);
        assert.deepEqual(box.localTags(), []);
        assert.deepEqual(box.sent('create'), []);
    });
});

describe('github-release: --all', () => {
    const changelog = `${CHANGELOG}\n## 0.9.0\n\n- Before git.\n\n`
        + '## 0.8.0\n\n## 0.7.0\n\n- The oldest.\n';

    it('oldest first, the newest is the latest, the rest are not', () => {
        const box = makeBox({ changelog });
        const commits = {
            '0.7.0': box.commit('v0.7.0'),
            '0.8.0': box.commit('0.8.0: nothing written'),
            '1.0.0': box.commit('1.0.0: the first one'),
            '1.1.0': box.commit('1.1.0'),
            '1.2.0': box.commit('release 1.2.0')
        };
        box.push();
        const { status, stdout, stderr } = box.run(['--all', '--yes']);
        assert.equal(status, 0, stderr);
        const created = box.sent('create');
        assert.deepEqual(
            created.map(({ args }) => args[2]),
            ['v0.7.0', 'v1.0.0', 'v1.1.0', 'v1.2.0']
        );
        assert.deepEqual(
            created.map(({ args }) => args.includes('--latest=false')),
            [true, true, true, false]
        );
        assert.deepEqual(
            box.remoteTags(), ['v0.7.0', 'v1.0.0', 'v1.1.0', 'v1.2.0']
        );
        for (const tag of box.remoteTags()) {
            assert.equal(
                box.remoteTagCommit(tag), commits[tag.slice(1)], tag
            );
        }
        assert.deepEqual(created.map(({ notes }) =>
            notes.match(/compare\/(.+)\n$/)?.[1] ?? null), [
            null, 'v0.7.0...v1.0.0', 'v1.0.0...v1.1.0', 'v1.1.0...v1.2.0'
        ]);
        assert.match(stdout, /v0\.9\.0: skipped, no commit "0\.9\.0: \.\.\."/);
        assert.match(stdout, /v0\.8\.0: skipped, nothing written/);
        assert.match(stdout, /4 to send, 2 skipped\./);
        assert.equal(box.sent('list').length, 1);
        assert.deepEqual(box.sent('view'), []);
        const report = stdout.slice(stdout.lastIndexOf('\n\n'));
        assert.ok(report.includes(`v1.2.0: released, ${RELEASES}v1.2.0`));
        assert.match(report, /v0\.9\.0: skipped, no commit/);
    });

    it('skips what is released, and a failure stops there', () => {
        const { box } = releasedBox();
        assert.equal(box.run(['1.0.0', '--yes']).status, 0);
        box.setState({ fail: 'v1.1.0' });
        const failed = box.run(['--all', '--yes']);
        assert.equal(failed.status, 1);
        assert.match(failed.stdout, /v1\.0\.0: already there/);
        assert.match(failed.stdout, /v1\.1\.0: FAILED, the reason is above/);
        assert.match(failed.stdout, /v1\.2\.0: not started/);
        assert.match(failed.stdout, /it goes on from there/);
        assert.deepEqual(
            box.state().releases.map(r => r.tagName), ['v1.0.0']
        );
        assert.deepEqual(box.remoteTags(), ['v1.0.0', 'v1.1.0']);
        box.setState({ fail: null });
        const again = box.run(['--all', '--yes']);
        assert.equal(again.status, 0, again.stderr);
        assert.deepEqual(
            box.state().releases.map(r => r.tagName),
            ['v1.0.0', 'v1.1.0', 'v1.2.0']
        );
        assert.deepEqual(
            box.state().releases.map(r => r.isLatest), [true, false, true]
        );
        const done = box.run(['--all', '--yes']);
        assert.equal(done.status, 0);
        assert.match(done.stdout, /0 to send, 3 skipped\./);
        assert.match(done.stdout, /Nothing left to do\./);
    });

    it('a commit not pushed stops all of it', () => {
        const { box } = releasedBox({
            changelog: CHANGELOG.replace(
                '## [1.2.0]', '## 1.3.0\n\n- New.\n\n## [1.2.0]'
            )
        });
        box.commit('1.3.0: not pushed yet');
        const { status, stderr } = box.run(['--all', '--yes']);
        assert.equal(status, 1);
        assert.match(stderr, /push first: git push/);
        assert.deepEqual(box.localTags(), []);
        assert.deepEqual(box.sent('create'), []);
    });

    it('--update with --all rewrites the ones there', () => {
        const { box } = releasedBox();
        assert.equal(box.run(['--all', '--yes']).status, 0);
        const { status, stderr } = box.run(['--all', '--update', '--yes']);
        assert.equal(status, 0, stderr);
        assert.deepEqual(
            box.sent('edit').map(({ args }) => args[2]),
            ['v1.0.0', 'v1.1.0', 'v1.2.0']
        );
        assert.match(box.sent('edit')[2].notes, /compare\/v1\.1\.0\.\.\.v1/);
        assert.equal(box.sent('create').length, 3);
    });
});

describe('github-release: arguments', () => {
    it('refuses what it does not know', () => {
        const { box } = releasedBox();
        for (const args of [
            ['--force'], ['1.2.0', '1.1.0'], ['latest'], ['--yes', '-x']
        ]) {
            const { status, stderr } = box.run([...args, '--yes']);
            assert.equal(status, 1, args.join(' '));
            assert.match(stderr, /^Unknown argument: /);
            assert.match(stderr, /umpordez github-release --help/);
        }
        assert.deepEqual(box.calls(), []);
        assert.deepEqual(box.localTags(), []);
    });

    it('--at, --notes and --title are not for --all', () => {
        const { box } = releasedBox();
        for (const flag of ['--at', '--notes', '--title']) {
            const { status, stderr } = box.run(['--all', flag, 'x', '--yes']);
            assert.equal(status, 1);
            assert.ok(stderr.includes(
                `${flag} is for one version, not for --all.`
            ), stderr);
        }
        const both = box.run(['--all', '1.2.0']);
        assert.equal(both.status, 1);
        const bare = box.run(['--at']);
        assert.equal(bare.status, 1);
        assert.match(bare.stderr, /--at needs a value\./);
        assert.deepEqual(box.calls(), []);
    });

    it('--help names the command and every flag, and asks nothing', () => {
        const { box } = releasedBox();
        for (const flag of ['--help', '-h']) {
            const { status, stdout } = box.run([flag]);
            assert.equal(status, 0);
            assert.match(stdout, /umpordez github-release 1\.2\.3/);
            for (const name of [
                '--all', '--dry', '--yes', '--draft', '--prerelease',
                '--update', '--at <commit>', '--notes <file>',
                '--title <text>', '--changelog <file>'
            ]) {
                assert.ok(stdout.includes(name), name);
            }
        }
        assert.deepEqual(box.calls(), []);
    });

    it('outside a git repository it says so', () => {
        const box = makeBox();
        const { status, stderr } = spawnSync(
            process.execPath, [SCRIPT, '--yes'],
            { cwd: os.tmpdir(), env: box.env, encoding: 'utf8' }
        );
        assert.equal(status, 1);
        assert.match(stderr, /Not inside a git repository\./);
    });
});

describe('github-release: a project with several apps', () => {
    const changelog = '# Changelog\n\n# rider\n\n'
        + '## [2.0.0] - 2026-02-01\n\n- Rider two.\n\n'
        + '## [1.9.0] - 2026-01-01\n\n- Rider one nine.\n\n# driver\n\n'
        + '## [1.5.0] - 2026-02-02\n\n- Driver.\n';
    const driver = {
        UMPORDEZ_APP_NAME: 'driver', UMPORDEZ_CHANGELOG: 'driver',
        UMPORDEZ_APP: 'mobile/driver'
    };
    const rider = {
        UMPORDEZ_APP_NAME: 'rider', UMPORDEZ_CHANGELOG: 'rider',
        UMPORDEZ_APP: 'mobile/rider'
    };

    it('the tag and the title carry the app, its part is read', () => {
        const box = makeBox({ changelog });
        const ofRider = box.commit('release 1.5.0', 'mobile/rider/app.json');
        const ofDriver = box.commit(
            'release 1.5.0', 'mobile/driver/app.json'
        );
        box.commit('release 1.9.0', 'mobile/rider/app.json');
        box.commit('release 2.0.0', 'mobile/rider/app.json');
        box.commit('release 2.0.0', 'mobile/driver/app.json');
        box.push();
        const { status, stderr } = box.run(['--yes'], driver);
        assert.equal(status, 0, stderr);
        assert.deepEqual(box.remoteTags(), ['driver-v1.5.0']);
        assert.equal(box.remoteTagCommit('driver-v1.5.0'), ofDriver);
        assert.notEqual(ofRider, ofDriver);
        const [{ args, notes }] = box.sent('create');
        assert.equal(args[2], 'driver-v1.5.0');
        assert.equal(args[args.indexOf('--title') + 1], 'driver v1.5.0');
        assert.equal(notes, '- Driver.\n');
        assert.equal(box.run(['--all', '--yes'], rider).status, 0);
        const created = box.sent('create').slice(1);
        assert.deepEqual(
            created.map(({ args: sent }) => sent[2]),
            ['rider-v1.9.0', 'rider-v2.0.0']
        );
        assert.ok(created.every(({ args: sent }) =>
            !sent.some(arg => arg.startsWith('--latest'))));
        assert.match(created[1].notes,
            /compare\/rider-v1\.9\.0\.\.\.rider-v2\.0\.0\n$/);
        assert.deepEqual(box.state().releases.map(r => r.title), [
            'driver v1.5.0', 'rider v1.9.0', 'rider v2.0.0'
        ]);
    });

    it('a version of another app is not found in this part', () => {
        const box = makeBox({ changelog });
        box.commit('release 2.0.0', 'mobile/rider/app.json');
        box.push();
        const { status, stderr } = box.run(['2.0.0', '--yes'], driver);
        assert.equal(status, 1);
        assert.match(stderr, /No section for 2\.0\.0 in CHANGELOG\.md/);
    });
});

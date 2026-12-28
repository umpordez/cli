import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = path.join(
    path.dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs'
);
const APP = 'mobile/cutter';
const PLAY = `${APP}/fastlane/metadata/android`;
const CONFIG = `${APP}/store.config.json`;
const UNRELEASED = '# Changelog\n\n## [Unreleased]\n\n### Added\n'
    + '- Notes have colors.\n\n### Fixed\n- The list keeps its order.\n';
const DATED = '\n## [0.1.0] - 2026-01-02\n\n### Added\n- First build.\n';
const BUILDS = '\n## [0.1.0] Launch (Android versionCode 1, iOS build 1)\n'
    + '\n### Added\n- First build.\n';
const LONG_DASH = String.fromCodePoint(0x2014);
const PARTY = String.fromCodePoint(0x1f389);

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-cut-'));
const project = path.join(root, 'project');
const bin = path.join(root, 'bin');
const claudeBin = path.join(root, 'claude-bin');
const temp = path.join(root, 'tmp');
const log = path.join(root, 'calls.log');
const replies = path.join(root, 'replies');

const at = rel => path.join(project, rel);
const read = rel => fs.readFileSync(at(rel), 'utf8');
const write = (rel, text) => fs.writeFileSync(at(rel), text);
const calls = () => fs.readFileSync(log, 'utf8');
const app = () => JSON.parse(read(`${APP}/app.json`)).expo;
const config = () => JSON.parse(read(CONFIG));

const env = {
    HOME: root,
    TMPDIR: temp,
    LOG: log,
    REPLIES: replies,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com'
};

function pathOf(...dirs) {
    return [...dirs, '/usr/bin', '/bin', '/usr/sbin'].join(path.delimiter);
}

function fake(dir, name, body) {
    fs.writeFileSync(
        path.join(dir, name),
        `#!/bin/bash\necho "${name} $*" >> "$LOG"\n${body}\n`,
        { mode: 0o755 }
    );
}

function git(...args) {
    return execFileSync('git', args, {
        cwd: project,
        encoding: 'utf8',
        env: { ...env, PATH: pathOf() },
        stdio: 'pipe'
    });
}

function commit(changelog) {
    write('CHANGELOG.md', changelog);
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', 'a change');
}

function cut(args, { input = '', claude = true, extra = {} } = {}) {
    const { status, stdout, stderr } = spawnSync(
        process.execPath, [at('scripts/release/pre-release.mjs'), ...args], {
            cwd: root,
            encoding: 'utf8',
            input,
            env: {
                ...env,
                PATH: claude ? pathOf(claudeBin, bin) : pathOf(bin),
                ...extra
            }
        }
    );
    return { status, out: stdout + stderr };
}

function goodNotes(more = {}) {
    const texts = (codes, store) => Object.fromEntries(
        codes.map(code => [code, `Colors in your notes, ${store} ${code}.`])
    );
    return {
        apple: texts(Object.keys(config().apple.info), 'apple'),
        play: texts(fs.readdirSync(at(PLAY)), 'play'),
        ...more
    };
}

function claudeAnswers(...answers) {
    answers.forEach((answer, i) => fs.writeFileSync(
        path.join(replies, `${i + 1}`),
        typeof answer === 'string'
            ? answer
            : JSON.stringify({ is_error: false, structured_output: answer })
    ));
}

function notesFile(notes) {
    const file = path.join(root, 'my notes.json');
    fs.writeFileSync(file, JSON.stringify(notes));
    return file;
}

function assertUntouched(changelog = UNRELEASED + DATED) {
    assert.equal(git('status', '--porcelain'), '');
    assert.equal(read('CHANGELOG.md'), changelog);
    assert.equal(app().version, '0.1.0');
    assert.doesNotMatch(calls(), /metadata:push/);
}

function fillTodo(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            fillTodo(file);
        } else if (/\.(json|txt)$/.test(entry.name)) {
            fs.writeFileSync(file, fs.readFileSync(file, 'utf8')
                .replaceAll('TODO', 'Texto')
                .replace(/0{8}-0000/g, '12345678-1234'));
        }
    }
}

function addNativeProject() {
    const ios = at(`${APP}/ios/Cutter`);
    fs.mkdirSync(`${ios}.xcodeproj`, { recursive: true });
    fs.mkdirSync(ios);
    fs.writeFileSync(at(`${APP}/ios/Podfile`), 'platform :ios\n');
    fs.writeFileSync(
        `${ios}.xcodeproj/project.pbxproj`,
        'MARKETING_VERSION = 0.1.0;\nCURRENT_PROJECT_VERSION = 1;\n'
    );
    fs.writeFileSync(
        `${ios}/Info.plist`,
        '<key>CFBundleShortVersionString</key>\n<string>0.1.0</string>\n'
            + '<key>CFBundleVersion</key>\n<string>1</string>\n'
            + '<key>UIApplicationSceneManifest</key>\n<dict/>\n'
    );
}

describe('pre-release', () => {
    before(() => {
        for (const dir of [bin, claudeBin, temp, replies]) {
            fs.mkdirSync(dir);
        }
        fs.symlinkSync(process.execPath, path.join(bin, 'node'));
        fake(bin, 'eas', `case "$1" in
    --version) echo "eas-cli/28.5.0 test" ;;
    whoami) exit "\${WHOAMI_EXIT:-0}" ;;
    *) pwd >> "$LOG"; exit "\${PUSH_EXIT:-0}" ;;
esac`);
        fake(bin, 'pod', 'echo locked > Podfile.lock');
        fake(claudeBin, 'claude', `n=$(($(cat "$REPLIES/count") + 1))
echo $n > "$REPLIES/count"
cat > "$REPLIES/prompt-$n"
cat "$REPLIES/$n"`);
        execFileSync('node', [
            CLI, 'create', '--preset', 'local', '--name', 'Cutter',
            '--languages', 'pt-BR,en', '--out', project, '--yes'
        ], { stdio: 'pipe' });
        execFileSync(
            'node', [CLI, 'add', 'store', project, '--yes'],
            { stdio: 'pipe' }
        );
        fillTodo(at(APP));
        addNativeProject();
        git('add', '-A');
        git('commit', '-q', '-m', 'start');
        git('tag', 'start');
    });

    beforeEach(() => {
        git('reset', '-q', '--hard', 'start');
        git('clean', '-fdq');
        commit(UNRELEASED + DATED);
        fs.writeFileSync(log, '');
        fs.rmSync(replies, { recursive: true });
        fs.mkdirSync(replies);
        fs.writeFileSync(path.join(replies, 'count'), '0');
    });

    after(() => fs.rmSync(root, { recursive: true, force: true }));

    it('cuts the version, writes everything, commits and sends', () => {
        const notes = goodNotes();
        claudeAnswers(notes);
        const { status, out } = cut(
            ['minor', '--quick'], { input: 'a\ny\ny\n' }
        );
        assert.equal(status, 0, out);
        assert.equal(app().version, '0.2.0');
        assert.equal(app().android.versionCode, 2);
        assert.equal(app().ios.buildNumber, '2');

        const today = new Date().toLocaleDateString('sv-SE');
        assert.equal(read('CHANGELOG.md'), UNRELEASED.replace(
            '## [Unreleased]\n',
            `## [Unreleased]\n\n## [0.2.0] - ${today}\n`
        ) + DATED);
        for (const [locale, text] of Object.entries(notes.apple)) {
            assert.equal(config().apple.info[locale].releaseNotes, text);
        }
        for (const [locale, text] of Object.entries(notes.play)) {
            assert.equal(
                read(`${PLAY}/${locale}/changelogs/2.txt`), `${text}\n`
            );
        }
        assert.equal(
            read(CONFIG), `${JSON.stringify(config(), null, 4)}\n`
        );

        assert.equal(git('log', '-1', '--format=%s'), 'release 0.2.0\n');
        assert.equal(git('status', '--porcelain'), '');
        const committed = git('show', '--name-only', '--format=');
        assert.match(committed, /Cutter\.xcodeproj\/project\.pbxproj/);
        assert.match(committed, /ios\/Cutter\/Info\.plist/);

        const order = calls();
        assert.match(order, /pod install\n[^]*eas metadata:push/);
        assert.match(order, /metadata:push[^\n]*\n.*mobile\/cutter\n$/);
        assert.match(order, /claude -p .*--tools {2}--strict/);
        const prompt = fs.readFileSync(
            path.join(replies, 'prompt-1'), 'utf8'
        );
        assert.match(prompt, /Notes have colors/);
        assert.match(prompt, /pt-BR/);
        assert.doesNotMatch(prompt, /"title"/);
        assert.match(out, /umpordez push ios[^]*umpordez push android/);
    });

    it('--dry shows the plan and touches nothing', () => {
        claudeAnswers(goodNotes());
        const { status, out } = cut(['--dry']);
        assert.equal(status, 0, out);
        assert.match(out, /0\.1\.0 .* to 0\.1\.1 \(versionCode 2/);
        assert.match(out, /Colors in your notes, play en-US/);
        assertUntouched();
        assert.doesNotMatch(calls(), /eas|pod/);
    });

    it('refuses what it does not know before anything happens', () => {
        for (const args of [['--dryy'], ['tiny'], ['patch', 'minor'],
            ['--notes'], ['--notes', '--yes'], ['--current', 'major'],
            ['--yes', '--send']]) {
            const { status, out } = cut(args);
            assert.equal(status, 1, args.join(' '));
            assert.match(out, /nothing was\s+sent/);
        }
        assert.equal(calls(), '');
        assertUntouched();
        assert.equal(cut(['--help']).status, 0);
    });

    it('checks the changelog, the tree and eas first', () => {
        const refused = (pattern, options) => {
            const { status, out } = cut(['--yes'], options);
            assert.equal(status, 1);
            assert.match(out, pattern);
            assert.match(out, /Nothing was written/);
        };
        refused(/not logged in/, { extra: { WHOAMI_EXIT: '1' } });
        write('stray.txt', 'mine\n');
        refused(/not clean:\n {2}stray\.txt/);
        fs.rmSync(at('stray.txt'));
        commit(`# Changelog\n\n## [Unreleased]\n\n### Added\n${DATED}`);
        refused(/is empty: nothing to release.*--current/s);
        assert.doesNotMatch(calls(), /claude|metadata:push/);
    });

    it('asks claude once more, with what was wrong', () => {
        const wrong = goodNotes();
        wrong.play['en-US'] = 'x'.repeat(501);
        wrong.apple['pt-BR'] = `Cores ${LONG_DASH} e festa ${PARTY}`;
        claudeAnswers(wrong, goodNotes());
        const { status, out } = cut(['--yes', '--quick', '--no-push']);
        assert.equal(status, 0, out);
        const again = fs.readFileSync(
            path.join(replies, 'prompt-2'), 'utf8'
        );
        assert.match(again, /play en-US: 501 characters, limit 500/);
        assert.match(again, /apple pt-BR: has an em or en dash/);
        assert.match(again, /apple pt-BR: has an emoji/);
    });

    it('stops after two bad answers and keeps the draft', () => {
        const missing = goodNotes();
        delete missing.play['pt-BR'];
        claudeAnswers('not json', missing);
        const { status, out } = cut(['--yes']);
        assert.equal(status, 1);
        assert.match(out, /play pt-BR: empty or missing/);
        const draft = /The draft is in (.+)/.exec(out)[1];
        assert.deepEqual(
            JSON.parse(fs.readFileSync(draft, 'utf8')), missing
        );
        assertUntouched();
    });

    it('without claude leaves a draft that --notes takes back', () => {
        const { status, out } = cut(
            ['minor', '--quick', '--no-push'], { claude: false }
        );
        assert.equal(status, 1);
        assertUntouched();
        const draft = /The draft is in (.+)/.exec(out)[1];
        assert.ok(out.includes('umpordez pre-release minor --quick '
            + `--no-push --notes '${draft}'`));

        const blank = cut(['--notes', draft, '--yes'], { claude: false });
        assert.equal(blank.status, 1);
        assert.match(blank.out, /apple en-US: empty or missing/);
        assertUntouched();

        fs.writeFileSync(draft, JSON.stringify(goodNotes()));
        const filled = cut(
            ['minor', '--quick', '--no-push', '--yes', '--notes', draft],
            { claude: false }
        );
        assert.equal(filled.status, 0, filled.out);
        assert.equal(app().version, '0.2.0');
    });

    it('refuses a note over the limit, or for a locale not here', () => {
        const notes = goodNotes();
        notes.play['en-US'] = 'y'.repeat(501);
        notes.apple['fr-FR'] = 'Bonjour.';
        const { status, out } = cut(['--yes', '--notes', notesFile(notes)]);
        assert.equal(status, 1);
        assert.match(out, /play en-US: 501 characters, limit 500/);
        assert.match(out, /apple fr-FR: not a locale here/);
        assertUntouched();
    });

    it('lets the person edit, and stop with the notes kept', () => {
        const editor = path.join(root, 'editor.sh');
        fs.writeFileSync(
            editor, 'sed -i.bak "s/Colors in/Paint on/" "$1"\n'
        );
        const { status, out } = cut(
            ['--notes', notesFile(goodNotes())],
            { input: 'e\ns\n', extra: { EDITOR: `sh '${editor}'` } }
        );
        assert.equal(status, 1);
        const kept = JSON.parse(fs.readFileSync(
            /kept in (.+)/.exec(out)[1], 'utf8'
        ));
        assert.equal(
            kept.play['pt-BR'], 'Paint on your notes, play pt-BR.'
        );
        assertUntouched();
    });

    it('a failed preflight sends nothing, --current goes on', () => {
        claudeAnswers(goodNotes());
        const eas = `${APP}/eas.json`;
        const good = read(eas);
        write(eas, good.replace('{', '{ "note": "TODO",'));
        commit(UNRELEASED + DATED);
        const failed = cut(['--yes', '--quick']);
        assert.equal(failed.status, 1);
        assert.match(failed.out, /The preflight failed/);
        assert.match(failed.out,
            /Written, not committed:\n {2}CHANGELOG\.md/);
        assert.match(failed.out, /Nothing was sent to App Store Connect/);
        assert.match(failed.out,
            /umpordez pre-release --current --yes --quick/);
        assert.doesNotMatch(calls(), /metadata:push/);
        assert.equal(cut(['--yes', '--quick']).status, 1);

        write(eas, good);
        const blocked = cut(['--current', '--yes', '--quick']);
        assert.match(blocked.out, /not clean:\n.*eas\.json\nCommit/);
        git('commit', '-q', '-m', 'no placeholder', '--', eas);
        const resumed = cut(['--current', '--yes', '--quick']);
        assert.equal(resumed.status, 0, resumed.out);
        assert.match(resumed.out, /are already written/);
        assert.equal(app().version, '0.1.1');
        assert.equal(app().android.versionCode, 2);
        assert.equal(calls().match(/^claude/gm).length, 1);
        assert.equal(calls().match(/metadata:push/g).length, 1);
        assert.equal(
            read('CHANGELOG.md').match(/^## \[0\.1\.1\]/gm).length, 1
        );
        assert.equal(git('status', '--porcelain'), '');
    });

    it('a listing that fails stops it before anything is written', () => {
        const title = `${PLAY}/en-US/title.txt`;
        write(title, 'z'.repeat(31));
        commit(UNRELEASED + DATED);
        const { status, out } = cut(['--yes', '--quick']);
        assert.equal(status, 1);
        assert.match(out, /31 chars, limit 2-30/);
        assert.match(out, /Nothing was written in the project/);
        assert.equal(app().version, '0.1.0');
        assert.equal(git('status', '--porcelain'), '');
    });

    it('--current joins [Unreleased] to the section of the version', () => {
        claudeAnswers(goodNotes());
        const { status, out } = cut(
            ['--current', '--yes', '--quick', '--no-push']
        );
        assert.equal(status, 0, out);
        assert.equal(app().version, '0.1.0');
        assert.equal(app().android.versionCode, 1);
        assert.match(
            fs.readFileSync(path.join(replies, 'prompt-1'), 'utf8'),
            /earlier draft of the notes of this same version/
        );
        assert.equal(
            read('CHANGELOG.md'),
            '# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-01-02\n\n'
                + '### Added\n- First build.\n- Notes have colors.\n\n'
                + '### Fixed\n- The list keeps its order.\n'
        );
    });

    it('goes on with a version the App Store never had', () => {
        const eas = `${APP}/eas.json`;
        const json = JSON.parse(read(eas));
        json.submit.production.ios.ascAppId = '123';
        write(eas, JSON.stringify(json));
        commit(UNRELEASED + DATED);
        const store = path.join(root, 'store-bin');
        fs.mkdirSync(store);
        const versionAfter = (live, ...args) => {
            fake(store, 'curl', `echo '{"results":[{"version":"${live}"}]}'`);
            claudeAnswers(goodNotes());
            fs.writeFileSync(path.join(replies, 'count'), '0');
            const { status, out } = cut(['--dry', ...args], {
                extra: { PATH: pathOf(store, claudeBin, bin) }
            });
            assert.equal(status, 0, out);
            return /^Version .*$/m.exec(out)[0];
        };
        assert.match(versionAfter('0.0.9'), /Version 0\.1\.0 .*kept/);
        assert.match(versionAfter('0.1.0'), /to 0\.1\.1 /);
        assert.match(versionAfter('0.0.9', 'patch'), /to 0\.1\.1 /);
        assert.match(versionAfter('0.10.0'), /to 0\.1\.1 /);
    });

    it('--no-push needs no eas and says what is left', () => {
        claudeAnswers(goodNotes());
        const { status, out } = cut(
            ['--yes', '--quick', '--no-push'],
            { extra: { WHOAMI_EXIT: '1' } }
        );
        assert.equal(status, 0, out);
        assert.doesNotMatch(calls(), /eas/);
        assert.match(out, /1\. umpordez store-listing --ios/);
        assert.equal(git('log', '-1', '--format=%s'), 'release 0.1.1\n');
    });

    it('answering no commits nothing and sends nothing', () => {
        const { status, out } = cut(
            ['--quick', '--notes', notesFile(goodNotes())],
            { input: 'a\nn\nn\n' }
        );
        assert.equal(status, 0, out);
        assert.equal(git('log', '-1', '--format=%s'), 'a change\n');
        assert.doesNotMatch(calls(), /metadata:push/);
        assert.match(out, /1\. Commit the files of the release/);
        assert.match(out, /NOTHING WAS SENT/);
    });

    it('starts the version on Google Play, and says when it did not', () => {
        write('scripts/store/play-listing.mjs', `import fs from 'node:fs';
const line = ['play', ...process.argv.slice(2)].join(' ');
fs.appendFileSync(process.env.LOG, line + '\\n');
process.exit(Number(process.env.PLAY_EXIT ?? 0));
`);
        write('.gitignore', `${read('.gitignore')}\n*play-key.json\n`);
        write(`${APP}/google-play-key.json`, '{}');
        commit(UNRELEASED + DATED);
        const args = ['--yes', '--quick', '--notes', notesFile(goodNotes())];
        const failed = cut(args, { extra: { PLAY_EXIT: '1' } });
        assert.equal(failed.status, 0, failed.out);
        assert.match(failed.out, /NOTHING WAS SENT to Google Play/);
        assert.doesNotMatch(calls(), /^play$/m);
        assert.match(failed.out, /umpordez store-listing --android/);
        const again = cut(['--current', '--yes', '--quick']);
        assert.match(calls(), /play --start 2\nplay --dry\nplay\n/);
        assert.match(again.out, /as a draft, with its notes, and the page/);
        assert.doesNotMatch(again.out, /umpordez store-listing/);
        fs.rmSync(at(`${APP}/google-play-key.json`));
    });

    it('keeps what another app wrote in the changelog meanwhile', () => {
        commit(`# Changelog\n\n# One\n\n## [Unreleased]\n\n- First.\n\n`
            + '# Two\n\n## [Unreleased]\n\n- Second.\n');
        const bump = read('scripts/app/bump-version.sh');
        write('scripts/app/bump-version.sh', `${bump}
node -e '
const fs = require("fs");
const text = fs.readFileSync("${at('CHANGELOG.md')}", "utf8");
fs.writeFileSync("${at('CHANGELOG.md')}", text.replace(
    "- First.", "## [9.9.9] - 2026-01-01\\n\\n- First."));
'
`);
        git('commit', '-qam', 'the other app');
        const { status, out } = cut(
            ['--yes', '--quick', '--no-push', '--notes',
                notesFile(goodNotes())],
            { extra: { UMPORDEZ_CHANGELOG: 'Two' } }
        );
        assert.equal(status, 0, out);
        assert.match(
            read('CHANGELOG.md'),
            /# One[^]*\[9\.9\.9\][^]*- First[^]*# Two[^]*\[0\.1\.1\][^]*Second/
        );
    });

    it('a stray Enter is not an answer', () => {
        const { status, out } = cut(
            ['--quick', '--notes', notesFile(goodNotes())],
            { input: 'a\n\n\ny\n\ny\n' }
        );
        assert.equal(status, 0, out);
        assert.equal(git('log', '-1', '--format=%s'), 'release 0.1.1\n');
        assert.match(calls(), /metadata:push/);
        assert.match(out, /App Store Connect has its texts and notes/);
    });

    it('a failed push says what is there and how to repeat it', () => {
        claudeAnswers(goodNotes());
        const { status, out } = cut(
            ['--yes', '--quick'], { extra: { PUSH_EXIT: '1' } }
        );
        assert.equal(status, 1);
        assert.match(out, /The release is committed/);
        assert.match(out, /may have part of it/);
        assert.match(out, /umpordez store-listing --ios/);
    });

    it('follows a changelog that names the builds', () => {
        commit(UNRELEASED + BUILDS);
        claudeAnswers(goodNotes({ title: 'Notes in color' }));
        const { status, out } = cut(['--yes', '--quick', '--no-push']);
        assert.equal(status, 0, out);
        assert.ok(read('CHANGELOG.md').includes(
            '\n## [0.1.1] Notes in color '
                + '(Android versionCode 2, iOS build 2)\n'
        ));
        assert.match(
            fs.readFileSync(path.join(replies, 'prompt-1'), 'utf8'),
            /"title"/
        );
    });
});

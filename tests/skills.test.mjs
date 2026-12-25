import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PRESETS, resolveDetails } from '../details.mjs';
import { scaffoldProject } from '../create.mjs';
import { renderTemplate } from '../render.mjs';
import { linkSkills, SKILL_LINKS_DIR, SKILLS_DIR } from '../skills.mjs';
import { updateProject } from '../update.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-skills-'));
after(() => fs.rmSync(root, { recursive: true }));

const EVERY_PROJECT = [
    'code-style', 'finish-change', 'fix-bug', 'keep-a-lesson',
    'project-structure', 'release-version', 'simple-code'
];
const withMcp = preset => ({
    components: { ...PRESETS[preset].details.components, mcp: true }
});
const KINDS = {
    local: ['local', {}, ['mobile-screen']],
    'local without the store kit': [
        'local', { storeKit: false }, ['mobile-screen']
    ],
    'local-web': ['local-web', {}, ['local-web-feature']],
    'local-web with a worker and mcp': [
        'local-web', { worker: true, mcp: true },
        ['local-web-feature', 'mcp-tool', 'worker-task']
    ],
    'mobile-api': [
        'mobile-api', {}, ['mobile-screen', 'production', 'server-feature']
    ],
    web: ['web', {}, [
        'admin-page', 'production', 'server-feature', 'site-page'
    ]],
    'saas with mcp': ['saas', withMcp('saas'), [
        'admin-page', 'mcp-tool', 'mobile-screen', 'production',
        'server-feature', 'site-page'
    ]],
    mcp: ['mcp', {}, ['mcp-tool', 'production']]
};

const LISTING_BUDGET = 4500;
const NOT_A_FILE_HERE = /[<>*…$ ]|^\.\.?\/|^~|^\/|^content\/|\/\/|^log\//;

function parseSkill(text) {
    const [, header, body] = text.match(/^---\n([^]*?)\n---\n\n([^]*)$/) ?? [];
    assert.ok(header, 'a skill starts with its frontmatter');
    const fields = Object.fromEntries(header.split('\n').map(line => {
        const at = line.indexOf(': ');
        return [line.slice(0, at), line.slice(at + 2)];
    }));
    return { fields, body };
}

function render([preset, answers]) {
    return renderTemplate(resolveDetails({
        ...PRESETS[preset].details, ...answers,
        name: 'Meu App', outputDir: '/nowhere'
    }));
}

const skillsOf = files => [...files.keys()]
    .filter(rel => rel.startsWith(`${SKILLS_DIR}/`));

function pathsNamedIn(body) {
    return [...body.replace(/```[^]*?```/g, '').matchAll(/`([^`\n]+)`/g)]
        .map(([, code]) => code)
        .filter(code => /^[\w.{}-]+(\/[\w.{}-]+)+\/?$/.test(code)
            && /\/$|\.\w+$/.test(code) && !NOT_A_FILE_HERE.test(code));
}

const callsNamedIn = body =>
    [...body.matchAll(/`(?:[\w.]+\.)?(\w+)\((?:[^`]*)\)`/g)]
        .map(([, name]) => name);

describe('skills', () => {
    for (const [name, [preset, answers, own]] of Object.entries(KINDS)) {
        it(`${name}: only the ones of its pieces, all in AGENTS.md`,
            async () => {
                const files = await render([preset, answers]);
                const names = [...EVERY_PROJECT, ...own].sort();
                assert.deepEqual(
                    skillsOf(files).sort(),
                    names.map(skill => `${SKILLS_DIR}/${skill}/SKILL.md`)
                );
                const listed = [...files.get('AGENTS.md').toString()
                    .matchAll(/\]\(\.\/\.agents\/skills\/([\w-]+)\/SKILL\.md\)/g)
                ].map(([, skill]) => skill);
                assert.deepEqual(listed.sort(), names);
            });

        it(`${name}: small, and with a header every agent reads`,
            async () => {
                const files = await render([preset, answers]);
                let listing = 0;
                for (const rel of skillsOf(files)) {
                    const { fields, body } = parseSkill(
                        files.get(rel).toString()
                    );
                    const folder = path.basename(path.dirname(rel));
                    assert.deepEqual(
                        Object.keys(fields), ['name', 'description'], rel
                    );
                    assert.equal(fields.name, folder);
                    assert.match(folder, /^[a-z0-9]+(-[a-z0-9]+)*$/);
                    assert.match(fields.description, /\. Use (when|before) /);
                    assert.doesNotMatch(fields.description, /: | #/, rel);
                    assert.ok(body.split('\n').length < 150, rel);
                    listing += fields.description.length;
                }
                assert.ok(listing < LISTING_BUDGET, `${listing} characters`);
            });

        it(`${name}: what they name is in the project`, async () => {
            const files = await render([preset, answers]);
            const all = [...files.keys()];
            const code = all.filter(rel => /\.(ts|tsx|ejs|mjs)$/.test(rel))
                .map(rel => files.get(rel).toString()).join('\n');
            const bases = ['', 'server/', 'ui/admin/', 'ui/site/', 'mobile/meu-app/'];
            const exists = named => bases.some(base => all.some(rel =>
                rel === base + named
                || named.endsWith('/') && rel.startsWith(base + named)));
            for (const rel of skillsOf(files)) {
                const { body } = parseSkill(files.get(rel).toString());
                assert.deepEqual(
                    pathsNamedIn(body).filter(named => !exists(named)),
                    [], rel
                );
                assert.deepEqual(
                    callsNamedIn(body).filter(called =>
                        !new RegExp(`\\b${called}\\b`).test(code)),
                    [], rel
                );
            }
        });
    }

    it('finds a file and a function that are gone', () => {
        const body = 'Copy `server/core/gone.ts`, then `goneToo()`.\n';
        assert.deepEqual(pathsNamedIn(body), ['server/core/gone.ts']);
        assert.deepEqual(callsNamedIn(body), ['goneToo']);
    });
});

describe('skills of the cli', () => {
    const cli = path.join(import.meta.dirname, '..');
    const read = rel => fs.readFileSync(path.join(cli, rel), 'utf8');

    it('each has its header, its row in AGENTS.md and its link', () => {
        const names = fs.readdirSync(path.join(cli, SKILLS_DIR)).sort();
        const listed = [...read('AGENTS.md')
            .matchAll(/\]\(\.\/\.agents\/skills\/([\w-]+)\/SKILL\.md\)/g)
        ].map(([, skill]) => skill).sort();
        assert.deepEqual(listed, names);
        for (const name of names) {
            const { fields } = parseSkill(read(`${SKILLS_DIR}/${name}/SKILL.md`));
            assert.deepEqual(Object.keys(fields), ['name', 'description']);
            assert.equal(fields.name, name);
            assert.match(fields.description, /\. Use (when|before) /);
            assert.equal(
                fs.readlinkSync(path.join(cli, SKILL_LINKS_DIR, name)),
                `../../${SKILLS_DIR}/${name}`
            );
        }
    });

    it('every link opens', () => {
        const skills = fs.readdirSync(path.join(cli, SKILLS_DIR))
            .map(name => `${SKILLS_DIR}/${name}/SKILL.md`);
        for (const rel of ['AGENTS.md', ...skills]) {
            const prose = read(rel).replace(/```[^]*?```/g, '');
            for (const [, to] of prose.matchAll(/\]\((\.[^)#]+)/g)) {
                assert.ok(fs.existsSync(
                    path.join(cli, path.dirname(rel), to)
                ), `${rel}: ${to}`);
            }
        }
    });
});

describe('skill links', () => {
    const linkOf = (dir, name) => path.join(dir, SKILL_LINKS_DIR, name);
    const scaffold = async name => {
        const dir = path.join(root, name);
        await scaffoldProject(resolveDetails({
            ...PRESETS['local-web'].details, name: 'Meu App', outputDir: dir
        }));
        return dir;
    };

    it('create: each skill opens from the folder of Claude Code',
        async () => {
            const dir = await scaffold('create');
            const names = fs.readdirSync(path.join(dir, SKILLS_DIR)).sort();
            assert.deepEqual(
                fs.readdirSync(path.join(dir, SKILL_LINKS_DIR)).sort(), names
            );
            for (const name of names) {
                assert.equal(
                    fs.readlinkSync(linkOf(dir, name)),
                    `../../${SKILLS_DIR}/${name}`
                );
                assert.ok(fs.existsSync(
                    path.join(linkOf(dir, name), 'SKILL.md')
                ));
            }
        });

    it('update: links a skill of the project, and drops a dead link',
        async () => {
            const dir = await scaffold('update');
            const mine = path.join(dir, SKILLS_DIR, 'mine');
            fs.mkdirSync(mine);
            fs.writeFileSync(path.join(mine, 'SKILL.md'), 'mine\n');
            fs.rmSync(
                path.join(dir, SKILLS_DIR, 'fix-bug'), { recursive: true }
            );
            await updateProject(dir, { yes: true });
            assert.equal(
                fs.readFileSync(linkOf(dir, 'mine/SKILL.md'), 'utf8'), 'mine\n'
            );
            assert.ok(!fs.readdirSync(path.join(dir, SKILL_LINKS_DIR))
                .includes('fix-bug'));
        });

    it('what the project put there stays', () => {
        const dir = path.join(root, 'own');
        for (const at of [
            `${SKILLS_DIR}/a`, `${SKILL_LINKS_DIR}/a`, `${SKILL_LINKS_DIR}/b`
        ]) {
            fs.mkdirSync(path.join(dir, at), { recursive: true });
            fs.writeFileSync(path.join(dir, at, 'SKILL.md'), at);
        }
        fs.symlinkSync('../elsewhere', linkOf(dir, 'c'));
        linkSkills(dir);
        linkSkills(dir);
        for (const name of ['a', 'b']) {
            assert.equal(
                fs.readFileSync(linkOf(dir, `${name}/SKILL.md`), 'utf8'),
                `${SKILL_LINKS_DIR}/${name}`
            );
        }
        assert.equal(fs.readlinkSync(linkOf(dir, 'c')), '../elsewhere');
    });

    it('a folder that is one link to the skills is left alone', () => {
        const dir = path.join(root, 'whole');
        fs.mkdirSync(path.join(dir, SKILLS_DIR, 'a'), { recursive: true });
        fs.writeFileSync(path.join(dir, SKILLS_DIR, 'a/SKILL.md'), 'a');
        fs.mkdirSync(path.join(dir, '.claude'));
        fs.symlinkSync(
            `../${SKILLS_DIR}`, path.join(dir, SKILL_LINKS_DIR)
        );
        linkSkills(dir);
        assert.deepEqual(
            fs.readdirSync(path.join(dir, SKILLS_DIR)), ['a']
        );
    });
});

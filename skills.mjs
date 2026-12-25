import fs from 'node:fs';
import path from 'node:path';
import { dim, yellow } from './colors.mjs';

export const SKILLS_DIR = '.agents/skills';
export const SKILL_LINKS_DIR = '.claude/skills';

const targetOf = name => `../../${SKILLS_DIR}/${name}`;

function entriesOf(dir) {
    return fs.existsSync(dir)
        ? fs.readdirSync(dir, { withFileTypes: true })
        : [];
}

function isMissing(file) {
    return !fs.lstatSync(file, { throwIfNoEntry: false });
}

export function linkSkills(projectDir) {
    const skills = path.join(projectDir, SKILLS_DIR);
    const links = path.join(projectDir, SKILL_LINKS_DIR);
    const names = entriesOf(skills)
        .map(({ name }) => name)
        .filter(name => fs.existsSync(path.join(skills, name, 'SKILL.md')));

    for (const entry of entriesOf(links)) {
        const link = path.join(links, entry.name);
        if (entry.isSymbolicLink() && !names.includes(entry.name)
            && fs.readlinkSync(link) === targetOf(entry.name)) {
            fs.unlinkSync(link);
        }
    }

    const missing = names.filter(name => isMissing(path.join(links, name)));
    if (!missing.length) {
        return;
    }
    fs.mkdirSync(links, { recursive: true });
    try {
        for (const name of missing) {
            fs.symlinkSync(targetOf(name), path.join(links, name), 'dir');
        }
    } catch (err) {
        if (err.code !== 'EPERM' && err.code !== 'ENOTSUP') {
            throw err;
        }
        console.log(yellow(
            `  This disk takes no links, so ${SKILL_LINKS_DIR} was not made.`
        ));
        console.log(dim(
            `  Claude Code still finds the skills through AGENTS.md, in `
            + `${SKILLS_DIR}.`
        ));
    }
}

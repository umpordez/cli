import { findProject } from '../core/manifest.mjs';
import { eachApp, isOfNoApp } from '../core/project-apps.mjs';
import { startScript } from '../core/project-scripts.mjs';

export function runScript(name, args) {
    const projectDir = findProject('.');
    return !name || (projectDir && isOfNoApp(projectDir, args))
        ? startScript(name, args, projectDir, process.env)
        : eachApp(args, (rest, env) =>
            startScript(name, rest, projectDir, env));
}

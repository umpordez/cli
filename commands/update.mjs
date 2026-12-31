import { ADOPTED, readManifest } from '../core/manifest.mjs';
import { updateProject } from '../core/update/project-update.mjs';
import { runAdopt } from './adopt.mjs';

export async function runUpdate(projectDir, { yes }) {
    if (readManifest(projectDir)?.preset === ADOPTED) {
        await runAdopt([projectDir]);
        return;
    }
    await updateProject(projectDir, { yes });
}

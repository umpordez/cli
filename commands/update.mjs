import { ADOPTED, readManifest } from '../core/manifest.mjs';
import { syncProject } from '../core/sync/sync-project.mjs';
import { runAdopt } from './adopt.mjs';

export async function runUpdate(projectDir, { yes }) {
    if (readManifest(projectDir)?.preset === ADOPTED) {
        await runAdopt([projectDir]);
        return;
    }
    await syncProject(projectDir, { yes });
}

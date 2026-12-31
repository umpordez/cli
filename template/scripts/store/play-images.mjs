import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { NoAnswer, RETRIES, RETRY_WAIT } from './google.mjs';
import { fileSize } from './lib.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function countArrived({ edit, path }, expected) {
    const { images: there = [] } = await edit.get(path);
    if (there.length === expected || there.length === expected + 1) {
        return there.length;
    }
    await edit.delete(path);
    return 0;
}

async function uploadInOrder(set) {
    const { edit, path, files, name } = set;
    let at = 0;
    let failures = 0;
    while (at < files.length) {
        const what = `${name} ${at + 1}/${files.length}`;
        console.log(`  ${what}, ${fileSize(files[at].bytes.length)}`);
        try {
            await edit.upload(what, path, files[at]);
            at += 1;
        } catch (err) {
            failures += 1;
            if (!(err instanceof NoAnswer) || failures > RETRIES) {
                throw err;
            }
            console.log(`  ${err.message}\n  looking at what arrived, to go `
                + `on from there (${failures} of ${RETRIES})`);
            await sleep(failures * RETRY_WAIT);
            at = await countArrived(set, at);
        }
    }
    if (!failures) {
        return;
    }
    const { images: there = [] } = await edit.get(path);
    if (there.length !== files.length) {
        throw new Error(`${name}: Play has ${there.length} images and `
            + `${files.length} were sent. Run this again.`);
    }
}

export async function sendImages(set) {
    const { edit, path, files, name } = set;
    const { images: remote = [] } = await edit.get(path);
    const isSame = remote.length === files.length && files.every(
        ({ bytes }, i) => sha256(bytes) === remote[i].sha256
    );
    if (isSame) {
        console.log(`  ${name}: ${files.length} already the same on Play, `
            + 'skipped');
        return `${files.length} (the same)`;
    }
    await edit.delete(path);
    await uploadInOrder(set);
    return remote.length
        ? `${files.length} (in place of ${remote.length})`
        : files.length;
}

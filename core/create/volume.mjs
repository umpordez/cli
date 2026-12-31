import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import inquirer from 'inquirer';
import { dim, red } from '../terminal.mjs';

const NON_NATIVE_FS = new Set([
    'exfat', 'msdos', 'fat32', 'vfat',
    'ntfs', 'ntfs-3g', 'fuseblk',
    'smbfs', 'cifs', 'nfs', 'afpfs', 'webdav'
]);

function closestFolder(target) {
    let dir = path.resolve(target);
    while (dir !== path.dirname(dir) && !fs.existsSync(dir)) {
        dir = path.dirname(dir);
    }
    return dir;
}

function isInside(dir, mountPoint) {
    return dir === mountPoint
        || dir.startsWith(mountPoint.endsWith('/')
            ? mountPoint
            : `${mountPoint}/`);
}

function volumeOf(target) {
    if (process.platform !== 'darwin') {
        return null;
    }
    const { status, stdout } = spawnSync('mount', { encoding: 'utf8' });
    if (status !== 0) {
        return null;
    }
    const dir = closestFolder(target);
    const [closest] = stdout.split('\n')
        .map(line => line.match(/ on (.+?) \(([^,)]+)/))
        .filter(Boolean)
        .map(([, mountPoint, type]) => ({
            mountPoint, fsType: type.trim().toLowerCase()
        }))
        .filter(({ mountPoint }) => isInside(dir, mountPoint))
        .sort((a, b) => b.mountPoint.length - a.mountPoint.length);
    return closest ?? null;
}

function sayWhatBreaks({ mountPoint, fsType }) {
    console.log('');
    console.log(red.bold(`  ⚠  ${mountPoint} is a ${fsType} volume.`));
    console.log(dim(
        '     macOS can\'t store extended attributes or symlinks there,\n'
        + '     so it scatters AppleDouble `._*` files next to everything\n'
        + '     npm installs. `expo prebuild` then fails when CocoaPods\n'
        + '     tries to parse a `._Foo.podspec`, and node_modules\n'
        + '     symlinks break.\n\n'
        + '     Recommended: generate on your internal drive (e.g. ~/dev),\n'
        + '     an APFS / Mac OS Extended volume.'
    ));
    console.log('');
}

export async function confirmVolume(outputDir, yes) {
    const volume = volumeOf(outputDir);
    if (!volume || !NON_NATIVE_FS.has(volume.fsType)) {
        return true;
    }
    sayWhatBreaks(volume);
    if (yes) {
        return true;
    }
    const { proceed } = await inquirer.prompt([{
        type: 'confirm',
        name: 'proceed',
        message: `Generate on the ${volume.fsType} volume anyway?`,
        default: false
    }]);
    return proceed;
}

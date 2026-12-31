import { dim, green } from '../terminal.mjs';
import { hashOf } from '../project-files.mjs';
import { brandFiles, generateBrand } from '../../brand/brand.mjs';

function hashesOf(projectDir, rels) {
    return Object.fromEntries(
        rels.map(rel => [rel, hashOf(projectDir, rel)])
    );
}

function sortByOwner(projectDir, details, recorded) {
    const now = hashesOf(projectDir, brandFiles(details));
    const files = Object.keys(now);
    return {
        missing: files.filter(rel => !now[rel]),
        ours: files.filter(rel => now[rel] && now[rel] === recorded[rel]),
        theirs: files.filter(rel => now[rel] && now[rel] !== recorded[rel])
    };
}

export async function drawBrandFiles(
    projectDir, details, recorded = {}, redraw = 'missing'
) {
    const { missing, ours, theirs } = sortByOwner(
        projectDir, details, recorded
    );
    const wanted = {
        missing,
        ours: brandFiles(details).filter(rel => !theirs.includes(rel)),
        all: brandFiles(details)
    }[redraw];
    const left = redraw === 'all' ? [] : theirs;
    const before = hashesOf(projectDir, wanted);
    if (wanted.length) {
        console.log(green('  ↺') + ' drawing the brand '
            + dim(`(${wanted.length} files)`));
        await generateBrand({
            projectDir, details, only: wanted, handMade: left
        });
    }
    const fresh = hashesOf(projectDir, wanted);
    return {
        fresh,
        hashes: {
            ...Object.fromEntries(ours.map(rel => [rel, recorded[rel]])),
            ...fresh
        },
        changed: wanted.filter(rel => fresh[rel] !== before[rel]),
        left
    };
}

import fs from 'node:fs';
import path from 'node:path';
import { askOverride } from './ask-override.mjs';
import { cyan, dim, green, red, stop } from '../terminal.mjs';
import { STORE_DOC } from '../components.mjs';
import { ProjectImports } from './imports.mjs';
import {
    detailsFromManifest, kitVersion, readManifest, writeManifest
} from '../manifest.mjs';
import { BASE_MODEL_WAS, applyMoves, isMcpAlone, movesFor } from './moves.mjs';
import {
    hashOf, pruneEmptyDirs, sha256, writeProjectFile
} from '../project-files.mjs';
import { RenamedImports } from './renamed-imports.mjs';
import { renderTemplate } from '../render.mjs';
import { sayNotices } from './notices.mjs';
import { brandFiles } from '../../brand/brand.mjs';
import { drawBrandFiles } from './redraw-brand.mjs';

const NEVER_OVERWRITE = new Set([
    'server/.env',
    'ui/site/.env',
    'mcp/.env',
    'mcp/package-lock.json',
    'package-lock.json',
    'server/package-lock.json',
    'ui/admin/package-lock.json',
    'ui/site/package-lock.json'
]);

const FILLED_IN_BY_THE_PROJECT = new Set([
    'CHANGELOG.md', 'ROADMAP.md', STORE_DOC
]);

class ProjectSync {
    newHashes = {};
    added = 0;
    updated = 0;
    skipped = 0;
    kept = [];
    removed = [];
    dropped = [];
    importers = [];

    constructor(projectDir, manifest, opts) {
        this.projectDir = projectDir;
        this.manifest = manifest;
        this.opts = opts;
        this.acceptAll = !!opts.yes;
        this.details = opts.details ?? detailsFromManifest(manifest);
        this.had = manifest.files;
        this.oldHashes = { ...manifest.files };
    }

    async run() {
        this.sayStart();
        this.template = await renderTemplate(this.details);
        const moves = movesFor(this.details);
        this.moved = await applyMoves(
            this.projectDir, this.oldHashes, this.template, moves
        );
        for (const [rel, theirs] of this.template) {
            await this.updateFile(rel, theirs);
        }
        const leftovers = this.findLeftovers();
        this.renamedImports = new RenamedImports({
            ...this,
            moved: Object.fromEntries(
                this.moved.map(rel => [rel, moves[rel]])
            )
        });
        await this.renamedImports.run();
        await this.dropLeftovers(leftovers);
        await this.moveMcpEnv();
        sayNotices(this);

        this.brand = await drawBrandFiles(
            this.projectDir, this.details, this.manifest.brand,
            this.opts.redraw
        );
        await this.saveManifest();
        this.sayDone();
        const { kept, removed, dropped, importers, brand } = this;
        return { kept, removed, dropped, importers, brand };
    }

    async updateFile(rel, theirs) {
        const abs = path.join(this.projectDir, rel);
        const isHere = fs.existsSync(abs);
        const oldHash = this.oldHashes[rel];
        const newHash = sha256(theirs);
        this.newHashes[rel] = newHash;

        if (NEVER_OVERWRITE.has(rel)) {
            if (!isHere) {
                await this.add(rel, theirs, 'seed');
            }
            return;
        }
        if (!isHere && oldHash) {
            console.log(dim(`  = ${rel} (deleted by you, kept out)`));
            this.skipped++;
            return;
        }
        if (!isHere) {
            await this.add(rel, theirs, 'new');
            return;
        }

        const mine = await fs.promises.readFile(abs);
        const myHash = sha256(mine);
        if (myHash === newHash) {
            this.skipped++;
            return;
        }
        if (myHash === oldHash) {
            await this.replace(rel, theirs, 'auto');
            return;
        }
        if (oldHash === newHash || FILLED_IN_BY_THE_PROJECT.has(rel)) {
            this.skipped++;
            return;
        }
        if (await this.canOverride(rel, mine, theirs)) {
            await this.replace(rel, theirs, 'override');
            return;
        }
        this.keep(rel);
    }

    async canOverride(rel, mine, theirs) {
        const isOurs = !!this.oldHashes[rel];
        if (this.opts.keepEdited) {
            return false;
        }
        if (this.acceptAll) {
            return isOurs;
        }
        const { override, all } = await askOverride(
            rel, mine, theirs,
            isOurs ? 'user-edited' : 'not created by umpordez'
        );
        this.acceptAll = all;
        return override;
    }

    async add(rel, content, why) {
        await writeProjectFile(this.projectDir, rel, content);
        console.log(green('  +') + ` ${rel} ` + dim(`(${why})`));
        this.added++;
    }

    async replace(rel, content, why) {
        await writeProjectFile(this.projectDir, rel, content);
        console.log(green('  ↑') + ` ${rel} ` + dim(`(${why})`));
        this.updated++;
    }

    keep(rel) {
        console.log(dim('  =') + ` ${rel} ` + dim('(kept user)'));
        this.kept.push(rel);
        this.skipped++;
    }

    findLeftovers() {
        const drawn = brandFiles(this.details);
        const leftovers = Object.keys(this.oldHashes).filter(rel =>
            !this.template.has(rel) && hashOf(this.projectDir, rel));
        for (const rel of leftovers.filter(rel => drawn.includes(rel))) {
            this.newHashes[rel] = this.oldHashes[rel];
        }

        const candidates = leftovers.filter(rel => !drawn.includes(rel));
        const untouched = candidates.filter(rel =>
            hashOf(this.projectDir, rel) === this.oldHashes[rel]);
        const edited = candidates.filter(rel => !untouched.includes(rel));
        return { untouched, edited };
    }

    async dropLeftovers({ untouched, edited }) {
        const imports = new ProjectImports(this.projectDir);
        const needed = imports.stillNeeded(untouched);
        this.removed = untouched.filter(rel => !needed.includes(rel));
        this.dropped = [...edited, ...needed];
        if (this.moved.includes(BASE_MODEL_WAS)) {
            this.importers = imports.importersOf(BASE_MODEL_WAS);
        }

        for (const rel of this.removed) {
            await fs.promises.rm(path.join(this.projectDir, rel));
            console.log(red('  −') + ` ${rel} ` + dim('(removed)'));
        }
        for (const rel of this.dropped) {
            console.log(dim('  =') + ` ${rel} `
                + dim('(kept; template dropped)'));
        }
        await pruneEmptyDirs(
            this.projectDir, [...this.moved, ...this.removed]
        );
    }

    async moveMcpEnv() {
        if (!this.had['mcp/package.json'] || !isMcpAlone(this.details)) {
            return;
        }
        const [from, to] = ['mcp/.env', 'server/.env']
            .map(rel => path.join(this.projectDir, rel));
        if (!fs.existsSync(from) || fs.existsSync(to)) {
            return;
        }
        await fs.promises.mkdir(path.dirname(to), { recursive: true });
        await fs.promises.rename(from, to);
        console.log(cyan('  →') + ' mcp/.env → server/.env');
        await pruneEmptyDirs(this.projectDir, ['mcp/.env']);
    }

    async saveManifest() {
        await writeManifest(this.projectDir, {
            templateVersion: kitVersion(),
            generatedAt: this.manifest.generatedAt,
            updatedAt: new Date().toISOString(),
            preset: this.opts.preset ?? this.manifest.preset,
            details: this.details,
            files: { ...this.newHashes, ...this.brand.fresh },
            brand: this.brand.hashes
        });
    }

    sayStart() {
        console.log('');
        console.log(green('  Updating ') + cyan(this.projectDir));
        console.log(dim(
            `  manifest: ${this.manifest.templateVersion ?? '?'} `
            + `→ template: ${kitVersion()}`
        ));
        console.log('');
    }

    sayDone() {
        console.log('');
        console.log(green('  Update complete.'));
        console.log(dim(
            `  added=${this.added} updated=${this.updated} `
            + `skipped=${this.skipped} asked=${this.kept.length} `
            + `removed=${this.removed.length} moved=${this.moved.length}`
        ));
        console.log('');
    }
}

export async function syncProject(dir, opts = {}) {
    const projectDir = path.resolve(dir);
    if (!fs.existsSync(projectDir)) {
        stop(`Path not found: ${projectDir}`);
    }
    const manifest = readManifest(projectDir);
    if (!manifest) {
        stop(
            `No .umpordez/manifest.json in ${projectDir}.`,
            'Update needs the manifest written at scaffold time '
            + 'to know which files\n  are user-edited vs untouched. '
            + 'If this project predates the manifest,\n  '
            + 'the safest path is to scaffold a fresh project + '
            + 'merge by hand.'
        );
    }
    if (!manifest.details || !manifest.files) {
        stop('Manifest is missing required fields.');
    }
    return new ProjectSync(projectDir, manifest, opts).run();
}

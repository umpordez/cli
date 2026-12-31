import { BasePiece } from './base-piece.mjs';

export class SitePiece extends BasePiece {
    name = 'Site UI';
    compiledFolder = 'build';

    copyCompiled() {
        super.copyCompiled();
        this.copyFromSource(
            ['views', 'public', 'package.json', 'package-lock.json']
        );
    }
}

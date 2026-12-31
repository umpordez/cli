import { BasePiece } from './base-piece.mjs';
import { readPackage } from './project-pieces.mjs';

export class PackagePiece extends BasePiece {
    name = 'Server';

    compile() {
        this.run('npm run build');
    }

    copyCompiled() {
        this.copyFromSource([
            ...readPackage(this.sourceDir).files,
            'package.json', 'package-lock.json'
        ]);
    }
}

import os from 'node:os';
import path from 'node:path';

export function stateDir(name: string): string {
    return path.join(
        process.env.XDG_CONFIG_HOME
            || (process.platform === 'win32' && process.env.APPDATA)
            || path.join(os.homedir(), '.config'),
        name
    );
}

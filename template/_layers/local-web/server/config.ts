import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';

// Everything else is in the database. This is how to get to it.
const config = z.object({ db: z.string().optional() });

export type Config = z.infer<typeof config>;

/** A file of {{PROJECT_SLUG}} in the home of the person. */
export function fileFor(name: string): string {
    const home = process.env.XDG_CONFIG_HOME
        || (process.platform === 'win32' && process.env.APPDATA)
        || path.join(os.homedir(), '.config');
    return path.join(home, '{{PROJECT_SLUG}}', name);
}

/** Only this user reads what is written here. */
export function writeFileFor(name: string, text: string): string {
    const file = fileFor(name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text, { mode: 0o600 });
    return file;
}

export function readConfig(): Config {
    const file = fileFor('config.json');
    if (!fs.existsSync(file)) {
        return {};
    }
    try {
        return config.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch (err) {
        throw new Error(`${file} cannot be read. Fix it or delete it.`, {
            cause: err
        });
    }
}

/** The address may have a password: see writeFileFor(). */
export function saveConfig(changes: Config): string {
    const next = { ...readConfig(), ...changes };
    return writeFileFor(
        'config.json', `${JSON.stringify(next, null, 4)}\n`
    );
}

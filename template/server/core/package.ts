import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import dirname from '#root/dirname.js';

export const { name: PACKAGE, version: VERSION } = z.object({
    name: z.string(),
    version: z.string()
}).parse(JSON.parse(
    fs.readFileSync(path.join(dirname, 'package.json'), 'utf8')
));

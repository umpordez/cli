import type { Config } from './config.js';
import { explain } from './errors.js';
import { Mcp } from './protocol/server.js';
import { makeRegistry } from './registry.js';
import { VERSION } from './root.js';

export const NAME = '{{PROJECT_SLUG}}';

export function makeMcp(config: Config): Mcp {
    return new Mcp({
        name: NAME,
        version: VERSION,
        explain,
        ...makeRegistry(config)
    });
}

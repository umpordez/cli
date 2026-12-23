import type { Extra } from './extra.js';
import { worker } from './apps/worker/extra.js';

export const EXTRAS: Extra[] = [worker];

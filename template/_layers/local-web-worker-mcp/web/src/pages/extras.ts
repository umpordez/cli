import { Activity, Plug } from 'lucide-react';
import McpPage from '@/mcp/page';
import WorkerPage from '@/worker/page';

// The pages of the pieces this project has, after the ones of app.tsx.
// `umpordez add` writes this file.
export const EXTRA_PAGES = [
    { path: '/worker', label: 'worker.title', icon: Activity, Page: WorkerPage },
    { path: '/mcp', label: 'mcp.title', icon: Plug, Page: McpPage }
] as const;

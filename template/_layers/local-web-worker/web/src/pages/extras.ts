import { Activity } from 'lucide-react';
import WorkerPage from '@/worker/page';

// The pages of the pieces this project has, after the ones of app.tsx.
// `umpordez add` writes this file.
export const EXTRA_PAGES = [
    { path: '/worker', label: 'worker.title', icon: Activity, Page: WorkerPage }
] as const;

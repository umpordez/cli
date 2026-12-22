import { Activity } from 'lucide-react';
import WorkerPage from '@/worker/page';

export const EXTRA_PAGES = [
    { path: '/worker', label: 'worker.title', icon: Activity, Page: WorkerPage }
] as const;

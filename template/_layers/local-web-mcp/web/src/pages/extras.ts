import { Plug } from 'lucide-react';
import McpPage from '@/mcp/page';

export const EXTRA_PAGES = [
    { path: '/mcp', label: 'mcp.title', icon: Plug, Page: McpPage }
] as const;

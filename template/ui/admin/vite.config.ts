import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

const REACT = /node_modules\/(react|react-dom|react-router|scheduler)\//;

export default defineConfig({
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: {
            '@': path.resolve(import.meta.dirname, './src')
        }
    },
    build: {
        rolldownOptions: {
            output: {
                // React changes a few times a year, the app every day:
                // in its own file, browsers keep it across deploys.
                codeSplitting: {
                    groups: [{
                        name: 'react',
                        test: REACT
                    }]
                }
            }
        }
    },
    server: {
        port: {{ADMIN_UI_PORT}}
    }
});

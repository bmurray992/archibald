import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
    plugins: [react()],
    // Ensure built assets resolve correctly when served at /archivist
    base: '/archivist/',
    server: {
        port: 5173
    }
});

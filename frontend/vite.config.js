import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    ssr: { noExternal: ['react-router-dom', 'react-router'], resolve: { conditions: ['module'] } },
    server: {
        port: 3000,
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:5050',
                changeOrigin: true,
                secure: false,
            },
        },
    },
});

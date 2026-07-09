import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // When running the frontend with `npm run dev` and the serverless API
    // with `vercel dev --listen 3000` in a second terminal, /api requests
    // are proxied to the Vercel dev server. When using `vercel dev` alone,
    // this proxy is simply not used.
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});

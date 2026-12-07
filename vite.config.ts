import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const webPort = Number(process.env.WEB_PORT ?? 5173);
const serverPort = Number(process.env.PORT ?? 8787);
const target = `http://127.0.0.1:${serverPort}`;

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
  },
  server: {
    port: webPort,
    strictPort: true,
    // HOST=0.0.0.0 lets a phone on the home network open the dev server.
    host: process.env.HOST ?? 'localhost',
    // With VITE_API=http the client calls the real server (pnpm dev runs both).
    proxy: {
      '/api': { target },
      '/photos': { target },
      '/calendar': { target },
    },
  },
});

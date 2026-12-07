import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const webPort = Number(process.env.WEB_PORT ?? 5173);
const serverPort = Number(process.env.PORT ?? 8787);
const target = `http://127.0.0.1:${serverPort}`;

// The build, kept on every event the page reports to the usage log (design
// section 5): the git commit it was made from, handed in when the image is
// built (deploy/README.md), and `dev` otherwise.
const appVersion = /^[A-Za-z0-9._-]{1,40}$/.test(process.env.APP_VERSION?.trim() ?? '')
  ? process.env.APP_VERSION!.trim()
  : 'dev';

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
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

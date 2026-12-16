import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const web = at('.');
const rules = at('../shared/rules');

// The site calls /api and /uploads on its own origin; Vite forwards them to the API.
// The Host header is kept (no changeOrigin), so image URLs the API returns point back
// at this site and also work from other devices on the network.
const apiTarget = process.env.API_PROXY_TARGET || 'http://localhost:4000';
const apiProxy = {
  '/api': { target: apiTarget, xfwd: true },
  '/uploads': { target: apiTarget },
};

export default defineConfig({
  // The app's folder holds its index.html, public/ and optional .env.
  root: at('./src/client'),
  // Lives at /client/ (also when opened through the admin address on port 5173).
  base: '/client/',
  // Each app keeps its own pre-bundled packages (both may run at once).
  cacheDir: at('./node_modules/.vite/client'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@ui': at('./src/shared/ui'),
      '@engine': at('./src/shared/engine'),
      '@rules': rules,
    },
  },
  // Usually opened through the admin address: http://<this-PC-IP>:5173/client/stories
  // (also works directly on http://<this-PC-IP>:5175/client/stories)
  // fs.allow: all of web/ (shared code, node_modules) and the root shared/rules.
  server: { port: 5175, strictPort: true, host: true, fs: { allow: [web, rules] }, proxy: apiProxy },
  preview: { port: 4175, host: true, proxy: apiProxy },
  build: { outDir: at('./dist/client'), emptyOutDir: true, chunkSizeWarningLimit: 900 },
});

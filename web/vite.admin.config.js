import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const web = at('.');
const rules = at('../shared/rules');

// One address for everything (port 5173):
//   /admin/...   this dashboard
//   /client/...  the public client site (its own Vite server on 5175, forwarded here)
//   /api, /uploads → the API server
// The Host header is kept (no changeOrigin) so image URLs the API builds point back at
// this address, which also makes them work from other devices on the network.
// (scripts/dev-web.mjs runs both apps on 5173 without these proxies.)
const apiTarget = process.env.API_PROXY_TARGET || 'http://localhost:4000';
const clientTarget = process.env.CLIENT_PROXY_TARGET || 'http://localhost:5175';
const proxy = {
  '/api': { target: apiTarget, xfwd: true },
  '/uploads': { target: apiTarget },
};
const devProxy = {
  ...proxy,
  '/client': { target: clientTarget, ws: true }, // ws: the client's hot reload
};

const SKIP = /^\/(admin|client|api|uploads|@|node_modules|src)(\/|$)/;

/** "/" → /admin/, and old dashboard links like /stories → /admin/stories. */
function legacyRedirects() {
  const handler = (req, res, next) => {
    const url = req.url || '/';
    const path = url.split('?')[0];
    const isPage = req.method === 'GET' && (req.headers.accept || '').includes('text/html');
    if (isPage && !SKIP.test(path)) {
      res.statusCode = 302;
      res.setHeader('Location', path === '/' ? '/admin/' : `/admin${url}`);
      res.end();
      return;
    }
    next();
  };
  return {
    name: 'legacy-redirects',
    configureServer: (server) => { server.middlewares.use(handler); },
    configurePreviewServer: (server) => { server.middlewares.use(handler); },
  };
}

export default defineConfig({
  // The app's folder holds its index.html, public/ and optional .env.
  root: at('./src/admin'),
  base: '/admin/',
  // Each app keeps its own pre-bundled packages (both may run at once).
  cacheDir: at('./node_modules/.vite/admin'),
  plugins: [react(), tailwindcss(), legacyRedirects()],
  resolve: {
    alias: {
      '@ui': at('./src/shared/ui'),
      '@engine': at('./src/shared/engine'),
      '@rules': rules,
    },
  },
  // host: true → also reachable from other devices on your network (http://<this-PC-IP>:5173)
  // fs.allow: all of web/ (shared code, node_modules) and the root shared/rules.
  server: { port: 5173, strictPort: true, host: true, fs: { allow: [web, rules] }, proxy: devProxy },
  preview: { port: 4173, host: true, proxy },
  build: { outDir: at('./dist/admin'), emptyOutDir: true, chunkSizeWarningLimit: 900 },
});

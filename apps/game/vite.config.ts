import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Build stamp. Injected into the client bundle AND written to dist/version.json.
 *
 * Why: players kept getting stuck on a CACHED OLD bundle (the classic symptom —
 * "I pasted the invite code and pressed join but nothing happened"), because the
 * freshly deployed fixes lived in files their browser never re-downloaded. With
 * the stamp the running client can ask its host for version.json on boot and
 * refresh itself once when a newer build ships.
 */
const APP_BUILD = Date.now();

function appVersionPlugin(): Plugin {
  return {
    name: 'evernest-app-version',
    closeBundle() {
      try {
        const outDir = fileURLToPath(new URL('./dist', import.meta.url));
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, 'version.json'), JSON.stringify({ build: APP_BUILD }));
      } catch {
        /* best effort — the guard simply stays quiet if the file is missing */
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), appVersionPlugin()],
  define: {
    __APP_BUILD__: JSON.stringify(APP_BUILD),
  },
  root: '.',
  publicDir: 'public',
  resolve: {
    alias: {
      // Bundle the workspace package straight from source so builds work
      // without npm workspace symlinks (e.g. Vercel Root Directory installs).
      '@evernest/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: 0,
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
});

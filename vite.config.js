import { defineConfig } from 'vite';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const version = process.env.VITE_APP_VERSION || process.env.GITHUB_SHA || 'local-build';
function pwaBuildMetadata() {
  return {
    name: 'endless-trophy-pwa-metadata',
    closeBundle() {
      const out = resolve('dist');
      const files = [];
      const visit = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name);
          if (entry.isDirectory()) visit(full);
          else if (relative(out, full).replaceAll('\\', '/') !== 'sw.js')
            files.push(`./${relative(out, full).replaceAll('\\', '/')}`);
        }
      };
      visit(out);
      writeFileSync(
        join(out, 'precache-manifest.json'),
        JSON.stringify({ version, assets: ['./', ...files] }),
      );
      const sw = join(out, 'sw.js');
      writeFileSync(sw, readFileSync(sw, 'utf8').replace('__BUILD_SHA__', version));
      const htmlPath = join(out, 'index.html');
      writeFileSync(htmlPath, readFileSync(htmlPath, 'utf8').replaceAll('__APP_VERSION__', version));
    },
  };
}

export default defineConfig({
  base: '/endless_trophy/',
  server: { port: 5174 },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [pwaBuildMetadata()],
});

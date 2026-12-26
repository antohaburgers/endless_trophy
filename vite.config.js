import { parseFile } from 'music-metadata';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { defineConfig } from 'vite';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const version = process.env.VITE_APP_VERSION || process.env.GITHUB_SHA || 'local-build';
function pwaBuildMetadata() {
  return {
    name: 'endless-trophy-pwa-metadata',
    async writeBundle() {
      const out = resolve('dist');
      writeFileSync(join(out,'threejs-biomes-license.txt'),
        'Adapted numeric terrain routines from AskAlice/threejs-worldgen (625146fb).\n\n' +
        readFileSync('LICENSES/threejs-biomes.txt','utf8'));
      const tracks = [];
      const musicDir = join(out, 'music');
      mkdirSync(musicDir, { recursive: true });
      for (const name of readdirSync(musicDir).sort()) {
        if (!/\.mp3$/i.test(name)) continue;
        const path = join(out, 'music', name);
        const hash = createHash('sha256');
        for await (const chunk of createReadStream(path)) hash.update(chunk);
        const { common } = await parseFile(path, { skipCovers: true }).catch(() => ({ common: {} }));
        tracks.push({
          title: [common.artist, common.title || name.slice(0, -4)].filter(Boolean).join(' — '),
          src: 'music/' + encodeURIComponent(name) + '?v=' + hash.digest('hex').slice(0, 16),
        });
      }
      writeFileSync(join(out, 'tracks.json'), JSON.stringify(tracks));
      // Keep relative imports inside the standalone AudioWorklet intact.
      const lab = 'engine-sound-lab';
      mkdirSync(join(out, lab), { recursive: true });
      for (const file of ['index.html', 'style.css', 'app.mjs', 'engine.mjs', 'presets.mjs', 'worklet.mjs', 'synth.mjs']) {
        copyFileSync(join(lab, file), join(out, lab, file));
      }
      const files = [];
      const visit = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name);
          if (entry.name === 'music') continue;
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
  build: { rollupOptions: { input: ['index.html', 'route-lab.html', 'environment-lab.html'] }, target: 'es2022', chunkSizeWarningLimit: 4000 },
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [pwaBuildMetadata()],
});

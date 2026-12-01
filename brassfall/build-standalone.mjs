import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));

const result = await esbuild.build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: false,
  write: false,
  logLevel: 'warning',
  alias: { three: path.join(root, 'vendor/three/three.module.js') },
  plugins: [{
    name: 'three-addons',
    setup(build) {
      build.onResolve({ filter: /^three\/addons\/.+$/ }, (args) => ({
        path: path.join(root, 'vendor/three', args.path.slice('three/'.length)),
      }));
    },
  }],
});

const js = result.outputFiles[0].text.replaceAll('</script', '<\\/script');

const MIME = {
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
};

const assets = {};
(function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p);
    else {
      const ext = path.extname(f.name).toLowerCase();
      const rel = path.relative(root, p).split(path.sep).join('/');
      const b = fs.readFileSync(p);
      assets[rel] = `data:${MIME[ext] || 'application/octet-stream'};base64,${b.toString('base64')}`;
    }
  }
})(path.join(root, 'assets'));

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, '');
html = html.replace(
  '<script type="module" src="./src/main.js"></script>',
  `<script>window.__ASSETS__ = ${JSON.stringify(assets)};</script>\n<script type="module">\n${js}\n</script>`
);

if (html.includes('src="./src/main.js"')) {
  console.error('ERREUR : injection du bundle impossible');
  process.exit(1);
}

const out = path.join(root, 'brassfall-standalone.html');
fs.writeFileSync(out, html);
console.log('OK →', out, (fs.statSync(out).size / 1048576).toFixed(1) + ' MB');

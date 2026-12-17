import { readFile, writeFile, readdir, stat, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { buildZip } from './lib/zip.mjs';

const root = process.cwd();
const dist = path.join(root, 'dist');

async function collect(dir, base = '') {
  const out = [];
  for (const name of await readdir(dir)) {
    const full = path.join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    const s = await stat(full);
    if (s.isDirectory()) out.push(...await collect(full, rel));
    else out.push({ rel, full });
  }
  return out;
}

const version = JSON.parse(await readFile(path.join(root, 'src/manifest.json'), 'utf8')).version;
await mkdir(path.join(root, 'release'), { recursive: true });

async function pack(label, srcDir, transformManifest) {
  const files = await collect(srcDir);
  const entries = [];
  for (const f of files) {
    let data = await readFile(f.full);
    if (f.rel === 'manifest.json' && transformManifest) {
      const m = JSON.parse(data.toString('utf8'));
      transformManifest(m);
      data = Buffer.from(JSON.stringify(m, null, 2), 'utf8');
    }
    entries.push({ name: f.rel, data });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  const zip = buildZip(entries);
  const file = path.join(root, 'release', `extract-${version}-${label}.zip`);
  await writeFile(file, zip);
  console.log(`${label.padEnd(8)} ${(zip.length / 1024).toFixed(0).padStart(4)} KB  ${entries.length} files  ->  ${file}`);
  return file;
}

// Chrome 用内嵌 key 固定扩展 ID；Edge / Opera 用自己的签名，去掉 key 避免歧义
await pack('chrome', dist, null);
await pack('edge', dist, (m) => {
  delete m.key;
});

// Opera：未压缩产物 + 自带 MIT LICENSE（Opera 拒绝压缩代码，且不选许可证
// 会默认落到 CC BY-NC-ND，禁止商业使用）
const operaDist = path.join(root, 'dist-opera');
if (existsSync(operaDist)) {
  await pack('opera', operaDist, (m) => {
    delete m.key;
  });
} else {
  console.log('opera   skipped  (run: node build.mjs --out=dist-opera --no-minify)');
}

// Firefox 用独立产物：sidebar_action、background scripts、无 sidePanel
const worldFirefox = path.join(root, 'dist-firefox');
if (existsSync(worldFirefox)) {
  await pack('firefox', worldFirefox, null);
} else {
  console.log('firefox  skipped  (run: npm run build:firefox)');
}

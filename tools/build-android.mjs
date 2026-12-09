#!/usr/bin/env node
/**
 * 把 Web 运行文件同步到 android/assets/www/
 *   node tools/build-android.mjs
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEST = path.join(ROOT, 'android', 'assets', 'www');
const INCLUDE = ['index.html', 'three.min.js', 'assets', 'src'];

async function copyDir(from, to) {
  await fsp.mkdir(to, { recursive: true });
  for (const entry of await fsp.readdir(from, { withFileTypes: true })) {
    if (entry.name === '.DS_Store' || entry.name === '.gitkeep') continue;
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) await copyDir(src, dst);
    else if (entry.isFile()) await fsp.copyFile(src, dst);
  }
}

await fsp.rm(DEST, { recursive: true, force: true });
await fsp.mkdir(DEST, { recursive: true });

let files = 0, bytes = 0;
for (const item of INCLUDE) {
  const src = path.join(ROOT, item);
  if (!fs.existsSync(src)) {
    console.warn(`  ! 跳过（不存在）: ${item}`);
    continue;
  }
  const dst = path.join(DEST, item);
  const st = await fsp.stat(src);
  if (st.isDirectory()) {
    await copyDir(src, dst);
    const walk = async (d) => {
      for (const e of await fsp.readdir(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) await walk(p);
        else { files += 1; bytes += (await fsp.stat(p)).size; }
      }
    };
    await walk(src);
  } else {
    await fsp.copyFile(src, dst);
    files += 1; bytes += st.size;
  }
}
console.log(`  同步完成：${files} 个文件，${(bytes / 1048576).toFixed(1)} MB → android/assets/www/`);
if (!fs.existsSync(path.join(DEST, 'index.html'))) {
  console.error('  ✗ index.html 未同步');
  process.exit(1);
}

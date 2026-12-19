import fs from 'node:fs';
import vm from 'node:vm';

const file = process.argv[2] || 'index.html';
const html = fs.readFileSync(file, 'utf8');
const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
let checked = 0;
for (let i = 0; i < tags.length; i++) {
  const attrs = tags[i][1] || '';
  const source = (tags[i][2] || '').trim();
  if (/\bsrc\s*=/.test(attrs) || !source) continue;
  new vm.Script(source, { filename: file + ':inline-script-' + (i + 1) });
  checked++;
}
if (!checked) throw new Error('No inline scripts found in ' + file);
process.stdout.write('Validated ' + checked + ' inline script block(s) in ' + file + '\n');

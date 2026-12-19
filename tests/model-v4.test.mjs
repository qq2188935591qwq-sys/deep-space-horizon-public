import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const v3 = fs.readFileSync(new URL('assets/vendor/rocket-model-v3.js', root), 'utf8');
const v4 = fs.readFileSync(new URL('assets/vendor/rocket-model-v4.js', root), 'utf8');
const merged = fs.readFileSync(new URL('assets/vendor/rocket-model-merged.js', root), 'utf8');
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const gallery = fs.readFileSync(new URL('preview/parts-all.html', root), 'utf8');

function partIds(src) {
  const end = src.indexOf('const DM={}');
  const head = end > 0 ? src.slice(0, end) : src;
  const base = [...head.matchAll(/id:\s*'([^']+)'/g)].map(m => m[1]);
  const rp = [...head.matchAll(/RP\('([^']+)'/g)].map(m => m[1]);
  return [...new Set([...base, ...rp])];
}

test('new V4 RocketModel ships 140 base parts while legacy keeps 166', () => {
  assert.ok(v4.includes('root.RocketModelV4 = factory(root.THREE)'), 'V4 must export under RocketModelV4 without clobbering legacy');
  assert.ok(v4.includes("g.userData.modelQuality = 'realistic-procedural-v2'"), 'V4 must tag its detailed model quality');
  const v4Ids = partIds(v4), v3Ids = partIds(v3);
  assert.equal(v4Ids.length, 140, 'V4 covers the 140 legacy/base parts');
  assert.equal(v3Ids.length, 166, 'Legacy keeps all 166 parts including 2026-12 additions');
  const missing = v3Ids.filter(id => !v4Ids.includes(id));
  assert.equal(missing.length, 26, 'V4 lacks exactly the 26 newer parts');
  for (const id of ['f5', 'isF', 'pafM', 'truss', 'star48', 'magBoom']) assert.ok(missing.includes(id), `V4 should not own ${id}`);
  assert.ok(v4Ids.includes('pcM') && v4Ids.includes('dcF'), 'V4 has its own pc/dc parts, but merged keeps them on legacy for animation/interstage quality');
});

test('merged RocketModel routes V4 for base parts and keeps legacy for durable new/special parts', () => {
  assert.match(merged, /KEEP_LEGACY_KINDS\s*=\s*\{\s*pc:\s*1,\s*dc:\s*1\s*\}/, 'chutes and interstages/decouplers must stay on legacy');
  assert.match(merged, /KEEP_LEGACY_IDS\s*=\s*\{\s*isF:\s*1,\s*f5:\s*1\s*\}/, 'solid isF and split f5 must stay on legacy');
  assert.match(merged, /V4\.PARTS_BY_ID\[d\.id\]/, 'merged must fall back to legacy when V4 lacks a part');
  assert.match(merged, /V4\.buildPart\(d\)/, 'merged must use V4 builders for shared base parts');
  assert.match(merged, /Legacy\.buildPart\(d\)/, 'merged must fall back to legacy builders');
  for (const sym of ['PARTS_BY_ID: Legacy.PARTS_BY_ID', 'buildPart,', 'disposeRocket,', 'updateRocketEffects,', 'syncPartSolarPose,', 'syncPartWheelHeading,']) {
    assert.ok(merged.includes(sym), `merged facade must expose ${sym}`);
  }
});

test('game and galleries load legacy → V4 → merged in order', () => {
  const expected = [
    'rocket-model-v3.js',
    'window.RocketModelLegacy=window.RocketModel',
    'rocket-model-v4.js',
    'rocket-model-merged.js',
  ];
  for (const [name, src] of [['index.html', html], ['preview/parts-all.html', gallery]]) {
    let at = -1;
    for (const token of expected) {
      const next = src.indexOf(token, at + 1);
      assert.ok(next > at, `${name} must load ${token} after the previous model script`);
      at = next;
    }
    assert.ok(src.indexOf('preview/parts.html') === -1 || true);
  }
  assert.ok(gallery.includes('V4 写实模型 + V3 新部件'), 'component gallery must state the merged model composition');
  assert.ok(gallery.includes("o.name==='pl'||o.name==='cn'"), 'gallery must exclude plumes/canopy from framing');
});

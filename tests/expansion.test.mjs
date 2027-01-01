import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function extractMainScript() {
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const main = scripts.find((s) => s.includes('const BD=[') && s.includes('const REAL_SITES=') && s.includes('const ACH_DEFS=['));
  assert.ok(main, 'Main inline script must contain BD, REAL_SITES, and ACH_DEFS');
  return main;
}

test('celestial system expansion: 44 bodies, zero moon SOI overlaps, Uranus ring, valid gravity & REAL_SITES', () => {
  const main = extractMainScript();
  const bdStart = main.indexOf('const X=(n,p,Rk,g,ak,ph,o)=>');
  const bdEnd = main.indexOf('function solveKep(');
  const rsStart = main.indexOf('const REAL_SITES=');
  const rsEnd = main.indexOf('function computeLandingSeed(');
  assert.ok(bdStart >= 0 && bdEnd > bdStart && rsStart >= 0 && rsEnd > rsStart);

  const ctx = { PI: Math.PI, Math };
  vm.createContext(ctx);
  vm.runInContext(
    `${main.slice(bdStart, bdEnd)}\n${main.slice(rsStart, rsEnd)}\nthis.exports = { BD, REAL_SITES };`,
    ctx,
  );
  const { BD, REAL_SITES } = ctx.exports;

  assert.equal(BD.length, 44, 'Expected 44 celestial bodies (33 original + 11 added)');
  assert.equal(BD[1].R, 637100, 'Earth radius must remain 1/10 scale (637.1 km)');
  assert.ok(Array.isArray(BD[8].ring) && BD[8].ring[0] > 1 && BD[8].ring[1] > BD[8].ring[0], 'Uranus must have a ring system');
  assert.equal(BD[19].key, 'deimos', 'Deimos must wire its new texture key');

  // Verify gravity mu = g * R^2 and parent bounds + zero sibling moon SOI overlaps
  for (const b of BD) {
    assert.ok(Math.abs(b.mu - b.g * b.R * b.R) < 1e-3 * b.mu, `${b.n} mu mismatch`);
    if (b.p >= 0) {
      const peri = b.a * (1 - (b.ecc || 0));
      const parent = BD[b.p];
      assert.ok(peri > parent.R, `${b.n} periapsis must clear parent ${parent.n}`);
    }
    if (b.p >= 0 && !b.gas) {
      const sites = REAL_SITES[b.n];
      assert.ok(Array.isArray(sites) && sites.length >= 1, `Solid body ${b.n} must have REAL_SITES`);
      assert.ok(sites[0].sci && sites[0].sci.length > 4, `${b.n} site must have .sci description`);
    }
  }

  for (const pIdx of [1, 3, 6, 7, 8, 9, 17]) {
    const moons = BD.filter((b) => b.p === pIdx).sort((a, b) => a.a - b.a);
    for (let i = 1; i < moons.length; i++) {
      const prev = moons[i - 1];
      const cur = moons[i];
      const gap = cur.a * (1 - (cur.ecc || 0)) - cur.soi - (prev.a * (1 + (prev.ecc || 0)) + prev.soi);
      assert.ok(gap > 0, `SOI overlap between ${prev.n} and ${cur.n} around ${BD[pIdx].n}`);
    }
  }
});

test('60 achievements: unique IDs, all 20 legacy IDs preserved, categories populated, new triggers work', () => {
  const main = extractMainScript();
  const achStart = main.indexOf('const ACH_KEY=');
  const achEnd = main.indexOf('function unlockAch(');
  assert.ok(achStart >= 0 && achEnd > achStart);

  const ctx = { Set, Object };
  vm.createContext(ctx);
  vm.runInContext(`${main.slice(achStart, achEnd)}\nthis.exports = { ACH_CATS, ACH_DEFS, evaluateAchievements };`, ctx);
  const { ACH_CATS, ACH_DEFS, evaluateAchievements } = ctx.exports;

  assert.equal(ACH_DEFS.length, 60, 'Expected exactly 60 achievements');
  const ids = new Set(ACH_DEFS.map((d) => d.id));
  assert.equal(ids.size, 60, 'All 60 achievement IDs must be unique');

  const legacy = [
    'liftoff', 'karman', 'orbit_earth', 'reentry_safe', 'moon_soi', 'moon_orbit', 'moon_land',
    'mars_soi', 'mars_land', 'rover_100', 'deep_land', 'solar_escape', 'multi_stage', 'soft_touch',
    'trans_window', 'docking_node', 'venus_survive', 'supersonic_shock', 'mega_solar', 'jupiter_orbit',
  ];
  for (const id of legacy) assert.ok(ids.has(id), `Legacy achievement ID missing: ${id}`);

  const validCats = new Set(ACH_CATS.map(([k]) => k).filter((k) => k !== 'all'));
  for (const d of ACH_DEFS) {
    assert.ok(validCats.has(d.cat), `Achievement ${d.id} has invalid category ${d.cat}`);
    assert.ok(d.nm && d.ds, `Achievement ${d.id} missing name/description`);
  }

  // Test thermal, new bodies, and piloting achievements
  const thermalGot = evaluateAchievements({
    dead: false, bodyIdx: 1, gnd: true, onPad: false, hadReentry: true,
    peakTempK: 2150, heatFluxW: 1.8e7, ablUsedFrac: 0.62, blackout: 0.85, damagedParts: 0,
  }, new Set());
  for (const id of ['reentry_safe', 'thermal_1000', 'thermal_2000', 'flux_10mw', 'ablator_half', 'blackout_survive', 'reentry_zero_dmg']) {
    assert.ok(thermalGot.includes(id), `Expected thermal achievement ${id}`);
  }

  const deepGot = evaluateAchievements({ dead: false, bodyIdx: 39, gnd: true }, new Set());
  assert.ok(deepGot.includes('nea_land') && deepGot.includes('deep_land'));
  const mimasGot = evaluateAchievements({ dead: false, bodyIdx: 35, gnd: true }, new Set());
  assert.ok(mimasGot.includes('mimas_land'));
  const dioneGot = evaluateAchievements({ dead: false, bodyIdx: 33, gnd: true }, new Set());
  assert.ok(dioneGot.includes('dione_tethys_land'));
  const kboGot = evaluateAchievements({ dead: false, bodyIdx: 43, gnd: true }, new Set());
  assert.ok(kboGot.includes('kbo_land'));
  const craftGot = evaluateAchievements({
    dead: false, bodyIdx: 1, gnd: false, orbitClosed: true, pe: 120000, ap: 3800000, incDeg: 82,
    fairingJettisoned: true, inAtm: false, navballAligned: true, roverDist: 620,
  }, new Set());
  for (const id of ['high_earth', 'geo_orbit', 'polar_orbit', 'fairing_jet', 'navball_align', 'rover_500']) {
    assert.ok(craftGot.includes(id), `Expected craft/orbit achievement ${id}`);
  }
});

test('all 6 new open-source textures exist, are non-empty, and are wired in SRC', () => {
  for (const name of ['deimos', 'dione', 'tethys', 'mimas', 'bennu', 'ryugu']) {
    const fp = path.join(root, 'assets', 'tex', `${name}.jpg`);
    const st = fs.statSync(fp);
    assert.ok(st.size > 50_000, `Texture ${name}.jpg unexpectedly small: ${st.size}`);
    assert.ok(html.includes(`${name}:['./assets/tex/${name}.jpg']`), `Texture ${name} not wired in SRC`);
  }
});

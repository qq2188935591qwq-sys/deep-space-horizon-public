import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const thermalSrc = fs.readFileSync(new URL('../src/flight/ThermalSystem.js', import.meta.url), 'utf8');
const rcsSrc = fs.readFileSync(new URL('../src/rocket/RocketComponentSystem.js', import.meta.url), 'utf8');

function loadSystems() {
  const ctx = { Math, Number, Object, Array, String, Set, Map, isFinite, parseFloat };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(thermalSrc, ctx, { filename: 'ThermalSystem.js' });
  vm.runInContext(rcsSrc, ctx, { filename: 'RocketComponentSystem.js' });
  return {
    TS: ctx.ThermalSystem,
    RCS: ctx.RocketComponentSystem,
  };
}

function makeCapsule({ withShield = true, ablFrac = 1 } = {}) {
  const parts = [];
  const pod = {
    d: { id: 'cm', k: 'pod', nm: '指令舱', r: 1.5, h: 1.8, m: 2400 },
    x: 0, y: 1.0, z: 0, par: -1, alive: 1, f: 0,
  };
  parts.push(pod);
  if (withShield) {
    const hs = {
      d: { id: 'hs', k: 'hs', nm: '隔热罩', r: 1.65, h: 0.45, m: 600 },
      x: 0, y: 0, z: 0, par: 0, alive: 1, f: 0, ab: ablFrac,
    };
    parts.push(hs);
  }
  const nos = {
    d: { id: 'pc', k: 'pc', nm: '降落伞', r: 0.8, h: 0.6, m: 150 },
    x: 0, y: 2.1, z: 0, par: 0, alive: 1, f: 0,
  };
  parts.push(nos);
  return parts;
}

function stepN(TS, parts, state, body, { rho, alt, vRelMag, vFlowLocal, dt = 0.05, steps = 40, onPartFail }) {
  for (let i = 0; i < steps; i++) {
    TS.stepCraftThermal({ parts, state, body, rho, alt, vRelMag, vFlowLocal, dt, maxSubDt: 0.05, onPartFail });
  }
}

const EARTH = { n: '地球', ty: 'earth', R: 6.371e5, atm: 1.0e5, atmT: 288, atmo: 1.225 };
const MARS = { n: '火星', ty: 'mars', R: 3.39e5, atm: 8e4, atmT: 215, atmo: 0.02 };
const VENUS = { n: '金星', ty: 'venus', R: 6.05e5, atm: 1.4e5, atmT: 735, atmo: 65 };
const JUPITER = { n: '木星', ty: 'gas', R: 6.9911e6, atm: 3e5, atmT: 165, atmo: 0.16 };
const TITAN = { n: '土卫六', ty: 'titan', R: 2.575e5, atm: 2e5, atmT: 94, atmo: 5.3 };

test('1. Vacuum environment produces zero aerodynamic heating and cools radiatively', () => {
  const { TS } = loadSystems();
  const parts = makeCapsule({ withShield: true });
  parts.forEach((p) => {
    TS.ensurePartThermal(p, 288);
    p.skinT = 850;
    p.intT = 600;
  });
  const st = TS.createCraftThermalState();
  stepN(TS, parts, st, EARTH, { rho: 0, alt: 250000, vRelMag: 2800, vFlowLocal: [0, -1, 0], dt: 0.5, steps: 20 });

  assert.equal(st.peakFluxWm2, 0);
  assert.equal(st.shockTempK, 0);
  assert.equal(st.cumHeatLoadJm2, 0);
  assert.equal(st.blackout.active, false);
  assert.ok(parts[0].skinT < 850, `expected radiative cooling, got ${parts[0].skinT}`);
  assert.ok(parts[1].skinT < 850, `expected heat shield cooling, got ${parts[1].skinT}`);
  assert.equal(parts[1].ab, 1, 'ablator must not burn in vacuum');
});

test('2. Higher reentry velocity strictly increases heat flux, shock temperature, and cumulative load', () => {
  const { TS } = loadSystems();
  const speeds = [1400, 2300, 3400];
  const results = speeds.map((vRelMag) => {
    const parts = makeCapsule({ withShield: true });
    parts.forEach((p) => TS.ensurePartThermal(p, 288));
    const st = TS.createCraftThermalState();
    stepN(TS, parts, st, EARTH, { rho: 0.0025, alt: 46000, vRelMag, vFlowLocal: [0, -1, 0], dt: 0.05, steps: 60 });
    return { flux: st.peakFluxWm2, load: st.cumHeatLoadJm2, shockT: st.shockTempK, hsT: parts[1].skinT };
  });

  assert.ok(results[0].flux < results[1].flux && results[1].flux < results[2].flux, `expected monotonic flux: ${JSON.stringify(results)}`);
  assert.ok(results[0].load < results[1].load && results[1].load < results[2].load, `expected monotonic heat load: ${JSON.stringify(results)}`);
  assert.ok(results[0].shockT < results[1].shockT && results[1].shockT < results[2].shockT, `expected monotonic shock temp: ${JSON.stringify(results)}`);
  assert.ok(results[0].hsT < results[1].hsT && results[1].hsT < results[2].hsT, `expected monotonic shield temp: ${JSON.stringify(results)}`);
});

test('3. Different windward attitudes produce distinct exposure and temperature distributions', () => {
  const { TS } = loadSystems();
  const runAtt = (vFlowLocal) => {
    const parts = makeCapsule({ withShield: true });
    parts.forEach((p) => TS.ensurePartThermal(p, 288));
    const st = TS.createCraftThermalState();
    stepN(TS, parts, st, EARTH, { rho: 0.002, alt: 48000, vRelMag: 2400, vFlowLocal, dt: 0.05, steps: 50 });
    return {
      hsExp: parts[1].flux.exposure,
      podExp: parts[0].flux.exposure,
      pcExp: parts[2].flux.exposure,
      hsT: parts[1].skinT,
      podT: parts[0].skinT,
      pcT: parts[2].skinT,
    };
  };

  const shieldFirst = runAtt([0, -1, 0]);
  const sideOn = runAtt([1, 0, 0]);
  const noseFirst = runAtt([0, 1, 0]);

  assert.ok(shieldFirst.hsExp > shieldFirst.podExp && shieldFirst.hsExp > shieldFirst.pcExp, 'shield-first maximizes shield exposure');
  assert.ok(noseFirst.pcExp > noseFirst.hsExp, 'nose-first maximizes parachute/nose exposure');
  assert.ok(shieldFirst.podT < sideOn.podT, `shield-first pod (${shieldFirst.podT}) should stay cooler than side-on (${sideOn.podT})`);
  assert.ok(shieldFirst.pcT < noseFirst.pcT, `shield-first nose (${shieldFirst.pcT}) should stay cooler than nose-first (${noseFirst.pcT})`);
});

test('4. Intact heat shield significantly protects rear command pod during reentry', () => {
  const { TS } = loadSystems();
  const shielded = makeCapsule({ withShield: true, ablFrac: 1 });
  const bare = makeCapsule({ withShield: false });
  shielded.forEach((p) => TS.ensurePartThermal(p, 288));
  bare.forEach((p) => TS.ensurePartThermal(p, 288));

  const s1 = TS.createCraftThermalState();
  const s2 = TS.createCraftThermalState();
  stepN(TS, shielded, s1, EARTH, { rho: 0.003, alt: 44000, vRelMag: 2500, vFlowLocal: [0, -1, 0], dt: 0.05, steps: 100 });
  stepN(TS, bare, s2, EARTH, { rho: 0.003, alt: 44000, vRelMag: 2500, vFlowLocal: [0, -1, 0], dt: 0.05, steps: 100 });

  assert.ok(shielded[1].ab < 1, 'intact heat shield should consume ablator mass under reentry load');
  assert.ok(shielded[0].skinT < bare[0].skinT - 150, `shielded pod (${shielded[0].skinT.toFixed(1)}K) must stay much cooler than bare pod (${bare[0].skinT.toFixed(1)}K)`);
  assert.ok(shielded[0].flux.shieldedBy === 1, 'rear pod must report shieldedBy = heat shield index');
});

test('5. Depleted ablator allows rear structure to heat up faster and overheat', () => {
  const { TS } = loadSystems();
  const fresh = makeCapsule({ withShield: true, ablFrac: 1 });
  const depleted = makeCapsule({ withShield: true, ablFrac: 0 });
  fresh.forEach((p) => TS.ensurePartThermal(p, 288));
  depleted.forEach((p) => TS.ensurePartThermal(p, 288));
  // Pre-heat the depleted heat shield to simulate post-burn soak-through
  depleted[1].skinT = 2900;
  depleted[1].intT = 2400;

  const sFresh = TS.createCraftThermalState();
  const sDep = TS.createCraftThermalState();
  stepN(TS, fresh, sFresh, EARTH, { rho: 0.004, alt: 42000, vRelMag: 2600, vFlowLocal: [0, -1, 0], dt: 0.05, steps: 160 });
  stepN(TS, depleted, sDep, EARTH, { rho: 0.004, alt: 42000, vRelMag: 2600, vFlowLocal: [0, -1, 0], dt: 0.05, steps: 160 });

  assert.equal(depleted[1].ab, 0);
  assert.ok(
    depleted[0].skinT > fresh[0].skinT + 100 || depleted[0].intT > fresh[0].intT + 80,
    `depleted shield pod (skin ${depleted[0].skinT.toFixed(1)}K / int ${depleted[0].intT.toFixed(1)}K) must run hotter than fresh shield pod (skin ${fresh[0].skinT.toFixed(1)}K / int ${fresh[0].intT.toFixed(1)}K)`
  );
  assert.ok(depleted[1].dmg > fresh[1].dmg, 'depleted shield suffers higher thermal damage');
});

test('6. Extreme temperature damages only the overheated part and triggers onPartFail', () => {
  const { TS } = loadSystems();
  const parts = [
    { d: { id: 'cm', k: 'pod', nm: '指令舱', r: 1.5, h: 1.8, m: 2400 }, x: 0, y: 0, z: 0, par: -1, alive: 1, f: 0 },
    { d: { id: 'sp', k: 'sp', nm: '太阳能板', r: 0.3, h: 1.8, m: 60 }, x: 2.2, y: 0, z: 0, par: 0, alive: 1, f: 0 },
  ];
  parts.forEach((p) => TS.ensurePartThermal(p, 288));
  parts[1].skinT = 1850;
  parts[1].intT = 1650;

  const failed = [];
  const st = TS.createCraftThermalState();
  stepN(TS, parts, st, EARTH, {
    rho: 0.0012,
    alt: 48000,
    vRelMag: 2200,
    vFlowLocal: [1, 0, 0],
    dt: 0.05,
    steps: 60,
    onPartFail: (p) => {
      failed.push(p.d.id);
      p.alive = 0;
    },
  });

  assert.ok(failed.includes('sp'), `expected solar panel failure, got ${JSON.stringify(failed)}`);
  assert.equal(parts[0].alive, 1, 'cooler pod must remain alive when only solar panel overheats');
  assert.ok(parts[0].dmg < parts[1].dmg, 'damage must be per-part, not craft-averaged');
});

test('7. Different planetary atmospheres yield distinct heating, shock temps, and plasma colors', () => {
  const { TS } = loadSystems();
  const bodies = [EARTH, MARS, VENUS, JUPITER, TITAN];
  const samples = bodies.map((body) => {
    const parts = makeCapsule({ withShield: true });
    parts.forEach((p) => TS.ensurePartThermal(p, 288));
    const st = TS.createCraftThermalState();
    // Same density and flight speed to isolate atmospheric composition physics
    stepN(TS, parts, st, body, { rho: 0.002, alt: 40000, vRelMag: 2600, vFlowLocal: [0, -1, 0], dt: 0.05, steps: 20 });
    return { name: body.n, flux: st.peakFluxWm2, shockT: st.shockTempK, color: st.plasmaColor.join(',') };
  });

  const byName = Object.fromEntries(samples.map((s) => [s.name, s]));
  assert.notEqual(byName['地球'].flux, byName['火星'].flux, 'Earth vs Mars CO2 heating must differ');
  assert.notEqual(byName['地球'].color, byName['火星'].color, 'Earth vs Mars plasma color must differ');
  assert.notEqual(byName['地球'].color, byName['木星'].color, 'Earth vs Jupiter H2/He plasma color must differ');
  assert.notEqual(byName['金星'].shockT, byName['土卫六'].shockT, 'Venus vs Titan shock temp must differ');
  assert.ok(byName['金星'].flux > byName['地球'].flux, 'dense CO2 Venus radiative+convective flux exceeds Earth at matched rho/v');
});

test('8. Structural conduction transfers heat between connected parts but not disconnected parts', () => {
  const { TS } = loadSystems();
  const connected = [
    { d: { id: 'tk1', k: 'tk', nm: '储箱A', r: 1.0, h: 2.0, m: 300 }, x: 0, y: 0, z: 0, par: -1, alive: 1, f: 0 },
    { d: { id: 'tk2', k: 'tk', nm: '储箱B', r: 1.0, h: 2.0, m: 300 }, x: 0, y: 2.0, z: 0, par: 0, alive: 1, f: 0 },
  ];
  const disconnected = [
    { d: { id: 'tk1', k: 'tk', nm: '储箱A', r: 1.0, h: 2.0, m: 300 }, x: 0, y: 0, z: 0, par: -1, alive: 1, f: 0 },
    { d: { id: 'tk2', k: 'tk', nm: '储箱B', r: 1.0, h: 2.0, m: 300 }, x: 0, y: 2.0, z: 0, par: -1, alive: 1, f: 0 },
  ];
  [...connected, ...disconnected].forEach((p) => TS.ensurePartThermal(p, 288));
  connected[0].skinT = connected[0].intT = 1100;
  disconnected[0].skinT = disconnected[0].intT = 1100;

  const sC = TS.createCraftThermalState();
  const sD = TS.createCraftThermalState();
  stepN(TS, connected, sC, EARTH, { rho: 0, alt: 300000, vRelMag: 0, vFlowLocal: [0, 1, 0], dt: 0.5, steps: 260 });
  stepN(TS, disconnected, sD, EARTH, { rho: 0, alt: 300000, vRelMag: 0, vFlowLocal: [0, 1, 0], dt: 0.5, steps: 260 });

  assert.ok(connected[1].intT > disconnected[1].intT + 5, `connected neighbor (${connected[1].intT.toFixed(1)}K) must warm up vs disconnected (${disconnected[1].intT.toFixed(1)}K)`);
});

test('9. Multi-vessel simulation (12 vessels × 20 parts × 300 steps) runs quickly without lag spikes', () => {
  const { TS } = loadSystems();
  const vessels = Array.from({ length: 12 }, (_, vi) => {
    const parts = Array.from({ length: 20 }, (_, i) => ({
      d: {
        id: i === 0 ? 'hs' : i === 19 ? 'cm' : 'tk',
        k: i === 0 ? 'hs' : i === 19 ? 'pod' : 'tk',
        nm: `部件${i}`,
        r: 1.2, h: 1.0, m: i === 0 ? 600 : 250,
      },
      x: 0, y: i * 1.0, z: 0, par: i === 0 ? -1 : i - 1, alive: 1, f: 0,
    }));
    parts.forEach((p) => TS.ensurePartThermal(p, 288));
    return { parts, st: TS.createCraftThermalState(), v: 1800 + vi * 80 };
  });

  const t0 = performance.now();
  for (let s = 0; s < 300; s++) {
    for (let vi = 0; vi < vessels.length; vi++) {
      const vs = vessels[vi];
      TS.stepCraftThermal({
        parts: vs.parts,
        state: vs.st,
        body: EARTH,
        rho: 0.0012,
        alt: 52000,
        vRelMag: vs.v,
        vFlowLocal: [0, -1, 0],
        dt: 0.05,
        maxSubDt: 0.05,
      });
    }
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 4500, `multi-vessel thermal sim too slow: ${elapsedMs.toFixed(1)}ms`);
  assert.ok(vessels[11].st.peakSkinT > vessels[0].st.peakSkinT, 'faster vessel runs hotter in multi-vessel sim');
});

test('10. Ablator mass feeds back into craft massProperties and save/load restores exact thermal state', () => {
  const { TS, RCS } = loadSystems();
  const parts = makeCapsule({ withShield: true, ablFrac: 1 });
  parts.forEach((p) => TS.ensurePartThermal(p, 288));

  const mBefore = RCS.massProperties(parts);
  const st = TS.createCraftThermalState();
  stepN(TS, parts, st, EARTH, { rho: 0.004, alt: 42000, vRelMag: 2650, vFlowLocal: [0, -1, 0], dt: 0.05, steps: 100 });
  const mAfter = RCS.massProperties(parts);

  assert.ok(parts[1].ab < 1, 'ablator fraction must drop');
  assert.ok(mAfter.mass < mBefore.mass, `total craft mass must drop after ablation (${mBefore.mass} -> ${mAfter.mass})`);
  assert.ok(Math.abs(mAfter.center[1] - mBefore.center[1]) > 1e-4, 'CoM must shift as ablator burns off');

  // Save/load round-trip
  const hsSaved = Object.assign({ ab: parts[1].ab }, TS.capturePartThermal(parts[1]));
  const clone = { d: { ...parts[1].d }, x: 0, y: 0, z: 0, par: 0, alive: 1, f: 0 };
  TS.restorePartThermal(clone, hsSaved);

  assert.ok(Math.abs(clone.skinT - parts[1].skinT) <= 0.1);
  assert.ok(Math.abs(clone.intT - parts[1].intT) <= 0.1);
  assert.ok(Math.abs(clone.abMass - parts[1].abMass) <= 0.02);
  assert.ok(Math.abs(clone.ab - parts[1].ab) <= 0.001);
  assert.ok(Math.abs(clone.qLoad - parts[1].qLoad) <= 1);
  assert.ok(Math.abs(clone.dmg - parts[1].dmg) <= 0.0005);

  // Physics-driven blackbody glow is strictly zero below Draper point and bright red/orange above
  assert.deepEqual(Array.from(TS.blackbodyGlowRGB(300)), [0, 0, 0]);
  const glowHot = TS.blackbodyGlowRGB(1700);
  assert.ok(glowHot[0] > glowHot[1] && glowHot[0] > 0.2, `expected warm blackbody glow at 1700K, got ${JSON.stringify(glowHot)}`);
});

test('11. Standard lower-atmosphere rocket ascent stays cool with zero thermal damage', () => {
  const { TS } = loadSystems();
  const parts = [
    { d: { id: 'pafM', k: 'st', nm: '载荷适配器 PAF-M', r: 0.9, h: 0.5, m: 120 }, x: 0, y: 1.5, z: 0, par: -1, alive: 1, f: 0 },
    { d: { id: 'fM', k: 'nos', nm: '整流罩', r: 1.1, h: 2.6, m: 260 }, x: 0, y: 2.8, z: 0, par: 0, alive: 1, f: 0 },
  ];
  parts.forEach((p) => TS.ensurePartThermal(p, 288));
  const st = TS.createCraftThermalState();
  // Reproduce user screenshot ascent conditions: 9.4 km, 849 m/s, rho ≈ 0.405 kg/m³
  stepN(TS, parts, st, EARTH, { rho: 0.405, alt: 9411, vRelMag: 849, vFlowLocal: [0, 1, 0], dt: 0.05, steps: 200 });

  assert.ok(st.peakFluxWm2 < 2.0e5, `expected gentle ascent flux < 0.2 MW/m², got ${(st.peakFluxWm2 / 1e6).toFixed(2)} MW/m²`);
  assert.ok(st.peakSkinT < 600, `expected safe ascent skin temp < 600 K, got ${st.peakSkinT.toFixed(1)} K`);
  assert.equal(st.risk, 'safe', `expected safe risk during standard ascent, got ${st.risk}`);
  assert.equal(parts[0].dmg, 0, 'adapter must suffer zero thermal damage during standard ascent');
  assert.equal(parts[1].dmg, 0, 'fairing must suffer zero thermal damage during standard ascent');
});


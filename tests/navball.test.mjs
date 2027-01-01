import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const mainScript = scripts.reduce((a, b) => (b.length > a.length ? b : a), '');

function extractFn(src, name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Missing function ${name} in index.html`);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Unclosed function ${name}`);
}

const fns = [
  'computeAttitudeControlCmd',
  'computeHeatShieldAttitude',
  'computeManeuverDir',
  'computeDockingInfo',
  'detectFlightPhase',
  'computeNavballMarkers',
];

function createCtx() {
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) {
      this.x = x;
      this.y = y;
      this.z = z;
    }
    applyQuaternion(q) {
      const ix = q.w * this.x + q.y * this.z - q.z * this.y;
      const iy = q.w * this.y + q.z * this.x - q.x * this.z;
      const iz = q.w * this.z + q.x * this.y - q.y * this.x;
      const iw = -q.x * this.x - q.y * this.y - q.z * this.z;
      this.x = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y;
      this.y = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z;
      this.z = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x;
      return this;
    }
  }
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cr = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const nr = (a) => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const ctx = {
    Math,
    PI: Math.PI,
    T: { Vector3: Vec3 },
    add,
    sub,
    mul,
    dot,
    cr,
    len,
    nr,
    cl,
    exports: null,
  };
  const code = `${fns.map((n) => extractFn(mainScript, n)).join('\n')}\nthis.exports = { ${fns.join(', ')} };`;
  vm.runInNewContext(code, ctx);
  return ctx.exports;
}

const api = createCtx();

test('computeAttitudeControlCmd obeys maxRate, decelerates near target, handles 180 deg, and reports aligned accurately', () => {
  const far = api.computeAttitudeControlCmd([0, 1, 0], [1, 0, 0], [0, 0, 0], { maxRate: 0.25, maxAccel: 0.16 });
  assert.equal(far.aligned, false);
  assert.ok(Math.abs(far.angleDeg - 90) < 0.1);
  const farW = Math.hypot(...far.desiredOmega);
  assert.ok(farW <= 0.25 + 1e-9);
  assert.ok(farW > 0.1);

  const close = api.computeAttitudeControlCmd([0, 1, 0], [0.05, Math.sqrt(1 - 0.0025), 0], [0, 0, 0], { maxRate: 0.25, maxAccel: 0.16 });
  assert.equal(close.aligned, false);
  assert.ok(Math.hypot(...close.desiredOmega) < farW, 'should decelerate smoothly as angle decreases');

  const opp = api.computeAttitudeControlCmd([0, 1, 0], [0, -1, 0], [0, 0, 0], { maxRate: 0.25, maxAccel: 0.16 });
  assert.ok(Math.abs(opp.angleDeg - 180) < 0.1);
  assert.ok(Math.hypot(...opp.desiredOmega) > 0.05, '180 deg must use perpendicular fallback axis');

  const aligned = api.computeAttitudeControlCmd([0, 1, 0], [0.005, 0.9999875, 0], [0, 0, 0.002], { alignTol: 0.02, omegaTol: 0.015 });
  assert.equal(aligned.aligned, true);
  assert.deepEqual(Array.from(aligned.desiredOmega), [0, 0, 0]);
});

test('computeHeatShieldAttitude reads actual rocket structure and hides when absent or ablated', () => {
  assert.equal(api.computeHeatShieldAttitude([], { x: 0, y: 0, z: 0, w: 1 }, [0, -500, 0]), null);
  assert.equal(api.computeHeatShieldAttitude([{ alive: 1, y: 0, d: { k: 'pod', m: 1000, r: 0.7 } }], { x: 0, y: 0, z: 0, w: 1 }, [0, -500, 0]), null);
  assert.equal(api.computeHeatShieldAttitude([{ alive: 1, y: -1, ab: 0, d: { k: 'hs', m: 300, r: 0.9 } }], { x: 0, y: 0, z: 0, w: 1 }, [0, -500, 0]), null);

  const aftParts = [
    { alive: 1, y: 1.0, d: { k: 'pod', m: 1200, r: 0.7 } },
    { alive: 1, y: -0.5, ab: 0.8, d: { k: 'hs', m: 380, r: 0.9 } },
  ];
  const aft = api.computeHeatShieldAttitude(aftParts, { x: 0, y: 0, z: 0, w: 1 }, [0, -600, 0]);
  assert.equal(aft.side, 'aft');
  assert.deepEqual(Array.from(aft.targetNoseDir, (v) => (v === 0 ? 0 : v)), [0, 1, 0], 'aft heat shield facing downward airflow requires nose pointing +Y (retrograde)');
  assert.ok(Math.abs(aft.ablator - 0.8) < 1e-6);

  const foreParts = [
    { alive: 1, y: -1.0, d: { k: 'tk', m: 2000, r: 1.2 } },
    { alive: 1, y: 1.5, ab: 1, d: { k: 'hs', m: 400, r: 1.2 } },
  ];
  const fore = api.computeHeatShieldAttitude(foreParts, { x: 0, y: 0, z: 0, w: 1 }, [0, -600, 0]);
  assert.equal(fore.side, 'fore');
  assert.deepEqual(Array.from(fore.targetNoseDir, (v) => (v === 0 ? 0 : v)), [0, -1, 0], 'fore heat shield requires nose pointing into incoming airflow');
});

test('computeManeuverDir computes exact burn vector from ND state or returns null', () => {
  assert.equal(api.computeManeuverDir(null, 100, 3.986e14, [7e6, 0, 0], [0, 0, 7500]), null);
  const ndSmall = { t: 200, p: 0.1, r: 0, st: { r: [7e6, 0, 0], v: [0, 0, 7500] } };
  assert.equal(api.computeManeuverDir(ndSmall, 100, 3.986e14, [7e6, 0, 0], [0, 0, 7500]), null);

  const nd = { t: 200, p: 100, r: 0, st: { r: [7e6, 0, 0], v: [0, 0, 7500] } };
  const mn = api.computeManeuverDir(nd, 100, 3.986e14, [7e6, 0, 0], [0, 0, 7500]);
  assert.ok(mn);
  assert.ok(Math.abs(mn.dir[2] - 1) < 1e-6);
  assert.equal(mn.dvMag, 100);
  assert.equal(mn.eta, 100);
});

test('computeDockingInfo ignores debris/fairings, hides port axis when dockNode missing, and exposes portDir when present', () => {
  const s = { b: 1, r: [7e6, 0, 0], v: [0, 0, 7500] };
  assert.equal(api.computeDockingInfo(s, [{ b: 1, r: [7e6 + 50, 0, 0], type: 'fairing-half', fair: 1 }], [], []), null);

  const noPort = api.computeDockingInfo(s, [{ id: 'v1', name: '探针A', b: 1, r: [7e6, 0, 200], v: [0, 0, 7500], q: { x: 0, y: 0, z: 0, w: 1 }, parts: [{ id: 'pod' }] }], [], []);
  assert.ok(noPort);
  assert.equal(noPort.portDir, null);
  assert.ok(Math.abs(noPort.targetDir[2] - 1) < 1e-6);
  assert.ok(Math.abs(noPort.dist - 200) < 1e-6);

  const withPort = api.computeDockingInfo(s, [{ id: 'v2', name: '空间站', b: 1, r: [7e6, 120, 0], v: [0, 0, 7500], q: { x: 0, y: 0, z: 0, w: 1 }, parts: [{ id: 'dockNode' }] }], [], [{ alive: 1, d: { id: 'dockNode' } }]);
  assert.ok(withPort);
  assert.ok(Array.isArray(withPort.portDir));
  assert.ok(Math.abs(withPort.portDir[1] - 1) < 1e-6, 'axial port facing us along -Y requires approach nose along +Y');
});

test('detectFlightPhase and computeNavballMarkers smartly filter markers by phase without fabricating missing data', () => {
  assert.equal(api.detectFlightPhase({ gnd: true, dead: false }), 'prelaunch');
  assert.equal(api.detectFlightPhase({ gnd: false, dead: false, hasAtm: true, atmTop: 100000, alt: 40000, vz: -200, vSurfMag: 1500, heatIdx: 0.4 }), 'reentry');
  assert.equal(api.detectFlightPhase({ gnd: false, dead: false, hasAtm: true, atmTop: 100000, alt: 150000, vz: 0, vSurfMag: 7500, heatIdx: 0, hasDockTarget: true, dockDist: 800 }), 'docking');
  assert.equal(api.detectFlightPhase({ gnd: false, dead: false, hasAtm: true, atmTop: 100000, alt: 150000, vz: 0, vSurfMag: 7500, heatIdx: 0, pe: 120000 }), 'orbit');
  assert.equal(api.detectFlightPhase({ gnd: false, dead: false, hasAtm: true, atmTop: 100000, alt: 12000, vz: 180, vSurfMag: 450, heatIdx: 0, pe: -100000 }), 'ascent');

  const orbitRes = api.computeNavballMarkers({ phase: 'orbit', vDir: [0, 0, 1], nDir: [0, 1, 0], rDir: [1, 0, 0] });
  const orbitShown = orbitRes.markers.filter((m) => m.phaseShow).map((m) => m.id);
  assert.ok(orbitShown.includes('prograde') && orbitShown.includes('retrograde') && orbitShown.includes('normal'));
  assert.ok(!orbitShown.includes('maneuver'), 'no maneuver marker without ND');
  assert.ok(!orbitShown.includes('dockTarget'), 'no docking marker without target vessel');
  assert.ok(!orbitShown.includes('heatShield'), 'no heat shield marker without intact hs');

  const reRes = api.computeNavballMarkers({
    phase: 'reentry',
    vDir: [0, 0, 1],
    vSurfDir: [0, -1, 0],
    hsInfo: { targetNoseDir: [0, 1, 0], ablator: 0.9 },
  });
  const reShown = reRes.markers.filter((m) => m.phaseShow).map((m) => m.id);
  assert.deepEqual(Array.from(reShown), ['retrograde', 'heatShield', 'reentry']);
});

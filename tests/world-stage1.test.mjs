import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const EphemerisSystem = require('../src/world/EphemerisSystem.js');
const CoordinateSystem = require('../src/world/CoordinateSystem.js');
const FloatingOrigin = require('../src/world/FloatingOrigin.js');
const WorldManager = require('../src/world/WorldManager.js');

test('EphemerisSystem provides real 1:1 SI solar system parameters and Float64 Keplerian states', () => {
  const eph = EphemerisSystem.createEphemerisSystem({ worldScale: 10 });
  assert.equal(eph.bodies.length, 33);

  const earth = eph.getBody(1);
  assert.equal(earth.en, 'Earth');
  assert.equal(earth.realR, 6.371e6);
  assert.equal(earth.simR, 6.371e5);
  assert.ok(Math.abs(earth.realA - 1.49598e11) < 1e7);
  assert.ok(Math.abs(earth.massKg - 5.972e24) < 5e22);

  // Kepler equation roundtrip check at high eccentricity (Halley comet e=0.96714)
  const halley = eph.getBody(32);
  const M = 1.23456;
  const E = eph.solveKepler(M, halley.ecc);
  const MCheck = E - halley.ecc * Math.sin(E);
  assert.ok(Math.abs(MCheck - M) < 1e-12, `Kepler residual too large: ${Math.abs(MCheck - M)}`);

  // Moon heliocentric state equals Earth heliocentric + Moon-relative-to-Earth
  const t = 86400 * 30;
  const earthH = eph.getHeliocentricStateReal(1, t);
  const moonRel = eph.getRelativeStateReal(2, t);
  const moonH = eph.getHeliocentricStateReal(2, t);
  assert.ok(Math.abs(moonH.pos[0] - (earthH.pos[0] + moonRel.pos[0])) < 1e-4);
  assert.ok(Math.abs(moonH.pos[1] - (earthH.pos[1] + moonRel.pos[1])) < 1e-4);
  assert.ok(Math.abs(moonH.pos[2] - (earthH.pos[2] + moonRel.pos[2])) < 1e-4);

  // Body-fixed lat/lon roundtrip
  const cape = eph.latLonToBodyFixedDir(28.5, -80.6);
  const back = eph.bodyFixedDirToLatLon(cape);
  assert.ok(Math.abs(back.lat - 28.5) < 1e-9);
  assert.ok(Math.abs(back.lon - (-80.6)) < 1e-9);
});

test('CoordinateSystem strictly separates Float64 physics coordinates from far-field visual compression', () => {
  const cs = CoordinateSystem.createCoordinateSystem({ worldScale: 10 });
  const simPos = [637105, 0, 0];
  const realPos = cs.simPosToRealMeters(simPos);
  assert.ok(realPos instanceof Float64Array);
  assert.equal(realPos[0], 6371050);

  // Local origin subtraction in Float64 retains sub-meter accuracy at 1e11 m
  const sunScale = cs.vec64(1.49598e11, 2.5, -1.2e10);
  const shipPlus = cs.vec64(1.49598e11 + 12.25, 2.5 - 3.5, -1.2e10 + 0.75);
  const local = cs.physicsToRenderLocal(shipPlus, sunScale);
  assert.ok(Math.abs(local[0] - 12.25) < 1e-6);
  assert.ok(Math.abs(local[1] + 3.5) < 1e-6);
  assert.ok(Math.abs(local[2] - 0.75) < 1e-6);

  // Visual compression only engages beyond near knee, never changing direction or local scale
  const nearProj = cs.projectFarBodyVisual(cs.vec64(1e7, 0, 0), cs.vec64(0, 0, 0), 6.371e6);
  assert.equal(nearProj.compressionRatio, 1);

  const plutoProj = cs.projectFarBodyVisual(cs.vec64(5.9e12, 0, 0), cs.vec64(0, 0, 0), 6.371e6);
  assert.ok(plutoProj.visualDist < plutoProj.realDist);
  assert.ok(plutoProj.compressionRatio < 0.05);
  assert.ok(plutoProj.vec[0] > 0 && plutoProj.vec[1] === 0 && plutoProj.vec[2] === 0);
});

test('FloatingOrigin rebases only when threshold exceeded or body changes', () => {
  const fo = FloatingOrigin.createFloatingOrigin({ thresholdMeters: 4096 });
  fo.setAnchor(1, [637100, 0, 0], [1.496e11, 0, 0]);

  const small = fo.update(1, [637200, 100, -50], [1.496e11, 0, 0]);
  assert.equal(small.rebased, false);

  const local = fo.toLocal([637200, 100, -50]);
  assert.deepEqual(local, [100, 100, -50]);

  const large = fo.update(1, [642000, 0, 0], [1.496e11, 0, 0]);
  assert.equal(large.rebased, true);
  assert.equal(large.bodyChanged, false);

  const bodySw = fo.update(2, [173700, 0, 0], [1.496e11, 0, 0]);
  assert.equal(bodySw.rebased, true);
  assert.equal(bodySw.bodyChanged, true);
});

test('WorldManager coordinates Float64 telemetry and Android quality tiering', () => {
  const wm = WorldManager.createWorldManager({ isMobile: true, qualityLevel: 2 });
  assert.equal(wm.perfProfile.isMobile, true);
  assert.ok(wm.perfProfile.maxTerrainDepth <= 8);

  const tel = wm.updateFrame({
    bodyId: 1,
    rSim: [638100, 0, 0], // +1000 sim units = +10 km real Earth altitude
    vSim: [0, 0, 780],
    tSec: 1200,
  });
  assert.equal(tel.activeBodyName, '地球');
  assert.ok(Math.abs(tel.altitudeSimMeters - 1000) < 1e-6);
  assert.ok(Math.abs(tel.altitudeRealMeters - 10000) < 1e-3);
  assert.ok(tel.distanceFromSunAU > 0.95 && tel.distanceFromSunAU < 1.05);

  const softProf = wm.setQualityProfile({ isSoftwareGL: true, qualityLevel: 0, perfTier: 3 });
  assert.equal(softProf.maxTerrainDepth, 6);
  assert.equal(softProf.workerConcurrency, 1);
});

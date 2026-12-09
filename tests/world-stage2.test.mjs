import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const TerrainSystem = require('../src/world/TerrainSystem.js');
const TerrainWorker = require('../src/world/TerrainWorker.js');

test('TerrainSystem fuses registered DEMs with deterministic 3D spherical geology and provenance metadata', () => {
  const ts = TerrainSystem.createTerrainSystem();
  const moonBody = { id: 2, type: 'moon', simR: 173700 };

  // Deterministic across identical inputs
  const p = ts.latLonToDir(12.4, -42.7);
  const s1 = ts.sampleSurface(moonBody, p[0], p[1], p[2]);
  const s2 = ts.sampleSurface(moonBody, p[0], p[1], p[2]);
  assert.equal(s1.height, s2.height);
  assert.equal(s1.source, 'procedural_geology');
  assert.ok(s1.seed > 0);

  // Register synthetic LOLA DEM and verify seamless DEM+geology fusion + provenance tag
  const W = 16, H = 8;
  const dem = new Float32Array(W * H);
  dem.fill(0.9);
  assert.equal(ts.registerDEM(2, { w: W, h: H, data: dem, minElevM: -300, maxElevM: 400 }), true);
  const sDem = ts.sampleSurface(moonBody, p[0], p[1], p[2]);
  assert.ok(sDem.hasDem);
  assert.ok(sDem.source.includes('nasa_lola'));
  assert.ok(sDem.height > s1.height, 'High-elevation LOLA DEM must lift fused terrain height');

  // Earth Cape Canaveral launchpad flatten anchor keeps pad at ~0m while nearby mountains vary
  const earthBody = { id: 1, type: 'earth', simR: 637100 };
  const capeDir = ts.latLonToDir(28.5, -80.6);
  const capeSample = ts.sampleSurface(earthBody, capeDir[0], capeDir[1], capeDir[2]);
  assert.ok(Math.abs(capeSample.height) < 0.5, `Cape pad should flatten near 0m, got ${capeSample.height}`);
  assert.equal(capeSample.biome, 'launch_coast');

  // Seamless across antimeridian (+180 / -180 deg)
  const dEast = ts.latLonToDir(15, 179.9999);
  const dWest = ts.latLonToDir(15, -179.9999);
  const hE = ts.sampleSurface(moonBody, dEast[0], dEast[1], dEast[2]).height;
  const hW = ts.sampleSurface(moonBody, dWest[0], dWest[1], dWest[2]).height;
  assert.ok(Math.abs(hE - hW) < 0.25, `Antimeridian jump too high: ${hE} vs ${hW}`);
});

test('TerrainWorker generates Float64-centered Cube-Sphere patches with outward normals and border skirts', () => {
  const ts = TerrainSystem.createTerrainSystem();
  const mars = { id: 3, type: 'mars', simR: 339000 };

  const patch = TerrainWorker.buildPatchGeometryData(
    { face: 0, level: 5, ix: 16, iy: 16, segments: 8, body: mars },
    ts
  );

  const N = 9;
  const expectedBase = N * N;
  const expectedTotal = expectedBase + 4 * N;
  assert.equal(patch.positions.length, expectedTotal * 3);
  assert.equal(patch.normals.length, expectedTotal * 3);
  assert.equal(patch.uvs.length, expectedTotal * 2);
  assert.equal(patch.colors.length, expectedTotal * 3);
  assert.ok(patch.indices instanceof Uint16Array);
  assert.ok(patch.skirtDepth >= 2.5);

  // Patch-local vertices must stay bounded near 0 (Float64 subtraction before Float32 write)
  let maxLocal = 0;
  for (let i = 0; i < patch.positions.length; i++) {
    maxLocal = Math.max(maxLocal, Math.abs(patch.positions[i]));
  }
  assert.ok(maxLocal < 25000, `Expected compact patch-local coords, got ${maxLocal}`);

  // All Cube-Sphere normals must point outward along patch center direction
  const [cx, cy, cz] = patch.centerDir;
  for (let i = 0; i < expectedBase; i++) {
    const dot = patch.normals[i * 3] * cx + patch.normals[i * 3 + 1] * cy + patch.normals[i * 3 + 2] * cz;
    assert.ok(dot > 0.2, `Expected outward vertex normal, got dot=${dot}`);
  }
});

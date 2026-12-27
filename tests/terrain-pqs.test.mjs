import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const TerrainSystem = require('../src/world/TerrainSystem.js');
const TerrainLOD = require('../src/world/TerrainLOD.js');
const TerrainWorker = require('../src/world/TerrainWorker.js');
const TerrainStreamer = require('../src/world/TerrainStreamer.js');
const WorldManager = require('../src/world/WorldManager.js');

test('TerrainSystem deterministic seed ignores runtime nonces and matches across instances', () => {
  const tsA = TerrainSystem.createTerrainSystem();
  const tsB = TerrainSystem.createTerrainSystem();
  const mars = { id: 3, i: 3, name: '火星', type: 'mars', simR: 338950 };

  const s1 = tsA.getDeterministicSeed(mars, { nonce: 11111 });
  const s2 = tsB.getDeterministicSeed(mars, { nonce: 99999 });
  assert.equal(s1, s2);
  assert.ok(s1 > 0);

  const dir = tsA.latLonToDir(18.6, -133.8);
  const a = tsA.sampleSurface(mars, dir[0], dir[1], dir[2]);
  const b = tsB.sampleSurface(mars, dir[0], dir[1], dir[2]);
  assert.equal(a.seed, b.seed);
  assert.equal(a.height, b.height);
  assert.deepEqual(a.rgb, b.rgb);
});

test('TerrainWorker preserves Cube-Sphere seam continuity across adjacent faces', () => {
  const ts = TerrainSystem.createTerrainSystem();
  const moon = { id: 2, i: 2, name: '月球', type: 'moon', simR: 173740 };
  const seg = 8;

  // Face 0 (+X): u = -Z, v = +Y -> s = -1 maps toward +Z boundary (seam with Face 4 +Z at s = +1)
  const patchPosX = TerrainWorker.buildPatchGeometryData(
    { face: 0, level: 2, ix: 0, iy: 2, segments: seg, body: moon },
    ts
  );
  // Face 4 (+Z): u = +X, v = +Y -> s = +1 maps toward +X boundary (seam with Face 0 +X at s = -1)
  const patchPosZ = TerrainWorker.buildPatchGeometryData(
    { face: 4, level: 2, ix: 3, iy: 2, segments: seg, body: moon },
    ts
  );

  const N = seg + 1;
  assert.equal(patchPosX.alts.length, N * N + 4 * N);
  assert.equal(patchPosX.upDirs.length, (N * N + 4 * N) * 3);

  let maxPosDiff = 0;
  let minNormalDot = 1;
  for (let j = 0; j < N; j++) {
    const idxA = j * N + 0; // left edge (s = -1) on +X
    const idxB = j * N + seg; // right edge (s = +1) on +Z

    const ax = patchPosX.centerSim[0] + patchPosX.positions[idxA * 3];
    const ay = patchPosX.centerSim[1] + patchPosX.positions[idxA * 3 + 1];
    const az = patchPosX.centerSim[2] + patchPosX.positions[idxA * 3 + 2];

    const bx = patchPosZ.centerSim[0] + patchPosZ.positions[idxB * 3];
    const by = patchPosZ.centerSim[1] + patchPosZ.positions[idxB * 3 + 1];
    const bz = patchPosZ.centerSim[2] + patchPosZ.positions[idxB * 3 + 2];

    const d = Math.hypot(ax - bx, ay - by, az - bz);
    if (d > maxPosDiff) maxPosDiff = d;

    const dot =
      patchPosX.normals[idxA * 3] * patchPosZ.normals[idxB * 3] +
      patchPosX.normals[idxA * 3 + 1] * patchPosZ.normals[idxB * 3 + 1] +
      patchPosX.normals[idxA * 3 + 2] * patchPosZ.normals[idxB * 3 + 2];
    if (dot < minNormalDot) minNormalDot = dot;
  }

  assert.ok(maxPosDiff < 5e-3, `Expected macro Cube-Sphere seam world delta < 5e-3 (Float32 ULP at 22km), got ${maxPosDiff}`);
  assert.ok(minNormalDot > 0.999, `Expected Cube-Sphere seam normal alignment > 0.999, got ${minNormalDot}`);

  // Also verify high-detail leaf level (level 6, ~1.3km patch) achieves sub-millimeter Float32 seam accuracy
  const hiX = TerrainWorker.buildPatchGeometryData(
    { face: 0, level: 6, ix: 0, iy: 32, segments: seg, body: moon },
    ts
  );
  const hiZ = TerrainWorker.buildPatchGeometryData(
    { face: 4, level: 6, ix: 63, iy: 32, segments: seg, body: moon },
    ts
  );
  let hiMaxDiff = 0;
  for (let j = 0; j < N; j++) {
    const idxA = j * N + 0;
    const idxB = j * N + seg;
    const d = Math.hypot(
      (hiX.centerSim[0] + hiX.positions[idxA * 3]) - (hiZ.centerSim[0] + hiZ.positions[idxB * 3]),
      (hiX.centerSim[1] + hiX.positions[idxA * 3 + 1]) - (hiZ.centerSim[1] + hiZ.positions[idxB * 3 + 1]),
      (hiX.centerSim[2] + hiX.positions[idxA * 3 + 2]) - (hiZ.centerSim[2] + hiZ.positions[idxB * 3 + 2])
    );
    if (d > hiMaxDiff) hiMaxDiff = d;
  }
  assert.ok(hiMaxDiff < 1e-3, `Expected leaf Cube-Sphere seam delta < 1e-3, got ${hiMaxDiff}`);
});

test('TerrainLOD applies horizon culling and split hysteresis without edge flip-flop', () => {
  const lod = TerrainLOD.createTerrainLOD({
    maxDepth: 6,
    splitDistanceMultiplier: 3.0,
    hysteresisFactor: 1.25,
  });
  const R = 338950;
  const nearNodes = lod.evaluateQuadtree([0, R + 600, 0], R, 6);
  const farNodes = nearNodes.filter((n) => n.centerDir[1] < -0.5);
  assert.ok(nearNodes.some((n) => n.level >= 5), 'Camera altitude should reach high LOD near +Y');
  assert.ok(
    farNodes.every((n) => n.level <= 1),
    'Backside nodes well past the horizon must stay coarse'
  );

  // Move camera slightly out along Y: hysteresis should keep deep nodes active before collapsing
  const countAt600 = nearNodes.length;
  const slightlyHigher = lod.evaluateQuadtree([0, R + 630, 0], R, 6);
  assert.ok(Math.abs(slightlyHigher.length - countAt600) <= 6);
});

test('TerrainStreamer streams seamlessly past 50 km with LRU eviction and continuous height parity', () => {
  const ts = TerrainSystem.createTerrainSystem();
  const moon = { id: 2, i: 2, name: '月球', type: 'moon', simR: 173740 };
  let disposedPropsCount = 0;
  const streamer = TerrainStreamer.createTerrainStreamer({
    maxDepth: 6,
    maxActiveChunks: 28,
    maxBuildsPerFrame: 8,
    segments: 10,
  });
  const mockScene = { add() {}, remove() {} };

  // Traverse > 50 km along Moon's equator in 4 km steps (passing the old 4 km cliff repeatedly)
  const totalSteps = 16; // 16 * 4 km = 64 km
  for (let s = 0; s < totalSteps; s++) {
    const theta = (s * 4000) / moon.simR;
    const camPos = [
      Math.cos(theta) * (moon.simR + 300),
      0,
      Math.sin(theta) * (moon.simR + 300),
    ];
    streamer.updateStreamer(camPos, moon, ts, mockScene, {
      immediate: s === 0,
      propBuilder: () => ({
        userData: {
          dispose() { disposedPropsCount++; },
        },
      }),
    });
  }

  const stats = streamer.getStats();
  assert.ok(stats.activeChunksCount > 0 && stats.activeChunksCount <= 28, `LRU count=${stats.activeChunksCount}`);
  assert.ok(stats.reusedHits > 0, `Expected chunk LRU reuse across steps, got ${stats.reusedHits}`);
  assert.ok(stats.evictedTotal > 0 && disposedPropsCount > 0, 'LRU eviction should dispose off-trail chunks/props');

  // Verify vertex height parity against sampleHeightAt at the center of an active visible leaf chunk
  const leaf = Array.from(streamer.activeChunks.values()).find((c) => c.mesh && c.mesh.visible && c.node.level >= 4);
  assert.ok(leaf, 'Expected a visible leaf chunk after 64 km traversal');
  const dir = leaf.data.centerDir;
  const seg = leaf.data.segments;
  const N = seg + 1;
  const midIdx = ((seg >> 1) * N) + (seg >> 1);
  const vx = leaf.data.centerSim[0] + leaf.data.positions[midIdx * 3];
  const vy = leaf.data.centerSim[1] + leaf.data.positions[midIdx * 3 + 1];
  const vz = leaf.data.centerSim[2] + leaf.data.positions[midIdx * 3 + 2];
  const meshR = Math.hypot(vx, vy, vz);
  const sampledR = streamer.sampleHeightAt(moon, dir, ts);
  assert.ok(Math.abs(meshR - sampledR) < 0.25, `Mesh radius (${meshR}) vs sampleHeightAt (${sampledR}) drifted`);

  const wm = WorldManager.createWorldManager();
  wm.registerSubsystems({ terrain: ts, terrainStreamer: streamer });
  assert.equal(wm.getStats().terrain.activeChunksCount, stats.activeChunksCount);

  streamer.disposeAll(mockScene);
  assert.equal(streamer.getStats().activeChunksCount, 0);
});

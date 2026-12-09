import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const TerrainSystem = require('../src/world/TerrainSystem.js');
const TerrainLOD = require('../src/world/TerrainLOD.js');
const TerrainStreamer = require('../src/world/TerrainStreamer.js');

test('TerrainLOD evaluates quadtree patch subdivision around camera distance', () => {
  const lod = TerrainLOD.createTerrainLOD({ maxDepth: 6, splitDistanceMultiplier: 3.0 });
  const nodes = lod.evaluateQuadtree([0, 637100 + 500, 0], 637100, 6);
  assert.ok(nodes.length > 6, 'Should subdivide root faces into higher LOD nodes near camera');
  for (const n of nodes) {
    assert.ok(n.level >= 0 && n.level <= 6);
    assert.ok(n.face >= 0 && n.face < 6);
  }
});

test('TerrainStreamer samples continuous ground height and manages LRU chunk lifecycle', () => {
  const ts = TerrainSystem.createTerrainSystem();
  const streamer = TerrainStreamer.createTerrainStreamer({ maxDepth: 4, maxActiveChunks: 16 });
  const earth = { id: 1, type: 'earth', simR: 637100 };

  const h = streamer.sampleHeightAt(earth, [637100 + 100, 0, 0], ts);
  assert.ok(h > 637000 && h < 638000, `Expected ground altitude near Earth radius, got ${h}`);

  const mockScene = { add() {}, remove() {} };
  streamer.updateStreamer([0, 637100 + 2000, 0], earth, ts, mockScene);
  const stats = streamer.getStats();
  assert.ok(stats.activeChunksCount > 0);
  assert.ok(stats.activeChunksCount <= 16);

  streamer.disposeAll(mockScene);
  assert.equal(streamer.getStats().activeChunksCount, 0);
});

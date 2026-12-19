import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../src/flight/DetachedVesselPersistence.js');
const Persistence = globalThis.DetachedVesselPersistence;

const state = (parts = [{ id: 'tank', x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }]) => ({
  id: 'sep-test-1', b: 1, r: [7000000, 0, 0], v: [0, 7500, 0],
  q: [0, 0, 0, 1], w: [0, 0.01, 0], m: 1200, t: 12, rad: 2.5,
  fair: false, gnd: false, parts
});

test('detached persistence keeps both fairing halves as distinct reconstructable records', () => {
  const left = state([{ id: 'fairing', fairingHalf: -1, x: -1, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }]);
  const right = { ...state([{ id: 'fairing', fairingHalf: 1, x: 1, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }]), id: 'sep-test-2' };
  const result = Persistence.validate([left, right], { fairing: {} });
  assert.equal(result.ok, true);
  assert.deepEqual(result.records.map(x => x.parts[0].fairingHalf), [-1, 1]);
  assert.notEqual(result.records[0].id, result.records[1].id);
});

test('capture deep-copies persistent state and never silently drops malformed persistent records', () => {
  const original = {
    id: 'sep-copy', persistent: true, b: 1, r: [1, 2, 3], v: [4, 5, 6],
    q: { x: 0, y: 0, z: 0, w: 1 }, w: { x: 0, y: 0, z: 0 },
    m: 10, t: 0, rad: 1, parts: [{ id: 'tank', x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }]
  };
  const malformed = { id: 'broken', persistent: true, parts: [] };
  const captured = Persistence.capture([original, { persistent: false }, malformed]);
  assert.equal(captured.length, 2);
  captured[0].r[0] = 99;
  captured[0].parts[0].x = 99;
  assert.equal(original.r[0], 1);
  assert.equal(original.parts[0].x, 0);
  assert.equal(Persistence.validate(captured).ok, false);
});

test('detached persistence validates local parent indices and rejects cycles', () => {
  const valid = state([
    { id: 'tank', x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, par: -1 },
    { id: 'engine', x: 0, y: -1, z: 0, rx: 0, ry: 0, rz: 0, par: 0 }
  ]);
  assert.equal(Persistence.validate([valid]).ok, true);
  const outOfRange = state([{ ...valid.parts[0], par: 3 }]);
  assert.equal(Persistence.validate([outOfRange]).reason, 'detached-part-parent');
  const cycle = state([
    { ...valid.parts[0], par: 1 },
    { ...valid.parts[1], par: 0 }
  ]);
  assert.equal(Persistence.validate([cycle]).reason, 'detached-part-cycle');
});

test('detached persistence supports realistic assemblies above the old 64-part ceiling', () => {
  const parts = Array.from({ length: 96 }, (_, i) => ({
    id: 'tank', x: 0, y: i, z: 0, rx: 0, ry: 0, rz: 0, par: i ? i - 1 : -1
  }));
  assert.equal(Persistence.validate([state(parts)], { tank: {} }).ok, true);
  assert.equal(Persistence.validate([state(Array.from({ length: 513 }, (_, i) => ({
    id: 'tank', x: 0, y: i, z: 0, rx: 0, ry: 0, rz: 0
  })))], { tank: {} }).reason, 'detached-parts');
});

test('detached persistence rejects degenerate attitudes', () => {
  const invalid = state();
  invalid.q = [0, 0, 0, 0];
  assert.equal(Persistence.validate([invalid]).reason, 'detached-state');
});

test('detached control metadata survives validation and save capture', () => {
  const record = state();
  record.name = '二级上面级';
  record.type = 'spacecraft';
  record.controllable = true;
  record.simTime = 1234;
  record.control = { thr: 0.65, ig: true, sas: 2, rcs: false, st: 3, fm: [120, 45], fm0: { liq: 165, sol: 0 }, lgOn: true, pcOn: false, pcDep: false, al: false };
  const checked = Persistence.validate([record], { tank: {} });
  assert.equal(checked.ok, true);
  assert.equal(checked.records[0].name, '二级上面级');
  assert.equal(checked.records[0].controllable, true);
  assert.equal(checked.records[0].simTime, 1234);
  assert.equal(checked.records[0].control.thr, 0.65);
  assert.equal(checked.records[0].control.ig, true);
  assert.deepEqual(checked.records[0].control.fm, [120, 45]);

  const live = {
    id: 'active-1', persistent: true, name: '在轨飞船', type: 'spacecraft',
    controllable: true, simTime: 1234, control: { thr: 0.65, ig: true, sas: 2, st: 3, fm: [120, 45], fm0: { liq: 165, sol: 0 } }, b: 1, r: [1, 2, 3], v: [4, 5, 6],
    q: { x: 0, y: 0, z: 0, w: 1 }, w: { x: 0, y: 0, z: 0 },
    m: 10, t: 0, rad: 1, parts: [{ id: 'tank', x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }]
  };
  const captured = Persistence.capture([live]);
  const restored = Persistence.validate(captured, { tank: {} });
  assert.equal(restored.ok, true);
  assert.equal(restored.records[0].controllable, true);
  assert.equal(restored.records[0].name, '在轨飞船');
  assert.equal(restored.records[0].control.ig, true);
});

test('persistent detached-vessel list has no legacy 4096-entity deletion ceiling', () => {
  const records = Array.from({ length: 4100 }, (_, i) => ({
    ...state(), id: 'persistent-' + i
  }));
  const checked = Persistence.validate(records, { tank: {} });
  assert.equal(checked.ok, true);
  assert.equal(checked.records.length, 4100);
});

test('detached persistence rejects corrupted control state instead of silently defaulting it', () => {
  const invalid = state();
  invalid.control = { thr: 1.5, ig: true };
  assert.equal(Persistence.validate([invalid]).reason, 'detached-control-throttle');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../src/flight/DetachedVesselSystem.js');
const System = globalThis.DetachedVesselSystem;

const vessel = (id, overrides = {}) => ({
  id, name: id, type: 'stage', bodyId: 1,
  position: [7000, 0, 0], velocity: [0, Math.sqrt(398600 / 7000), 0],
  attitude: [0, 0, 0, 1], angularVelocity: [0, 0.001, 0],
  mass: 1200, radius: 2, parts: [{ id: 'tank' }],
  parentId: null, createdAt: 0, updatedAt: 0, status: 'active',
  simulationMode: 'orbital', ...overrides
});

test('world creation rejects duplicate vessel identities and invalid physical states', () => {
  assert.equal(System.createWorld([vessel('a'), vessel('a')], 'a', 0).reason, 'duplicate-id');
  assert.equal(System.createWorld([vessel('bad', { velocity: [0, NaN, 0] })], null, 0).reason, 'velocity');
  assert.equal(System.createWorld([vessel('a')], 'a', -1).reason, 'simulation-time');
});

test('active-vessel switching changes only the control identity, not vessel state', () => {
  const source = vessel('booster'), target = vessel('upper-stage', {
    position: [8000, 10, 20], velocity: [1, 2, 3], attitude: [0.1, 0.2, 0.3, 0.9]
  });
  const built = System.createWorld([source, target], 'booster', 100);
  assert.equal(built.ok, true);
  const before = JSON.stringify(built.world.vessels);
  assert.equal(System.setActive(built.world, 'upper-stage').ok, true);
  assert.equal(built.world.activeVesselId, 'upper-stage');
  assert.equal(JSON.stringify(built.world.vessels), before);
  assert.equal(System.setActive(built.world, 'missing').reason, 'unknown-vessel');
});

test('orbital propagation advances every active vessel and preserves landed entities', () => {
  const landed = vessel('landed', { status: 'landed', simulationMode: 'landed' });
  const orbiting = vessel('orbiting');
  const built = System.createWorld([landed, orbiting], 'orbiting', 0);
  const next = System.propagateWorld(built.world, 60, { 1: 398600 });
  assert.equal(next.ok, true);
  assert.equal(next.world.simulationTime, 60);
  assert.deepEqual(next.world.vessels[0].position, landed.position);
  assert.notDeepEqual(next.world.vessels[1].position, orbiting.position);
  assert.ok(Math.abs(Math.hypot(...next.world.vessels[1].attitude) - 1) < 1e-12);
});

test('advanceTo is monotonic, bounded, and serializes a restorable world clock', () => {
  const built = System.createWorld([vessel('a'), vessel('b')], 'b', 120);
  const moved = System.advanceTo(built.world, 600, { 1: 398600 });
  assert.equal(moved.ok, true);
  assert.equal(moved.world.simulationTime, 600);
  assert.equal(System.advanceTo(moved.world, 599, { 1: 398600 }).reason, 'time-reversal');
  assert.equal(System.advanceTo(moved.world, 200601, { 1: 398600 }).reason, 'catch-up-limit');
  const serialized = System.serialize(moved.world);
  assert.equal(serialized.ok, true);
  const restored = System.restore(serialized.data);
  assert.equal(restored.ok, true);
  assert.equal(restored.world.activeVesselId, 'b');
  assert.equal(restored.world.simulationTime, 600);
  assert.equal(restored.world.vessels.length, 2);
});

test('launch aborts before teardown when the active vessel cannot be persisted', () => {
  const html = require('node:fs').readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const launchStart = html.indexOf('function launch(){');
  const launchEnd = html.indexOf('\nfunction jet(c)', launchStart);
  assert.ok(launchStart >= 0 && launchEnd > launchStart, 'launch function must remain available');
  const launch = html.slice(launchStart, launchEnd);
  const guard = launch.indexOf('!persistActiveVesselForSwitch()');
  const teardown = launch.indexOf('sF.remove(rkg);disposeObj(rkg)');
  assert.ok(guard >= 0, 'launch must check persistence before replacing the active vessel');
  assert.ok(teardown > guard, 'failed persistence must return before old rocket teardown');
  assert.ok(launch.includes('已取消本次发射'), 'failed persistence must clearly abort launch');
});

test('active vessel persistence validates the complete snapshot before mutating the scene', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const start = html.indexOf('function persistActiveVesselForSwitch(){');
  const end = html.indexOf('\nfunction switchDetachedVessel(', start);
  assert.ok(start >= 0 && end > start, 'persistence handoff must remain defined');
  const handoff = html.slice(start, end);
  const validate = handoff.indexOf('DetachedVesselPersistence.validate(');
  const addToScene = handoff.indexOf('sF.add(group);DB.push(record)');
  const destroyOld = handoff.indexOf('disposeObj(rkg)');
  assert.ok(validate >= 0, 'captured vessel snapshot must be validated');
  assert.ok(addToScene > validate, 'invalid snapshots must not be registered as persistent vessels');
  assert.ok(handoff.indexOf('group.add(mg)') > validate, 'failed validation must not detach the active model from its live root');
  assert.ok(destroyOld > addToScene, 'old active scene is torn down only after the persistent record is committed');
  assert.ok(handoff.includes('if(!checked.ok||checked.records.length!==1||!BD[record.b])return false'));
  assert.ok(handoff.includes('if(!live.length||!BD[S.b]||!Number.isFinite(S.t)||S.t<0)return false'));
});

test('vessel switch reconstructs target before handing off the active vessel', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const start = html.indexOf('function switchDetachedVessel(id){');
  const end = html.indexOf('\nfunction serializeFlightSnapshot()', start);
  assert.ok(start >= 0 && end > start, 'vessel switch function must remain available');
  const handoff = html.slice(start, end);
  const build = handoff.indexOf('for(const sp of target.parts)');
  const validate = handoff.indexOf('DetachedVesselPersistence.validate(');
  const persist = handoff.indexOf('persistActiveVesselForSwitch()');
  const consume = handoff.indexOf('DB.splice(targetIndex,1)');
  assert.ok(validate >= 0 && build > validate, 'target data must be validated before reconstruction');
  assert.ok(persist > build && consume > persist, 'target is only removed after reconstruction and active-vessel persistence succeed');
  assert.ok(handoff.includes('目标航天器模型重建失败，原飞船保持不变'));
  assert.ok(handoff.includes('nextFP.length!==target.parts.length'));
});

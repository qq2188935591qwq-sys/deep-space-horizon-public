import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../src/flight/OrbitalPropagator.js');
const { propagate } = globalThis.OrbitalPropagator;
const mu = 398600.4418;

test('universal-variable propagator follows a circular orbit analytically', () => {
  const radius = 7000, speed = Math.sqrt(mu / radius), dt = 600;
  const angle = Math.sqrt(mu / (radius ** 3)) * dt;
  const result = propagate([radius, 0, 0], [0, speed, 0], mu, dt);
  assert.equal(result.ok, true);
  assert.ok(Math.abs(result.position[0] - radius * Math.cos(angle)) < 1e-7);
  assert.ok(Math.abs(result.position[1] - radius * Math.sin(angle)) < 1e-7);
  assert.ok(Math.abs(result.velocity[0] + speed * Math.sin(angle)) < 1e-9);
  assert.ok(Math.abs(result.velocity[1] - speed * Math.cos(angle)) < 1e-9);
});

test('elliptical propagation conserves specific orbital energy and angular momentum', () => {
  const r = [8000, 0, 0], v = [0, 6.2, 2.1];
  const energy = a => (a[1][0] ** 2 + a[1][1] ** 2 + a[1][2] ** 2) / 2 - mu / Math.hypot(...a[0]);
  const angular = a => [
    a[0][1] * a[1][2] - a[0][2] * a[1][1],
    a[0][2] * a[1][0] - a[0][0] * a[1][2],
    a[0][0] * a[1][1] - a[0][1] * a[1][0]
  ];
  const h0 = angular([r, v]), e0 = energy([r, v]);
  const moved = propagate(r, v, mu, 7200);
  assert.equal(moved.ok, true);
  assert.ok(Math.abs(energy([moved.position, moved.velocity]) - e0) < 1e-9);
  const h1 = angular([moved.position, moved.velocity]);
  assert.ok(Math.hypot(h1[0] - h0[0], h1[1] - h0[1], h1[2] - h0[2]) < 1e-7);
});

test('hyperbolic propagation remains finite and supports reverse-time round trips', () => {
  const r = [7000, 0, 0], v = [0, 12.5, 1.2];
  const out = propagate(r, v, mu, 1800);
  assert.equal(out.ok, true);
  const back = propagate(out.position, out.velocity, mu, -1800);
  assert.equal(back.ok, true);
  assert.ok(Math.hypot(back.position[0] - r[0], back.position[1] - r[1], back.position[2] - r[2]) < 1e-6);
  assert.ok(Math.hypot(back.velocity[0] - v[0], back.velocity[1] - v[1], back.velocity[2] - v[2]) < 1e-9);
});

test('propagator rejects malformed states and non-positive gravitational parameters', () => {
  assert.equal(propagate([0, 0, 0], [0, 1, 0], mu, 1).reason, 'radius');
  assert.equal(propagate([1, 2], [0, 1, 0], mu, 1).reason, 'state');
  assert.equal(propagate([1, 2, 3], [0, 1, 0], 0, 1).reason, 'state');
});

test('periapsis classifier detects atmospheric-crossing ellipses before they descend', () => {
  const circularRadius = 7000;
  const circular = propagate([circularRadius, 0, 0], [0, Math.sqrt(mu / circularRadius), 0], mu, 0);
  assert.ok(Math.abs(globalThis.OrbitalPropagator.periapsis(circular.position, circular.velocity, mu) - circularRadius) < 1e-9);

  const a = 10000, e = 0.3, apoapsis = a * (1 + e);
  const speedAtApoapsis = Math.sqrt(mu * (2 / apoapsis - 1 / a));
  const rp = globalThis.OrbitalPropagator.periapsis([apoapsis, 0, 0], [0, speedAtApoapsis, 0], mu);
  assert.ok(Math.abs(rp - a * (1 - e)) < 1e-8);
  assert.equal(globalThis.OrbitalPropagator.periapsis([7000, 0, 0], [1, 0, 0], mu), 0);
});

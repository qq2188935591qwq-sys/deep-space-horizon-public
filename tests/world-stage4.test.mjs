import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AtmosphereSystem = require('../src/world/AtmosphereSystem.js');
const PlanetRenderer = require('../src/world/PlanetRenderer.js');

test('AtmosphereSystem provides Rayleigh-Mie scattering and density profiles across solar system', () => {
  const atmo = AtmosphereSystem.createAtmosphereSystem();
  const earthProf = atmo.getAtmosphereProfile({ type: 'earth', atm: [1.225, 8500, 100000] });
  assert.ok(earthProf);
  assert.equal(earthProf.scaleHeight, 8500);

  const scatSurface = atmo.computeScatteringFactors({ type: 'earth', atm: [1.225, 8500, 100000] }, 0);
  assert.equal(scatSurface.density, 1.0);
  assert.ok(scatSurface.rayleigh[2] > scatSurface.rayleigh[0]); // Rayleigh blue scatter dominance

  const scatHigh = atmo.computeScatteringFactors({ type: 'earth', atm: [1.225, 8500, 100000] }, 50000);
  assert.ok(scatHigh.density < scatSurface.density);
});

test('PlanetRenderer selects appropriate render mode based on camera altitude relative to body radius', () => {
  const pr = PlanetRenderer.createPlanetRenderer();
  assert.equal(pr.selectRenderMode(500000, 6.371e6), 'far_sphere');
  assert.equal(pr.selectRenderMode(50000, 6.371e6), 'terrain_lod');
});

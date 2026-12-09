/**
 * AtmosphereSystem — Per-body continuous atmosphere, Rayleigh-Mie scattering, clouds, and haze.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DSHWorld = root.DSHWorld || {};
    root.DSHWorld.AtmosphereSystem = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BODY_ATM_PROFILES = {
    earth: { bR: [0.28, 0.68, 1.45], bM: [1.2, 0.76], scaleHeight: 8500, topAltitude: 100000, color: [0.34, 0.58, 1.0] },
    mars: { bR: [1.45, 0.62, 0.28], bM: [1.8, 0.65], scaleHeight: 11100, topAltitude: 80000, color: [1.0, 0.55, 0.35] },
    venus: { bR: [0.95, 0.82, 0.45], bM: [2.2, 0.85], scaleHeight: 15900, topAltitude: 150000, color: [1.0, 0.86, 0.5] },
    titan: { bR: [0.85, 0.52, 0.22], bM: [1.9, 0.80], scaleHeight: 9000, topAltitude: 100000, color: [1.0, 0.65, 0.3] },
    gas: { bR: [0.32, 0.52, 1.25], bM: [1.4, 0.72], scaleHeight: 27000, topAltitude: 400000, color: [0.85, 0.75, 0.6] },
    ice: { bR: [0.42, 0.72, 1.35], bM: [1.1, 0.70], scaleHeight: 9000, topAltitude: 60000, color: [0.82, 0.92, 1.0] },
  };

  function createAtmosphereSystem(options) {
    const opts = options || {};

    function getAtmosphereProfile(body) {
      if (!body) return BODY_ATM_PROFILES.earth;
      const ty = body.type || body.ty || 'rock';
      if (body.gas) return BODY_ATM_PROFILES.gas;
      return BODY_ATM_PROFILES[ty] || (body.atm ? {
        bR: [0.3, 0.6, 1.2],
        bM: [1.2, 0.75],
        scaleHeight: body.atm[1] || 8500,
        topAltitude: body.atm[2] || 100000,
        color: body.gl || [0.5, 0.7, 0.9],
      } : null);
    }

    function computeScatteringFactors(body, altMeters) {
      const prof = getAtmosphereProfile(body);
      if (!prof) return { density: 0, rayleigh: [0, 0, 0], mie: 0 };
      const alt = Math.max(0, Number(altMeters) || 0);
      const density = Math.exp(-alt / prof.scaleHeight);
      return {
        density,
        rayleigh: [prof.bR[0] * density, prof.bR[1] * density, prof.bR[2] * density],
        mie: prof.bM[0] * density,
      };
    }

    return {
      BODY_ATM_PROFILES,
      getAtmosphereProfile,
      computeScatteringFactors,
    };
  }

  return { createAtmosphereSystem, BODY_ATM_PROFILES };
});

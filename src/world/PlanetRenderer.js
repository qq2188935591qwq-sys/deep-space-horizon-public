/**
 * PlanetRenderer — Seamless transition between distant ray-traced planet spheres and local Cube-Sphere Quadtree terrain.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DSHWorld = root.DSHWorld || {};
    root.DSHWorld.PlanetRenderer = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createPlanetRenderer(options) {
    const opts = options || {};

    /**
     * Determines whether active body should render via far-field ray-traced shader sphere
     * or close-range Cube-Sphere Quadtree terrain streamer.
     */
    function selectRenderMode(altitudeMeters, bodyRadiusMeters) {
      const alt = Number(altitudeMeters) || 0;
      const r = Number(bodyRadiusMeters) || 6.371e6;
      if (alt > 200000 || alt > r * 0.25) {
        return 'far_sphere';
      }
      return 'terrain_lod';
    }

    return {
      selectRenderMode,
    };
  }

  return { createPlanetRenderer };
});

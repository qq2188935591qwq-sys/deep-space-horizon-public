/**
 * CoordinateSystem — Strict separation of Float64 Physics Space, Floating-Origin Render Local Space,
 * and Visual Distance Compression for distant interplanetary bodies.
 * Physics/gravity/orbits NEVER consume compressed visual coordinates.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DSHWorld = root.DSHWorld || {};
    root.DSHWorld.CoordinateSystem = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function vec64(x, y, z) {
    const out = new Float64Array(3);
    out[0] = x || 0;
    out[1] = y || 0;
    out[2] = z || 0;
    return out;
  }

  function add64(a, b, out) {
    const o = out || new Float64Array(3);
    o[0] = a[0] + b[0];
    o[1] = a[1] + b[1];
    o[2] = a[2] + b[2];
    return o;
  }

  function sub64(a, b, out) {
    const o = out || new Float64Array(3);
    o[0] = a[0] - b[0];
    o[1] = a[1] - b[1];
    o[2] = a[2] - b[2];
    return o;
  }

  function scale64(a, s, out) {
    const o = out || new Float64Array(3);
    o[0] = a[0] * s;
    o[1] = a[1] * s;
    o[2] = a[2] * s;
    return o;
  }

  function len64(a) {
    return Math.hypot(a[0], a[1], a[2]);
  }

  /**
   * Computes nonlinear visual distance compression ONLY for distant background bodies
   * (e.g., interplanetary Sun/planets in far-field pass) while keeping local near-field 1:1.
   * Near distances (< nearKneeMeters) are strictly uncompressed (ratio === 1.0).
   */
  function compressVisualDistance(realDistMeters, nearKneeMeters, maxVisualSpanMeters) {
    const d = Math.max(0, Number(realDistMeters) || 0);
    const knee = Math.max(1, Number(nearKneeMeters) || 2e7);
    const maxVis = Math.max(knee * 2, Number(maxVisualSpanMeters) || 2e10);
    if (d <= knee) return d;
    const excess = (d - knee) / knee;
    // Smooth monotonic log-compression: preserves directional bearing & depth ordering
    const compressed = knee + Math.log1p(excess) * (maxVis * 0.12);
    return Math.min(d, compressed);
  }

  function createCoordinateSystem(options) {
    const opts = options || {};
    const worldScale = Number(opts.worldScale) > 0 ? Number(opts.worldScale) : 10;
    const tmpDelta = new Float64Array(3);

    /**
     * Converts calibrated mission-simulation body-relative coordinates into true 1:1 SI physics meters (Float64).
     */
    function simPosToRealMeters(simVec, out) {
      const o = out || new Float64Array(3);
      o[0] = (simVec[0] || 0) * worldScale;
      o[1] = (simVec[1] || 0) * worldScale;
      o[2] = (simVec[2] || 0) * worldScale;
      return o;
    }

    function realMetersToSimPos(realVec, out) {
      const o = out || [0, 0, 0];
      const inv = 1 / worldScale;
      o[0] = (realVec[0] || 0) * inv;
      o[1] = (realVec[1] || 0) * inv;
      o[2] = (realVec[2] || 0) * inv;
      return o;
    }

    /**
     * Converts Float64 world position -> Float32-safe Floating-Origin local render coordinates
     * by performing subtraction in Float64 before writing out.
     */
    function physicsToRenderLocal(worldPos64, originPos64, out, renderScale) {
      const scale = renderScale || 1;
      tmpDelta[0] = (worldPos64[0] - originPos64[0]) * scale;
      tmpDelta[1] = (worldPos64[1] - originPos64[1]) * scale;
      tmpDelta[2] = (worldPos64[2] - originPos64[2]) * scale;
      const o = out || [0, 0, 0];
      if (typeof o.set === 'function') {
        o.set(tmpDelta[0], tmpDelta[1], tmpDelta[2]);
      } else {
        o[0] = tmpDelta[0];
        o[1] = tmpDelta[1];
        o[2] = tmpDelta[2];
      }
      return o;
    }

    /**
     * Produces visually compressed placement ONLY for the far-field astronomical renderer.
     * Never used by gravity, SOI, trajectory prediction, or collision.
     */
    function projectFarBodyVisual(bodyHelioReal64, cameraHelioReal64, localRadiusMeters, outVec) {
      sub64(bodyHelioReal64, cameraHelioReal64, tmpDelta);
      const realDist = len64(tmpDelta);
      const o = outVec || [0, 0, 0];
      if (realDist < 1e-6) {
        o[0] = o[1] = o[2] = 0;
        return { vec: o, realDist: 0, visualDist: 0, compressionRatio: 1 };
      }
      const visDist = compressVisualDistance(realDist, Math.max((localRadiusMeters || 6.371e6) * 4, 2.5e7), 5e10);
      const scale = visDist / realDist;
      o[0] = tmpDelta[0] * scale;
      o[1] = tmpDelta[1] * scale;
      o[2] = tmpDelta[2] * scale;
      return { vec: o, realDist, visualDist: visDist, compressionRatio: scale };
    }

    return {
      WORLD_SCALE: worldScale,
      vec64,
      add64,
      sub64,
      scale64,
      len64,
      compressVisualDistance,
      simPosToRealMeters,
      realMetersToSimPos,
      physicsToRenderLocal,
      projectFarBodyVisual,
    };
  }

  return {
    vec64,
    add64,
    sub64,
    scale64,
    len64,
    compressVisualDistance,
    createCoordinateSystem,
  };
});

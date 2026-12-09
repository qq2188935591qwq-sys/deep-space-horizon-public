/**
 * FloatingOrigin — Dynamic Float64 world origin anchor for jitter-free WebGL Float32 rendering.
 * Keeps camera/active craft within small local coordinates relative to anchor across Solar System distances.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DSHWorld = root.DSHWorld || {};
    root.DSHWorld.FloatingOrigin = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createFloatingOrigin(options) {
    const opts = options || {};
    const thresholdMeters = Math.max(256, Number(opts.thresholdMeters) || 4096);
    const state = {
      bodyId: 1,
      anchor64: new Float64Array(3), // Body-relative Float64 anchor (in render/local metric units)
      helioAnchor64: new Float64Array(3), // Heliocentric Float64 anchor in real SI meters
      rebaseCount: 0,
      lastDeltaLen: 0,
      lastShift: new Float64Array(3),
    };

    const tmpDiff = new Float64Array(3);

    function setAnchor(bodyId, pos64, helioPos64) {
      state.bodyId = bodyId | 0;
      if (pos64) {
        state.anchor64[0] = pos64[0] || 0;
        state.anchor64[1] = pos64[1] || 0;
        state.anchor64[2] = pos64[2] || 0;
      }
      if (helioPos64) {
        state.helioAnchor64[0] = helioPos64[0] || 0;
        state.helioAnchor64[1] = helioPos64[1] || 0;
        state.helioAnchor64[2] = helioPos64[2] || 0;
      }
    }

    /**
     * Checks whether camera/subject world position has drifted beyond thresholdMeters from anchor64
     * (or changed parent body). If so, shifts anchor cleanly in Float64 and returns shift info.
     */
    function update(bodyId, subjectBodyPos64, subjectHelioReal64) {
      const bodyChanged = (bodyId | 0) !== state.bodyId;
      tmpDiff[0] = (subjectBodyPos64[0] || 0) - state.anchor64[0];
      tmpDiff[1] = (subjectBodyPos64[1] || 0) - state.anchor64[1];
      tmpDiff[2] = (subjectBodyPos64[2] || 0) - state.anchor64[2];
      const dist = Math.hypot(tmpDiff[0], tmpDiff[1], tmpDiff[2]);
      state.lastDeltaLen = dist;

      if (bodyChanged || dist > thresholdMeters) {
        state.lastShift[0] = bodyChanged ? 0 : tmpDiff[0];
        state.lastShift[1] = bodyChanged ? 0 : tmpDiff[1];
        state.lastShift[2] = bodyChanged ? 0 : tmpDiff[2];
        setAnchor(bodyId, subjectBodyPos64, subjectHelioReal64);
        state.rebaseCount++;
        return { rebased: true, bodyChanged, dist, shift: state.lastShift };
      }
      return { rebased: false, bodyChanged: false, dist, shift: null };
    }

    /**
     * Converts a Float64 body-relative coordinate into Float32 local scene offset (in-place, zero GC).
     */
    function toLocal(bodyPos64, out) {
      const dx = (bodyPos64[0] || 0) - state.anchor64[0];
      const dy = (bodyPos64[1] || 0) - state.anchor64[1];
      const dz = (bodyPos64[2] || 0) - state.anchor64[2];
      if (!out) return [dx, dy, dz];
      if (typeof out.set === 'function') out.set(dx, dy, dz);
      else {
        out[0] = dx;
        out[1] = dy;
        out[2] = dz;
      }
      return out;
    }

    return {
      thresholdMeters,
      state,
      setAnchor,
      update,
      toLocal,
      getStats() {
        return {
          bodyId: state.bodyId,
          anchor: [state.anchor64[0], state.anchor64[1], state.anchor64[2]],
          rebaseCount: state.rebaseCount,
          lastDeltaLen: state.lastDeltaLen,
        };
      },
    };
  }

  return { createFloatingOrigin };
});

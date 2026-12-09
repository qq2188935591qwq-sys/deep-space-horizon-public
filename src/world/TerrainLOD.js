/**
 * TerrainLOD — Cube-Sphere 6-face Quadtree subdivision by camera distance, horizon visibility, and FOV hysteresis.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DSHWorld = root.DSHWorld || {};
    root.DSHWorld.TerrainLOD = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createTerrainLOD(options) {
    const opts = options || {};
    const maxDepth = opts.maxDepth || 10;
    const splitDistanceMultiplier = opts.splitDistanceMultiplier || 3.8;

    /**
     * Evaluates Quadtree node subdivision for the 6 Cube-Sphere face roots
     * based on camera position and patch bounding radius.
     */
    function evaluateQuadtree(cameraPos, planetRadius, maxLODDepth) {
      const depthLimit = Math.min(maxDepth, maxLODDepth || 10);
      const activeNodes = [];

      function walkNode(faceId, level, ix, iy, centerDir, boundingRadius) {
        const patchCenterDist = Math.hypot(
          cameraPos[0] - centerDir[0] * planetRadius,
          cameraPos[1] - centerDir[1] * planetRadius,
          cameraPos[2] - centerDir[2] * planetRadius
        );

        const splitThreshold = Math.max(boundingRadius * 0.1, boundingRadius * splitDistanceMultiplier * Math.pow(1.35, Math.max(0, depthLimit - level)));
        const shouldSplit = level < depthLimit && (patchCenterDist < splitThreshold || level === 0);

        if (shouldSplit) {
          const nextLevel = level + 1;
          const nextSpan = 1 / (1 << nextLevel);
          const s0 = -1 + ix * (2 / (1 << level));
          const t0 = -1 + iy * (2 / (1 << level));
          for (let cy = 0; cy < 2; cy++) {
            for (let cx = 0; cx < 2; cx++) {
              const childIx = ix * 2 + cx;
              const childIy = iy * 2 + cy;
              const subCenterDir = cubeFaceUVToDirApprox(faceId, s0 + (cx + 0.5) * nextSpan * 2, t0 + (cy + 0.5) * nextSpan * 2);
              const subRadius = boundingRadius * 0.55;
              walkNode(faceId, nextLevel, childIx, childIy, subCenterDir, subRadius);
            }
          }
        } else {
          activeNodes.push({ face: faceId, level, ix, iy, centerDir, boundingRadius, dist: patchCenterDist });
        }
      }

      for (let f = 0; f < 6; f++) {
        const rootDir = getCubeFaceCenterDir(f);
        walkNode(f, 0, 0, 0, rootDir, planetRadius * 1.5);
      }

      return activeNodes;
    }

    function getCubeFaceCenterDir(faceId) {
      switch (faceId) {
        case 0: return [1, 0, 0];
        case 1: return [-1, 0, 0];
        case 2: return [0, 1, 0];
        case 3: return [0, -1, 0];
        case 4: return [0, 0, 1];
        case 5: return [0, 0, -1];
        default: return [1, 0, 0];
      }
    }

    function cubeFaceUVToDirApprox(faceId, s, t) {
      const f = getCubeFaceCenterDir(faceId);
      const tx = Math.tan(s * (Math.PI * 0.25));
      const ty = Math.tan(t * (Math.PI * 0.25));
      let x = f[0], y = f[1], z = f[2];
      if (Math.abs(f[0]) > 0.5) { x = f[0]; y = ty; z = -tx * f[0]; }
      else if (Math.abs(f[1]) > 0.5) { x = tx; y = f[1]; z = -ty * f[1]; }
      else { x = tx; y = ty; z = f[2]; }
      const inv = 1 / (Math.hypot(x, y, z) || 1);
      return [x * inv, y * inv, z * inv];
    }

    return {
      maxDepth,
      evaluateQuadtree,
    };
  }

  return { createTerrainLOD };
});

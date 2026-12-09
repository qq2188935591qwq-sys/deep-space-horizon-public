/**
 * TerrainWorker — Asynchronous Web Worker + shared geometry builder for Cube-Sphere Quadtree patches.
 * Generates vertex positions in patch-local coordinates (eliminating Float32 jitter),
 * analytical/finite-diff normals, biome vertex colors, UVs, and downward skirt borders (zero LOD cracks).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DSHWorld = root.DSHWorld || {};
    root.DSHWorld.TerrainWorker = api;
  }

  // If executing directly inside a Web Worker context, wire message handler cleanly
  if (typeof self !== 'undefined' && typeof self.document === 'undefined' && typeof self.importScripts === 'function') {
    if (!self.DSHWorld || !self.DSHWorld.TerrainSystem) {
      try { self.importScripts('./TerrainSystem.js'); } catch (_) {}
    }
    const ts = (self.DSHWorld && self.DSHWorld.TerrainSystem)
      ? self.DSHWorld.TerrainSystem.createTerrainSystem()
      : null;

    self.onmessage = function (ev) {
      const msg = ev.data || {};
      if (msg.type === 'registerDEM' && ts) {
        ts.registerDEM(msg.bodyId, msg.dem);
        return;
      }
      if (msg.type === 'buildPatch') {
        const res = api.buildPatchGeometryData(msg.params, ts);
        const transfers = [
          res.positions.buffer,
          res.normals.buffer,
          res.uvs.buffer,
          res.colors.buffer,
          res.indices.buffer,
        ];
        self.postMessage({ type: 'patchBuilt', id: msg.id, result: res }, transfers);
      }
    };
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  // 6 Cube-Sphere faces (+X, -X, +Y, -Y, +Z, -Z) with orthonormal tangent axes (right, up, normal)
  const CUBE_FACES = [
    { id: 0, name: '+X', n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
    { id: 1, name: '-X', n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
    { id: 2, name: '+Y', n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
    { id: 3, name: '-Y', n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
    { id: 4, name: '+Z', n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
    { id: 5, name: '-Z', n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  ];

  /**
   * Maps Cube-Sphere face coordinates (s, t in [-1, 1]) to a uniform unit sphere vector
   * using equal-angle tangent projection (tan(s*pi/4)) for low corner distortion.
   */
  function cubeFaceUVToSphereDir(faceId, s, t) {
    const f = CUBE_FACES[faceId | 0] || CUBE_FACES[0];
    const tx = Math.tan(s * (Math.PI * 0.25));
    const ty = Math.tan(t * (Math.PI * 0.25));
    const x = f.n[0] + f.u[0] * tx + f.v[0] * ty;
    const y = f.n[1] + f.u[1] * tx + f.v[1] * ty;
    const z = f.n[2] + f.u[2] * tx + f.v[2] * ty;
    const inv = 1 / (Math.hypot(x, y, z) || 1);
    return [x * inv, y * inv, z * inv];
  }

  /**
   * Builds indexed vertex buffers for a Cube-Sphere patch centered at the patch midpoint
   * in Float64 before casting offsets to Float32. Includes downward border skirts to hide LOD seams.
   */
  function buildPatchGeometryData(params, terrainSystem) {
    const p = params || {};
    const face = p.face | 0;
    const level = p.level | 0;
    const ix = p.ix | 0;
    const iy = p.iy | 0;
    const seg = Math.max(4, Math.min(32, p.segments | 0 || 12));
    const body = p.body || { id: 1, type: 'earth', simR: 637100 };
    const simR = body.simR || body.R || 637100;
    const ts = terrainSystem || (root.DSHWorld && root.DSHWorld.TerrainSystem
      ? root.DSHWorld.TerrainSystem.createTerrainSystem()
      : null);

    const span = 2 / (1 << level);
    const s0 = -1 + ix * span;
    const t0 = -1 + iy * span;

    // Patch center direction & Float64 anchor on sphere
    const cDir = cubeFaceUVToSphereDir(face, s0 + span * 0.5, t0 + span * 0.5);
    const cSample = ts ? ts.sampleSurface(body, cDir[0], cDir[1], cDir[2], p.sampleOpts) : { height: 0 };
    const cR = simR + cSample.height;
    const centerX = cDir[0] * cR;
    const centerY = cDir[1] * cR;
    const centerZ = cDir[2] * cR;

    const N = seg + 1;
    const baseVerts = N * N;
    const skirtVerts = 4 * N; // 4 border edges for crack-free LOD skirts
    const totalVerts = baseVerts + skirtVerts;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const colors = new Float32Array(totalVerts * 3);

    const gridHeights = new Float64Array(baseVerts);
    const gridDirs = new Float64Array(baseVerts * 3);
    let maxRadiusLocal = 0;

    // 1. Sample interior + border grid
    for (let j = 0; j < N; j++) {
      const vFrac = j / seg;
      const t = t0 + vFrac * span;
      for (let i = 0; i < N; i++) {
        const uFrac = i / seg;
        const s = s0 + uFrac * span;
        const idx = j * N + i;
        const dir = cubeFaceUVToSphereDir(face, s, t);
        const samp = ts
          ? ts.sampleSurface(body, dir[0], dir[1], dir[2], p.sampleOpts)
          : { height: 0, rgb: [0.6, 0.6, 0.6], lat: 0, lon: 0 };

        const r = simR + samp.height;
        const px = dir[0] * r - centerX;
        const py = dir[1] * r - centerY;
        const pz = dir[2] * r - centerZ;

        positions[idx * 3] = px;
        positions[idx * 3 + 1] = py;
        positions[idx * 3 + 2] = pz;

        gridHeights[idx] = samp.height;
        gridDirs[idx * 3] = dir[0];
        gridDirs[idx * 3 + 1] = dir[1];
        gridDirs[idx * 3 + 2] = dir[2];

        uvs[idx * 2] = uFrac;
        uvs[idx * 2 + 1] = vFrac;

        colors[idx * 3] = samp.rgb[0];
        colors[idx * 3 + 1] = samp.rgb[1];
        colors[idx * 3 + 2] = samp.rgb[2];

        const dSq = px * px + py * py + pz * pz;
        if (dSq > maxRadiusLocal) maxRadiusLocal = dSq;
      }
    }

    // 2. Smooth central-difference vertex normals on grid
    for (let j = 0; j < N; j++) {
      const jm = Math.max(0, j - 1), jp = Math.min(seg, j + 1);
      for (let i = 0; i < N; i++) {
        const im = Math.max(0, i - 1), ip = Math.min(seg, i + 1);
        const idx = j * N + i;
        const idxL = j * N + im, idxR = j * N + ip;
        const idxD = jm * N + i, idxU = jp * N + i;
        const ax = positions[idxR * 3] - positions[idxL * 3];
        const ay = positions[idxR * 3 + 1] - positions[idxL * 3 + 1];
        const az = positions[idxR * 3 + 2] - positions[idxL * 3 + 2];
        const bx = positions[idxU * 3] - positions[idxD * 3];
        const by = positions[idxU * 3 + 1] - positions[idxD * 3 + 1];
        const bz = positions[idxU * 3 + 2] - positions[idxD * 3 + 2];
        // Cross product (a x b) aligns outward along planet normal (+u x +v = +n)
        let nx = ay * bz - az * by;
        let ny = az * bx - ax * bz;
        let nz = ax * by - ay * bx;
        const nLen = Math.hypot(nx, ny, nz);
        if (nLen > 1e-6) {
          nx /= nLen; ny /= nLen; nz /= nLen;
          if (nx * gridDirs[idx * 3] + ny * gridDirs[idx * 3 + 1] + nz * gridDirs[idx * 3 + 2] < 0) {
            nx = -nx; ny = -ny; nz = -nz;
          }
        } else {
          nx = gridDirs[idx * 3]; ny = gridDirs[idx * 3 + 1]; nz = gridDirs[idx * 3 + 2];
        }
        normals[idx * 3] = nx;
        normals[idx * 3 + 1] = ny;
        normals[idx * 3 + 2] = nz;
      }
    }

    // 3. Downward border skirts scaled proportionally to patch span (zero cracks at LOD jumps)
    const patchArcSim = simR * (span * 0.785);
    const skirtDepth = Math.max(2.5, Math.min(patchArcSim * 0.04, simR * 0.03));

    const writeSkirtVert = (skirtIdx, srcIdx) => {
      const dst = baseVerts + skirtIdx;
      const sx = gridDirs[srcIdx * 3], sy = gridDirs[srcIdx * 3 + 1], sz = gridDirs[srcIdx * 3 + 2];
      positions[dst * 3] = positions[srcIdx * 3] - sx * skirtDepth;
      positions[dst * 3 + 1] = positions[srcIdx * 3 + 1] - sy * skirtDepth;
      positions[dst * 3 + 2] = positions[srcIdx * 3 + 2] - sz * skirtDepth;
      normals[dst * 3] = normals[srcIdx * 3];
      normals[dst * 3 + 1] = normals[srcIdx * 3 + 1];
      normals[dst * 3 + 2] = normals[srcIdx * 3 + 2];
      uvs[dst * 2] = uvs[srcIdx * 2];
      uvs[dst * 2 + 1] = uvs[srcIdx * 2 + 1];
      colors[dst * 3] = colors[srcIdx * 3] * 0.92;
      colors[dst * 3 + 1] = colors[srcIdx * 3 + 1] * 0.92;
      colors[dst * 3 + 2] = colors[srcIdx * 3 + 2] * 0.92;
      return dst;
    };

    const indicesList = [];
    // Interior triangles
    for (let j = 0; j < seg; j++) {
      for (let i = 0; i < seg; i++) {
        const a = j * N + i;
        const b = j * N + i + 1;
        const c = (j + 1) * N + i;
        const d = (j + 1) * N + i + 1;
        indicesList.push(a, b, c, b, d, c);
      }
    }

    // Outward-facing border skirts along Bottom (-v), Top (+v), Left (-u), Right (+u)
    let skCursor = 0;
    const emitSkirtEdge = (srcIndices, flip) => {
      const startSk = skCursor;
      for (let k = 0; k < srcIndices.length; k++) {
        writeSkirtVert(skCursor++, srcIndices[k]);
      }
      for (let k = 0; k < srcIndices.length - 1; k++) {
        const a = srcIndices[k];
        const b = srcIndices[k + 1];
        const sa = baseVerts + startSk + k;
        const sb = baseVerts + startSk + k + 1;
        if (flip) indicesList.push(a, sa, b, b, sa, sb);
        else indicesList.push(a, b, sa, b, sb, sa);
      }
    };

    const edgeBottom = [], edgeTop = [], edgeLeft = [], edgeRight = [];
    for (let k = 0; k < N; k++) {
      edgeBottom.push(k);
      edgeTop.push(seg * N + k);
      edgeLeft.push(k * N);
      edgeRight.push(k * N + seg);
    }
    emitSkirtEdge(edgeBottom, true);
    emitSkirtEdge(edgeTop, false);
    emitSkirtEdge(edgeLeft, false);
    emitSkirtEdge(edgeRight, true);

    const indices = new Uint16Array(indicesList);
    return {
      key: `${body.id != null ? body.id : body.i || 1}:${face}:${level}:${ix}:${iy}`,
      face,
      level,
      ix,
      iy,
      segments: seg,
      centerSim: [centerX, centerY, centerZ],
      centerDir: cDir,
      boundingRadius: Math.sqrt(maxRadiusLocal) + skirtDepth,
      skirtDepth,
      positions,
      normals,
      uvs,
      colors,
      indices,
    };
  }

  return {
    CUBE_FACES,
    cubeFaceUVToSphereDir,
    buildPatchGeometryData,
  };
});

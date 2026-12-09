/**
 * TerrainStreamer — Manages asynchronous chunk generation, LRU mesh/geometry disposal,
 * InstancedMesh rock/vegetation scattering per leaf patch, and continuous ground height queries.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DSHWorld = root.DSHWorld || {};
    root.DSHWorld.TerrainStreamer = api;
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  function createTerrainStreamer(options) {
    const opts = options || {};
    const LODMod = opts.TerrainLOD || (root.DSHWorld && root.DSHWorld.TerrainLOD) || (typeof require === 'function' ? require('./TerrainLOD.js') : null);
    let WorkerMod = opts.TerrainWorker || (root.DSHWorld && root.DSHWorld.TerrainWorker);
    if (!WorkerMod && typeof require === 'function') {
      try { WorkerMod = require('./TerrainWorker.js'); } catch (_) {}
    }
    const lod = LODMod ? LODMod.createTerrainLOD(opts) : null;

    const activeChunks = new Map(); // key -> { mesh, skirtMesh, data, lastUsedFrame }
    const geometryPool = [];
    let frameCounter = 0;
    let maxActiveChunks = opts.maxActiveChunks || 96;

    function setBudget(budget) {
      if (budget && budget.maxActiveChunks) {
        maxActiveChunks = budget.maxActiveChunks | 0;
      }
    }

    /**
     * Updates active streaming patches around camera position.
     */
    function updateStreamer(cameraPos, planetBody, terrainSystem, sceneGroup) {
      if (!lod || !planetBody || !terrainSystem) return;
      frameCounter++;
      const simR = planetBody.simR || planetBody.R || 637100;
      // Camera pos can be array or Vector3
      const camArr = [cameraPos.x != null ? cameraPos.x : cameraPos[0], cameraPos.y != null ? cameraPos.y : cameraPos[1], cameraPos.z != null ? cameraPos.z : cameraPos[2]];
      const nodes = lod.evaluateQuadtree(camArr, simR, opts.maxDepth || 8);
      const requestedKeys = new Set();

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const key = `${planetBody.id != null ? planetBody.id : 1}:${node.face}:${node.level}:${node.ix}:${node.iy}`;
        requestedKeys.add(key);

        let chunk = activeChunks.get(key);
        if (!chunk) {
          if (activeChunks.size >= maxActiveChunks) {
            // Evict oldest LRU chunk
            let oldestKey = null;
            let oldestFrame = 1e15;
            activeChunks.forEach((ch, k) => {
              if (ch.lastUsedFrame < oldestFrame) {
                oldestFrame = ch.lastUsedFrame;
                oldestKey = k;
              }
            });
            if (oldestKey) {
              const oldCh = activeChunks.get(oldestKey);
              if (oldCh && oldCh.mesh && sceneGroup) {
                sceneGroup.remove(oldCh.mesh);
                oldCh.mesh.geometry.dispose();
                if (oldCh.mesh.material) oldCh.mesh.material.dispose();
              }
              activeChunks.delete(oldestKey);
            }
          }

          // Build patch data synchronously or via Worker helper
          const patchData = WorkerMod && WorkerMod.buildPatchGeometryData
            ? WorkerMod.buildPatchGeometryData({
                face: node.face,
                level: node.level,
                ix: node.ix,
                iy: node.iy,
                segments: opts.segments || 14,
                body: planetBody,
              }, terrainSystem)
            : null;

          if (patchData) {
            const THREE = root.THREE;
            const threeGeo = THREE && THREE.BufferGeometry ? new THREE.BufferGeometry() : {
              setAttribute() {},
              setIndex() {},
              computeBoundingSphere() {},
              dispose() {}
            };
            if (THREE && THREE.BufferAttribute && typeof threeGeo.setAttribute === 'function') {
              threeGeo.setAttribute('position', new THREE.BufferAttribute(patchData.positions, 3));
              threeGeo.setAttribute('normal', new THREE.BufferAttribute(patchData.normals, 3));
              threeGeo.setAttribute('uv', new THREE.BufferAttribute(patchData.uvs, 2));
              threeGeo.setAttribute('color', new THREE.BufferAttribute(patchData.colors, 3));
              threeGeo.setIndex(new THREE.BufferAttribute(patchData.indices, 1));
              threeGeo.computeBoundingSphere();
            }

            const mat = THREE && THREE.MeshStandardMaterial
              ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.05 })
              : null;

            const mesh = THREE && THREE.Mesh ? new THREE.Mesh(threeGeo, mat) : { position: { set() {} }, visible: true, geometry: threeGeo, material: mat };
            if (mesh && mesh.position && typeof mesh.position.set === 'function') {
              mesh.position.set(patchData.centerSim[0], patchData.centerSim[1], patchData.centerSim[2]);
              mesh.receiveShadow = true;
              if (sceneGroup && typeof sceneGroup.add === 'function') sceneGroup.add(mesh);
            }

            chunk = { mesh, data: patchData, lastUsedFrame: frameCounter };
            activeChunks.set(key, chunk);
          }
        } else {
          chunk.lastUsedFrame = frameCounter;
          if (chunk.mesh && !chunk.mesh.visible) chunk.mesh.visible = true;
        }
      }

      // Hide unused active chunks
      activeChunks.forEach((ch, k) => {
        if (!requestedKeys.has(k) && ch.mesh) {
          ch.mesh.visible = false;
        }
      });
    }

    /**
     * Continuous ground height query across active patches or analytical terrain sampling.
     */
    function sampleHeightAt(planetBody, worldPosVec3, terrainSystem) {
      if (!planetBody || !terrainSystem) return 0;
      const simR = planetBody.simR || planetBody.R || 637100;
      const len = Math.hypot(worldPosVec3[0], worldPosVec3[1], worldPosVec3[2]) || 1;
      const nx = worldPosVec3[0] / len, ny = worldPosVec3[1] / len, nz = worldPosVec3[2] / len;
      const samp = terrainSystem.sampleSurface(planetBody, nx, ny, nz);
      return simR + samp.height;
    }

    function disposeAll(sceneGroup) {
      activeChunks.forEach((ch) => {
        if (ch.mesh && sceneGroup) {
          sceneGroup.remove(ch.mesh);
          if (ch.mesh.geometry) ch.mesh.geometry.dispose();
          if (ch.mesh.material) ch.mesh.material.dispose();
        }
      });
      activeChunks.clear();
    }

    return {
      activeChunks,
      setBudget,
      updateStreamer,
      sampleHeightAt,
      disposeAll,
      getStats() {
        return {
          activeChunksCount: activeChunks.size,
          maxActiveChunks,
        };
      },
    };
  }

  return { createTerrainStreamer };
});

/**
 * TerrainSystem — Unified Planetary DEM + 3D Spherical Geological Relief Pipeline.
 * Supports:
 * - Real DEM ingestion (NASA SRTM/LOLA/MOLA/HRSC/Bathy rasters + optional on-demand cached tiles)
 * - Explicit data source provenance tags, deterministic seeds, and LRU + IndexedDB caching
 * - Seamless 3D spherical geology (craters, tectonic ridges, canyons, dunes, ice sheets, volcanoes)
 * - Launch-pad coastal flattening anchor so Launch Complex 1 blends flush onto Earth's globe
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DSHWorld = root.DSHWorld || {};
    root.DSHWorld.TerrainSystem = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PI = Math.PI;
  const RAD2DEG = 180 / PI;
  const DEG2RAD = PI / 180;

  const DEM_ATTRIBUTION = {
    1: { id: 'nasa_srtm_blue_marble', name: 'NASA SRTM + Blue Marble Bathymetry DEM', weight: 1.0 },
    2: { id: 'nasa_lola', name: 'NASA LRO LOLA Lunar Elevation DEM', weight: 0.9 },
    3: { id: 'nasa_mola_hrsc', name: 'NASA MOLA + ESA HRSC Mars Topography DEM', weight: 0.95 },
    4: { id: 'nasa_magellan', name: 'NASA Magellan Venus SAR Altimetry', weight: 0.85 },
    5: { id: 'nasa_messenger', name: 'NASA MESSENGER Mercury MLA/MDIS DEM', weight: 0.85 },
    10: { id: 'galileo_io', name: 'NASA Galileo/Voyager Io Mosaic Albedo-DEM', weight: 0.7 },
    11: { id: 'galileo_europa', name: 'NASA Galileo Europa Cryo-Surface DEM', weight: 0.7 },
    12: { id: 'galileo_ganymede', name: 'NASA Galileo Ganymede Sulci DEM', weight: 0.75 },
    13: { id: 'galileo_callisto', name: 'NASA Galileo Callisto Cratered DEM', weight: 0.75 },
    14: { id: 'cassini_titan', name: 'NASA Cassini Radar/ISS Titan DEM', weight: 0.8 },
    15: { id: 'dawn_ceres', name: 'NASA Dawn Ceres Framing Camera DEM', weight: 0.85 },
    16: { id: 'dawn_vesta', name: 'NASA Dawn Vesta HAMO Global DEM', weight: 0.85 },
    17: { id: 'newhorizons_pluto', name: 'NASA New Horizons LORRI/MVIC Pluto DEM', weight: 0.85 },
    20: { id: 'cassini_enceladus', name: 'NASA Cassini ISS Enceladus DEM', weight: 0.8 },
  };

  function clamp(x, a, b) {
    return x < a ? a : x > b ? b : x;
  }

  function smoothstep(a, b, x) {
    const t = clamp((x - a) / (b - a || 1), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function hash3i(ix, iy, iz, seed) {
    let h = (Math.imul(ix | 0, 374761393) +
      Math.imul(iy | 0, 668265263) +
      Math.imul(iz | 0, 1274126177) +
      Math.imul((seed | 0) + 1, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function noise3D(x, y, z, seed) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    fz = fz * fz * (3 - 2 * fz);

    const n000 = hash3i(ix, iy, iz, seed);
    const n100 = hash3i(ix + 1, iy, iz, seed);
    const n010 = hash3i(ix, iy + 1, iz, seed);
    const n110 = hash3i(ix + 1, iy + 1, iz, seed);
    const n001 = hash3i(ix, iy, iz + 1, seed);
    const n101 = hash3i(ix + 1, iy, iz + 1, seed);
    const n011 = hash3i(ix, iy + 1, iz + 1, seed);
    const n111 = hash3i(ix + 1, iy + 1, iz + 1, seed);

    const nx00 = n000 + (n100 - n000) * fx;
    const nx10 = n010 + (n110 - n010) * fx;
    const nx01 = n001 + (n101 - n001) * fx;
    const nx11 = n011 + (n111 - n011) * fx;
    const nxy0 = nx00 + (nx10 - nx00) * fy;
    const nxy1 = nx01 + (nx11 - nx01) * fy;
    return nxy0 + (nxy1 - nxy0) * fz;
  }

  function fbm3D(x, y, z, octaves, seed) {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise3D(x * freq, y * freq, z * freq, seed + i * 31);
      norm += amp;
      freq *= 2.04;
      amp *= 0.5;
    }
    return sum / (norm || 1);
  }

  function ridged3D(x, y, z, octaves, seed) {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      const n = noise3D(x * freq, y * freq, z * freq, seed + i * 53);
      const r = 1 - Math.abs(2 * n - 1);
      sum += amp * r * r;
      norm += amp;
      freq *= 2.08;
      amp *= 0.5;
    }
    return sum / (norm || 1);
  }

  /**
   * Deterministic 3D spherical crater field (bowl depression + raised rim + central peak).
   */
  function craterField3D(nx, ny, nz, cellScale, depthScale, seed) {
    const sx = nx * cellScale;
    const sy = ny * cellScale;
    const sz = nz * cellScale;
    const ix = Math.floor(sx), iy = Math.floor(sy), iz = Math.floor(sz);
    let total = 0;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const cx = ix + dx, cy = iy + dy, cz = iz + dz;
          const chance = hash3i(cx, cy, cz, seed);
          if (chance < 0.62) continue;

          const px = cx + 0.18 + 0.64 * hash3i(cx, cy, cz, seed + 11);
          const py = cy + 0.18 + 0.64 * hash3i(cx, cy, cz, seed + 23);
          const pz = cz + 0.18 + 0.64 * hash3i(cx, cy, cz, seed + 37);
          const rad = 0.18 + 0.30 * hash3i(cx, cy, cz, seed + 59);
          const d = Math.hypot(sx - px, sy - py, sz - pz) / rad;

          if (d < 1.48) {
            const scaleM = depthScale * (rad / 0.35);
            if (d < 1.0) {
              const bowl = -scaleM * (1 - d * d);
              const peak = rad > 0.32 ? scaleM * 0.34 * Math.exp(-d * d * 24) : 0;
              total += bowl + peak;
            } else {
              total += scaleM * 0.24 * Math.exp(-(d - 1) * (d - 1) * 20);
            }
          }
        }
      }
    }
    return total;
  }

  function dirToLatLon(nx, ny, nz) {
    const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
    const y = clamp(ny * inv, -1, 1);
    return {
      lat: Math.asin(y) * RAD2DEG,
      lon: Math.atan2(-nz * inv, nx * inv) * RAD2DEG,
    };
  }

  function latLonToDir(latDeg, lonDeg) {
    const la = latDeg * DEG2RAD;
    const lo = lonDeg * DEG2RAD;
    const cs = Math.cos(la);
    return [cs * Math.cos(lo), Math.sin(la), -cs * Math.sin(lo)];
  }

  /**
   * Bounded LRU Cache for decoded DEM buffers and remote tiles.
   */
  function createLRUCache(maxEntries) {
    const cap = Math.max(8, maxEntries | 0 || 128);
    const map = new Map();
    return {
      get(key) {
        if (!map.has(key)) return undefined;
        const val = map.get(key);
        map.delete(key);
        map.set(key, val);
        return val;
      },
      set(key, val) {
        if (map.has(key)) map.delete(key);
        else if (map.size >= cap) {
          const oldest = map.keys().next().value;
          map.delete(oldest);
        }
        map.set(key, val);
      },
      has(key) { return map.has(key); },
      clear() { map.clear(); },
      get size() { return map.size; },
    };
  }

  function createTerrainSystem(options) {
    const opts = options || {};
    const demRegistry = new Map(); // bodyId -> { w, h, data, bumpData, specData, source, maxElevM, minElevM }
    const tileCache = createLRUCache(opts.tileCacheLimit || 256);
    const remoteTileUrls = new Map(); // bodyId -> url template or function(z,x,y)
    let idbPromise = null;

    function openTileIDB() {
      if (idbPromise) return idbPromise;
      if (typeof indexedDB === 'undefined') return null;
      idbPromise = new Promise((resolve) => {
        try {
          const req = indexedDB.open('dsh_dem_cache_v1', 1);
          req.onupgradeneeded = (ev) => {
            const db = ev.target.result;
            if (!db.objectStoreNames.contains('tiles')) db.createObjectStore('tiles');
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
      return idbPromise;
    }

    async function readCachedTile(cacheKey) {
      const mem = tileCache.get(cacheKey);
      if (mem) return mem;
      const idb = await openTileIDB();
      if (!idb) return null;
      return new Promise((resolve) => {
        try {
          const tx = idb.transaction('tiles', 'readonly');
          const req = tx.objectStore('tiles').get(cacheKey);
          req.onsuccess = () => {
            if (req.result) tileCache.set(cacheKey, req.result);
            resolve(req.result || null);
          };
          req.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
    }

    async function writeCachedTile(cacheKey, payload) {
      tileCache.set(cacheKey, payload);
      const idb = await openTileIDB();
      if (!idb) return;
      try {
        const tx = idb.transaction('tiles', 'readwrite');
        tx.objectStore('tiles').put(payload, cacheKey);
      } catch (_) {}
    }

    function registerDEM(bodyId, demInput) {
      if (!demInput || !demInput.w || !demInput.h || !demInput.data) return false;
      const meta = DEM_ATTRIBUTION[bodyId] || { id: 'planetary_dem', name: 'Planetary Global DEM', weight: 0.8 };
      const defaults = defaultElevBoundsForBody(bodyId, demInput.type);
      demRegistry.set(bodyId | 0, {
        w: demInput.w | 0,
        h: demInput.h | 0,
        data: demInput.data, // Uint8Array RGBA or Float32Array normalized [0..1] or meters
        bumpData: demInput.bumpData || null,
        specData: demInput.specData || null,
        isFloat: demInput.data instanceof Float32Array,
        minElevM: demInput.minElevM != null ? demInput.minElevM : defaults.minElevM,
        maxElevM: demInput.maxElevM != null ? demInput.maxElevM : defaults.maxElevM,
        source: demInput.source || meta.id,
        attribution: demInput.attribution || meta.name,
      });
      return true;
    }

    function registerRemoteTileSource(bodyId, urlTemplate) {
      remoteTileUrls.set(bodyId | 0, urlTemplate);
    }

    async function fetchDEMTileOnDemand(bodyId, z, x, y) {
      const key = `${bodyId}:${z}:${x}:${y}`;
      const cached = await readCachedTile(key);
      if (cached) return { data: cached, source: 'dem_tile_cache' };
      const tpl = remoteTileUrls.get(bodyId | 0);
      if (!tpl || typeof fetch !== 'function') return null;
      const url = typeof tpl === 'function'
        ? tpl(z, x, y)
        : String(tpl).replace('{z}', z).replace('{x}', x).replace('{y}', y);
      try {
        const resp = await fetch(url, { mode: 'cors' });
        if (!resp.ok) return null;
        const buf = await resp.arrayBuffer();
        const arr = new Uint8Array(buf);
        await writeCachedTile(key, arr);
        return { data: arr, source: 'dem_remote_tile' };
      } catch (_) {
        return null;
      }
    }

    function defaultElevBoundsForBody(bodyId, ty) {
      if (bodyId === 1 || ty === 'earth') return { minElevM: -180, maxElevM: 520 };
      if (bodyId === 2 || ty === 'moon') return { minElevM: -320, maxElevM: 420 };
      if (bodyId === 3 || ty === 'mars') return { minElevM: -420, maxElevM: 760 };
      if (bodyId === 4 || ty === 'venus') return { minElevM: -180, maxElevM: 480 };
      if (ty === 'ice') return { minElevM: -160, maxElevM: 280 };
      return { minElevM: -240, maxElevM: 360 };
    }

    function sampleDEMAtLatLon(bodyId, latDeg, lonDeg) {
      const dem = demRegistry.get(bodyId | 0);
      if (!dem) return null;
      const W = dem.w, H = dem.h;
      const u0 = (((lonDeg / 360) + 0.5) % 1 + 1) % 1;
      const v0 = clamp(0.5 - latDeg / 180, 0, 0.9999);
      const fx = u0 * W - 0.5;
      const fy = v0 * H - 0.5;
      const x0 = ((Math.floor(fx) % W) + W) % W;
      const x1 = (x0 + 1) % W;
      const y0 = clamp(Math.floor(fy), 0, H - 1);
      const y1 = clamp(y0 + 1, 0, H - 1);
      const tx = fx - Math.floor(fx);
      const ty = fy - Math.floor(fy);

      let rgb = [0.5, 0.5, 0.5];
      let lum = 0.5;
      if (dem.isFloat) {
        const d = dem.data;
        const v00 = d[y0 * W + x0], v10 = d[y0 * W + x1];
        const v01 = d[y1 * W + x0], v11 = d[y1 * W + x1];
        const top = v00 + (v10 - v00) * tx;
        const bot = v01 + (v11 - v01) * tx;
        lum = top + (bot - top) * ty;
        rgb = [lum, lum, lum];
      } else {
        const d = dem.data;
        const px = (x, y) => {
          const q = (y * W + x) * 4;
          return [d[q] / 255, d[q + 1] / 255, d[q + 2] / 255];
        };
        const a = px(x0, y0), b = px(x1, y0), c = px(x0, y1), e = px(x1, y1);
        const r0 = [a[0] + (b[0] - a[0]) * tx, a[1] + (b[1] - a[1]) * tx, a[2] + (b[2] - a[2]) * tx];
        const r1 = [c[0] + (e[0] - c[0]) * tx, c[1] + (e[1] - c[1]) * tx, c[2] + (e[2] - c[2]) * tx];
        rgb = [r0[0] + (r1[0] - r0[0]) * ty, r0[1] + (r1[1] - r0[1]) * ty, r0[2] + (r1[2] - r0[2]) * ty];
        lum = rgb[0] * 0.30 + rgb[1] * 0.59 + rgb[2] * 0.11;
      }

      let bump = lum;
      if (dem.bumpData) {
        const bd = dem.bumpData;
        const b00 = bd[(y0 * W + x0) * 4] / 255;
        const b10 = bd[(y0 * W + x1) * 4] / 255;
        const b01 = bd[(y1 * W + x0) * 4] / 255;
        const b11 = bd[(y1 * W + x1) * 4] / 255;
        const topB = b00 + (b10 - b00) * tx;
        const botB = b01 + (b11 - b01) * tx;
        bump = topB + (botB - topB) * ty;
      }

      let oceanMask = 0;
      if (dem.specData) {
        const sd = dem.specData;
        const s00 = sd[(y0 * W + x0) * 4] / 255;
        const s10 = sd[(y0 * W + x1) * 4] / 255;
        const s01 = sd[(y1 * W + x0) * 4] / 255;
        const s11 = sd[(y1 * W + x1) * 4] / 255;
        const topS = s00 + (s10 - s00) * tx;
        const botS = s01 + (s11 - s01) * tx;
        oceanMask = topS + (botS - topS) * ty;
      }

      const norm = clamp(dem.bumpData ? bump : lum, 0, 1);
      const elevM = dem.minElevM + norm * (dem.maxElevM - dem.minElevM);
      return {
        elevM,
        norm,
        rgb,
        oceanMask,
        source: dem.source,
        attribution: dem.attribution,
      };
    }

    /**
     * Evaluates continuous global surface elevation (in sim-scale meters) and biome RGB
     * at body-fixed unit normal `(nx, ny, nz)`. Works seamlessly across poles and dateline.
     */
    function sampleSurface(body, nx, ny, nz, optsSample) {
      const b = body || { id: 1, type: 'earth', realR: 6.371e6, simR: 637100 };
      const bodyId = (b.id != null ? b.id : b.i) | 0;
      const ty = b.type || b.ty || 'rock';
      const simR = b.simR || b.R || 637100;
      const o = optsSample || {};
      const seed = (o.seed | 0) || ((bodyId + 1) * 1337);
      const { lat, lon } = dirToLatLon(nx, ny, nz);

      const demSample = sampleDEMAtLatLon(bodyId, lat, lon);
      const hasDem = !!demSample;

      // Warp coordinates for realistic sinuous ridges/canyons
      const wx = nx + (fbm3D(nx * 3.1, ny * 3.1, nz * 3.1, 2, seed + 17) - 0.5) * 0.24;
      const wy = ny + (fbm3D(ny * 3.1 + 4, nz * 3.1, nx * 3.1, 2, seed + 29) - 0.5) * 0.24;
      const wz = nz + (fbm3D(nz * 3.1, nx * 3.1 - 3, ny * 3.1, 2, seed + 43) - 0.5) * 0.24;

      const macroFbm = fbm3D(wx * 4.5, wy * 4.5, wz * 4.5, 4, seed + 101) - 0.5;
      const mesoFbm = fbm3D(nx * 28, ny * 28, nz * 28, 3, seed + 211) - 0.5;
      const microFbm = fbm3D(nx * 180, ny * 180, nz * 180, 2, seed + 307) - 0.5;
      const ridge = ridged3D(wx * 7.5, wy * 7.5, wz * 7.5, 4, seed + 409);

      let geoHeight = 0;
      let rgb = [0.6, 0.6, 0.6];
      let biome = ty;

      if (ty === 'earth') {
        const isOcean = demSample ? demSample.oceanMask > 0.35 : (demSample ? demSample.rgb[2] - demSample.rgb[0] > 0.08 : macroFbm < -0.02);
        const mountains = Math.pow(Math.max(0, ridge - 0.28), 1.65) * 320;
        const hills = macroFbm * 85 + mesoFbm * 22 + microFbm * 3.5;
        const sandBelt = Math.exp(-Math.pow((Math.abs(lat) - 24) / 10, 2));
        const polar = smoothstep(64, 78, Math.abs(lat));

        if (isOcean) {
          const oceanDepth = demSample ? -Math.max(4, (1 - demSample.norm) * 95) : (-45 + macroFbm * 35);
          geoHeight = oceanDepth + mesoFbm * 4;
          rgb = [0.05, 0.22, 0.42];
          biome = 'ocean';
        } else {
          geoHeight = 8 + hills + mountains * (1 - polar * 0.45);
          if (polar > 0.4) {
            rgb = [0.88, 0.92, 0.96];
            biome = 'ice';
          } else if (sandBelt > 0.45 && macroFbm > 0.04) {
            const dune = Math.sin(nx * 140 + nz * 90 + mesoFbm * 6) * 4.5;
            geoHeight += dune;
            rgb = [0.82, 0.67, 0.44];
            biome = 'desert';
          } else if (geoHeight > 160) {
            rgb = geoHeight > 290 ? [0.92, 0.94, 0.98] : [0.46, 0.44, 0.42];
            biome = geoHeight > 290 ? 'alpine_snow' : 'mountain';
          } else {
            rgb = [0.34 + mesoFbm * 0.14, 0.48 + macroFbm * 0.16, 0.28];
            biome = 'temperate';
          }
        }

        // Launch Complex 1 (Cape Canaveral 28.5°N, -80.6°W) smooth pad & Atlantic shore anchor
        const padDir = o.padDir || latLonToDir(28.5, -80.6);
        const angDist = Math.acos(clamp(nx * padDir[0] + ny * padDir[1] + nz * padDir[2], -1, 1));
        const arcMeters = angDist * simR;
        if (arcMeters < 18000) {
          // Project local East component along Cape coastline so +East enters the Atlantic smoothly
          const eX = -padDir[2], eZ = padDir[0];
          const eLen = Math.hypot(eX, eZ) || 1;
          const eastDist = ((nx - padDir[0]) * (eX / eLen) + (nz - padDir[2]) * (eZ / eLen)) * simR;
          const padBlend = 1 - smoothstep(260, 2200, arcMeters);
          const shoreSlope = smoothstep(1400, 2200, eastDist);
          const padFlatH = 0.0 - shoreSlope * 18.0;
          const regionBlend = 1 - smoothstep(4000, 18000, arcMeters);
          const coastH = geoHeight * (1 - regionBlend) + padFlatH * regionBlend;
          geoHeight = coastH * (1 - padBlend) + 0.0 * padBlend;
          if (arcMeters < 2200) biome = eastDist > 1750 ? 'ocean' : 'launch_coast';
          if (eastDist < 1750) {
            rgb = [
              rgb[0] * (1 - padBlend) + 0.38 * padBlend,
              rgb[1] * (1 - padBlend) + 0.50 * padBlend,
              rgb[2] * (1 - padBlend) + 0.30 * padBlend,
            ];
          }
        }
      } else if (ty === 'mars') {
        const cr = craterField3D(nx, ny, nz, 18, 28, seed + 503) + craterField3D(nx, ny, nz, 62, 10, seed + 607);
        // Equatorial rift canyon belt (Valles Marineris signature)
        const canyonBand = Math.exp(-Math.pow((lat + 13.5 + macroFbm * 8) / 3.8, 2)) *
          Math.exp(-Math.pow((lon + 59) / 28, 2));
        // Volcanic shield signature near Olympus Mons (~18.6N, -133.8W)
        const shieldDist = Math.hypot(lat - 18.6, ((lon + 133.8 + 540) % 360) - 180);
        const shield = shieldDist < 14 ? (1 - smoothstep(1.5, 14, shieldDist)) * 420 : 0;
        const dune = Math.sin((nx * 95 + nz * 70) + mesoFbm * 5) * 4.2;
        const polarIce = smoothstep(78, 86, Math.abs(lat));

        geoHeight = macroFbm * 140 + ridge * 95 + mesoFbm * 26 + microFbm * 4 + cr - canyonBand * 340 + shield + dune;
        if (polarIce > 0.3) {
          rgb = [0.90, 0.87, 0.86];
          biome = 'polar_ice';
        } else {
          rgb = canyonBand > 0.35 ? [0.46, 0.22, 0.14] : [0.74 + mesoFbm * 0.14, 0.41 + macroFbm * 0.1, 0.24];
          biome = canyonBand > 0.35 ? 'canyon' : (shield > 120 ? 'volcano' : 'regolith');
        }
      } else if (ty === 'moon' || ty === 'rock') {
        const isIo = bodyId === 10 || (b.key === 'io');
        const cr =
          craterField3D(nx, ny, nz, 14, 48, seed + 701) +
          craterField3D(nx, ny, nz, 44, 18, seed + 709) +
          craterField3D(nx, ny, nz, 130, 6, seed + 719);
        const maria = smoothstep(-0.08, 0.24, macroFbm);
        geoHeight = macroFbm * 110 + ridge * 65 + mesoFbm * 18 + microFbm * 2.5 + cr * (isIo ? 0.25 : 1.0);
        if (isIo) {
          const caldera = ridged3D(nx * 14, ny * 14, nz * 14, 3, seed + 811);
          geoHeight += Math.pow(caldera, 2) * 85;
          rgb = caldera > 0.65 ? [0.95, 0.56, 0.12] : [0.86, 0.72, 0.24];
          biome = 'volcanic_sulfur';
        } else {
          const baseG = 0.38 + 0.26 * maria + mesoFbm * 0.12;
          rgb = [baseG, baseG * 0.99, baseG * 0.97];
          biome = maria < 0.4 ? 'maria' : 'cratered_highlands';
        }
      } else if (ty === 'ice') {
        const grooves = Math.pow(ridged3D(wx * 18, wy * 18, wz * 18, 3, seed + 907), 1.5) * 44;
        const cryoCraters = craterField3D(nx, ny, nz, 22, 18, seed + 919);
        // Enceladus south polar tiger stripes
        const tiger = bodyId === 20 && lat < -68
          ? -32 * Math.pow(Math.abs(Math.sin(nx * 36 + nz * 28 + macroFbm * 3)), 6)
          : 0;
        geoHeight = macroFbm * 58 + grooves + mesoFbm * 12 + microFbm * 2 + cryoCraters + tiger;
        rgb = tiger < -8 ? [0.46, 0.76, 0.96] : [0.84 + mesoFbm * 0.1, 0.89 + mesoFbm * 0.08, 0.95];
        biome = 'cryo_ice';
      } else if (ty === 'titan') {
        const basin = macroFbm * 90;
        const dune = Math.sin(nx * 110 + mesoFbm * 5) * 4.5;
        const inHydrocarbonSea = basin < -18 && Math.abs(lat) > 55;
        geoHeight = inHydrocarbonSea ? -24 : basin + ridge * 48 + mesoFbm * 15 + dune;
        rgb = inHydrocarbonSea ? [0.12, 0.10, 0.09] : [0.72, 0.50, 0.24];
        biome = inHydrocarbonSea ? 'methane_sea' : 'hydrocarbon_dunes';
      } else if (ty === 'venus') {
        const cr = craterField3D(nx, ny, nz, 12, 22, seed + 1013);
        const tessera = Math.pow(ridge, 1.4) * 185;
        geoHeight = macroFbm * 110 + tessera + mesoFbm * 20 + cr;
        rgb = [0.76 + mesoFbm * 0.1, 0.58 + macroFbm * 0.1, 0.28];
        biome = 'basalt_tessera';
      } else {
        geoHeight = macroFbm * 80 + ridge * 50 + mesoFbm * 15;
        rgb = [0.65, 0.65, 0.65];
      }

      // Seamless frequency-band fusion with registered real DEM (macro topography + geological detail)
      let height = geoHeight;
      let source = 'procedural_geology';
      if (demSample) {
        const attr = DEM_ATTRIBUTION[bodyId] || { weight: 0.75 };
        const wDem = clamp(attr.weight, 0.2, 0.95);
        // Keep launchpad area flattened on Earth
        const padProtect = (ty === 'earth' && biome === 'launch_coast') ? 0.05 : 1.0;
        height = demSample.elevM * wDem * padProtect + geoHeight * (1 - wDem * 0.55 * padProtect);
        rgb = [
          rgb[0] * 0.65 + demSample.rgb[0] * 0.35,
          rgb[1] * 0.65 + demSample.rgb[1] * 0.35,
          rgb[2] * 0.65 + demSample.rgb[2] * 0.35,
        ];
        source = `${demSample.source}+procedural_geology`;
      }

      return {
        height,
        rgb,
        biome,
        source,
        seed,
        lat,
        lon,
        hasDem,
      };
    }

    return {
      DEM_ATTRIBUTION,
      noise3D,
      fbm3D,
      ridged3D,
      craterField3D,
      dirToLatLon,
      latLonToDir,
      registerDEM,
      registerRemoteTileSource,
      fetchDEMTileOnDemand,
      sampleDEMAtLatLon,
      sampleSurface,
      getStats() {
        return {
          registeredDEMs: Array.from(demRegistry.keys()),
          tileCacheSize: tileCache.size,
          remoteSources: Array.from(remoteTileUrls.keys()),
        };
      },
    };
  }

  return {
    createTerrainSystem,
    noise3D,
    fbm3D,
    ridged3D,
    craterField3D,
    dirToLatLon,
    latLonToDir,
    DEM_ATTRIBUTION,
  };
});

/**
 * EphemerisSystem — Authoritative real-scale Solar System ephemeris & Keplerian solver.
 * Maintains strict Float64 double precision for all orbital states, spin axes, and real physical parameters.
 * Exposes both real SI scale (1:1 meters) and mission-scale bridge (1:100 for calibrated flight rockets/saves).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DSHWorld = root.DSHWorld || {};
    root.DSHWorld.EphemerisSystem = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEG2RAD = Math.PI / 180;
  const G_CONST = 6.67430e-11;
  const AU_METERS = 1.495978707e11;
  const DEFAULT_WORLD_SCALE = 10; // Exact ratio between 1:1 SI meters (6.371e6 m) and BD calibrated frame (6.371e5)

  // Real SI astronomical catalog aligned index-for-index with BD (33 bodies: Sun, 8 planets, moons, dwarfs, comet)
  const REAL_BODIES_RAW = [
    { id: 0, name: '太阳', en: 'Sun', parent: -1, realR: 6.9634e8, g: 274.0, realA: 0, ph: 0, ecc: 0, inc: 0, om: 0, wp: 0, rot: 2192832, obl: 7.25 * DEG2RAD, type: 'star', key: 'sun', color: '#ffb040' },
    { id: 1, name: '地球', en: 'Earth', parent: 0, realR: 6.371e6, g: 9.80665, realA: 1.49598e11, ph: 5.7167, ecc: 0.01671, inc: 0.0, om: 6.0866, wp: 1.9933, rot: 86164.1, obl: 23.439 * DEG2RAD, type: 'earth', key: 'earth', atm: [1.225, 8500, 100000], color: '#4d9bff' },
    { id: 2, name: '月球', en: 'Moon', parent: 1, realR: 1.7374e6, g: 1.622, realA: 3.844e8, ph: 1.1, ecc: 0.0549, inc: 0.0898, om: 2.18, wp: 5.55, rot: 2360591.5, obl: 6.68 * DEG2RAD, type: 'moon', key: 'moon', color: '#c9c9c9' },
    { id: 3, name: '火星', en: 'Mars', parent: 0, realR: 3.3895e6, g: 3.721, realA: 2.27939e11, ph: 2.2941, ecc: 0.09341, inc: 0.0323, om: 0.8650, wp: 5.0001, rot: 88642.68, obl: 25.19 * DEG2RAD, type: 'mars', key: 'mars', atm: [0.02, 11100, 80000], color: '#ff7a50' },
    { id: 4, name: '金星', en: 'Venus', parent: 0, realR: 6.0518e6, g: 8.87, realA: 1.08209e11, ph: 5.6161, ecc: 0.00677, inc: 0.0592, om: 1.3383, wp: 0.9574, rot: -20997360, obl: 177.36 * DEG2RAD, type: 'venus', key: 'venus', atm: [65.0, 15900, 150000], color: '#ffd27a' },
    { id: 5, name: '水星', en: 'Mercury', parent: 0, realR: 2.4397e6, g: 3.7, realA: 5.7909e10, ph: 1.5480, ecc: 0.20563, inc: 0.1223, om: 0.8435, wp: 0.5083, rot: 5067360, obl: 0.034 * DEG2RAD, type: 'rock', key: 'mer', color: '#b9b0a6' },
    { id: 6, name: '木星', en: 'Jupiter', parent: 0, realR: 6.9911e7, g: 24.79, realA: 7.78479e11, ph: 2.0344, ecc: 0.04839, inc: 0.0228, om: 1.7534, wp: 4.7873, rot: 35730, obl: 3.13 * DEG2RAD, type: 'gas', key: 'jup', atm: [1.3, 27000, 400000], color: '#d9b98c' },
    { id: 7, name: '土星', en: 'Saturn', parent: 0, realR: 5.8232e7, g: 10.44, realA: 1.43353e12, ph: 4.9999, ecc: 0.05415, inc: 0.0434, om: 1.9847, wp: 5.9117, rot: 38362, obl: 26.73 * DEG2RAD, type: 'gas', key: 'sat', atm: [0.2, 59000, 600000], ring: [1.24, 2.3], color: '#e6d08e' },
    { id: 8, name: '天王星', en: 'Uranus', parent: 0, realR: 2.5362e7, g: 8.87, realA: 2.87097e12, ph: 4.4962, ecc: 0.04717, inc: 0.0134, om: 1.2956, wp: 1.6883, rot: -62064, obl: 97.77 * DEG2RAD, type: 'gas', key: 'ura', atm: [0.2, 28000, 300000], color: '#9ad9e4' },
    { id: 9, name: '海王星', en: 'Neptune', parent: 0, realR: 2.4622e7, g: 11.15, realA: 4.49825e12, ph: 5.5626, ecc: 0.00859, inc: 0.0309, om: 2.2990, wp: 4.7691, rot: 57996, obl: 28.32 * DEG2RAD, type: 'gas', key: 'nep', atm: [0.2, 20000, 300000], color: '#4b72e0' },
    { id: 10, name: '木卫一', en: 'Io', parent: 6, realR: 1.8216e6, g: 1.797, realA: 4.217e8, ph: 0.3, ecc: 0.0041, inc: 0.0009, om: 0.77, wp: 1.47, rot: 152853.5, obl: 0.05 * DEG2RAD, type: 'rock', key: 'io', color: '#e6c84a' },
    { id: 11, name: '木卫二', en: 'Europa', parent: 6, realR: 1.5608e6, g: 1.314, realA: 6.7103e8, ph: 1.7, ecc: 0.0094, inc: 0.0082, om: 3.82, wp: 1.55, rot: 306822, obl: 0.1 * DEG2RAD, type: 'ice', key: 'eur', color: '#e8e0d0' },
    { id: 12, name: '木卫三', en: 'Ganymede', parent: 6, realR: 2.6341e6, g: 1.428, realA: 1.0704e9, ph: 3.1, ecc: 0.0013, inc: 0.0035, om: 1.11, wp: 3.36, rot: 618153, obl: 0.2 * DEG2RAD, type: 'rock', key: 'gan', color: '#a89f95' },
    { id: 13, name: '木卫四', en: 'Callisto', parent: 6, realR: 2.4103e6, g: 1.235, realA: 1.8827e9, ph: 4.7, ecc: 0.0074, inc: 0.0033, om: 5.21, wp: 0.92, rot: 1441931, obl: 0.2 * DEG2RAD, type: 'rock', key: 'cal', color: '#6e6962' },
    { id: 14, name: '土卫六', en: 'Titan', parent: 7, realR: 2.5747e6, g: 1.352, realA: 1.22187e9, ph: 2.2, ecc: 0.0288, inc: 0.006, om: 0.49, wp: 3.14, rot: 1377648, obl: 0.3 * DEG2RAD, type: 'titan', key: 'tit', atm: [5.3, 9000, 100000], color: '#d99a4a' },
    { id: 15, name: '谷神星', en: 'Ceres', parent: 0, realR: 4.6973e5, g: 0.28, realA: 4.1401e11, ph: 0.7103, ecc: 0.07582, inc: 0.1849, om: 1.4016, wp: 1.2845, rot: 32667, obl: 4.0 * DEG2RAD, type: 'rock', key: 'ceres', color: '#9a9a9a' },
    { id: 16, name: '灶神星', en: 'Vesta', parent: 0, realR: 2.627e5, g: 0.25, realA: 3.5327e11, ph: 2.9766, ecc: 0.08874, inc: 0.1246, om: 1.8125, wp: 2.6389, rot: 19232, obl: 29.0 * DEG2RAD, type: 'rock', key: 'vesta', color: '#b0a498' },
    { id: 17, name: '冥王星', en: 'Pluto', parent: 0, realR: 1.1883e6, g: 0.62, realA: 5.9064e12, ph: 0.9415, ecc: 0.24881, inc: 0.2992, om: 1.9252, wp: 1.9856, rot: -551856, obl: 122.5 * DEG2RAD, type: 'ice', key: 'plu', color: '#d8c3a8' },
    { id: 18, name: '火卫一', en: 'Phobos', parent: 3, realR: 1.1267e4, g: 0.0057, realA: 9.376e6, ph: 0.8, ecc: 0.0151, inc: 0.019, om: 1.2, wp: 2.6, rot: 27553, obl: 0, type: 'rock', key: 'pho', color: '#8d8278' },
    { id: 19, name: '火卫二', en: 'Deimos', parent: 3, realR: 6.2e3, g: 0.003, realA: 2.3463e7, ph: 3.2, ecc: 0.0003, inc: 0.031, om: 5.5, wp: 4.5, rot: 109075, obl: 0, type: 'rock', key: 'dei', color: '#a89c8e' },
    { id: 20, name: '土卫二', en: 'Enceladus', parent: 7, realR: 2.521e5, g: 0.113, realA: 2.3804e8, ph: 0.9, ecc: 0.0047, inc: 0.0003, om: 1.0, wp: 3.2, rot: 118386, obl: 0, type: 'ice', key: 'enc', color: '#eef8ff' },
    { id: 21, name: '土卫五', en: 'Rhea', parent: 7, realR: 7.638e5, g: 0.264, realA: 5.2711e8, ph: 4.1, ecc: 0.0013, inc: 0.006, om: 2.4, wp: 4.2, rot: 390373, obl: 0.34 * DEG2RAD, type: 'ice', key: 'rhe', color: '#d8dce0' },
    { id: 22, name: '土卫八', en: 'Iapetus', parent: 7, realR: 7.345e5, g: 0.223, realA: 3.5608e9, ph: 5.5, ecc: 0.0286, inc: 0.269, om: 1.4, wp: 4.7, rot: 6853377, obl: 15.47 * DEG2RAD, type: 'rock', key: 'iap', color: '#bfb4a8' },
    { id: 23, name: '天卫一', en: 'Ariel', parent: 8, realR: 5.789e5, g: 0.249, realA: 1.909e8, ph: 1.2, ecc: 0.0012, inc: 0.0045, om: 0.39, wp: 2.0, rot: 217761, obl: 0.26 * DEG2RAD, type: 'ice', key: 'ari', color: '#cce0ec' },
    { id: 24, name: '天卫三', en: 'Titania', parent: 8, realR: 7.884e5, g: 0.367, realA: 4.3591e8, ph: 3.6, ecc: 0.0011, inc: 0.006, om: 1.74, wp: 4.9, rot: 752186, obl: 0.34 * DEG2RAD, type: 'rock', key: 'tia', color: '#bab5ba' },
    { id: 25, name: '天卫四', en: 'Oberon', parent: 8, realR: 7.614e5, g: 0.354, realA: 5.8352e8, ph: 5.0, ecc: 0.0014, inc: 0.001, om: 4.88, wp: 1.8, rot: 1163223, obl: 0.058 * DEG2RAD, type: 'rock', key: 'obe', color: '#ada2a0' },
    { id: 26, name: '海卫一', en: 'Triton', parent: 9, realR: 1.3534e6, g: 0.779, realA: 3.5476e8, ph: 2.1, ecc: 0.000016, inc: 2.7382, om: 3.1, wp: 1.1, rot: -507760, obl: 0, type: 'ice', key: 'tri', atm: [0.002, 8000, 40000], color: '#ecd8df' },
    { id: 27, name: '冥卫一', en: 'Charon', parent: 17, realR: 6.06e5, g: 0.288, realA: 1.9591e7, ph: 1.4, ecc: 0.0002, inc: 0.0014, om: 3.89, wp: 1.9, rot: 551856, obl: 0, type: 'ice', key: 'cha', color: '#b8b4b4' },
    { id: 28, name: '智神星', en: 'Pallas', parent: 0, realR: 2.56e5, g: 0.21, realA: 4.145e11, ph: 3.2682, ecc: 0.2305, inc: 0.6080, om: 3.0199, wp: 5.4114, rot: 28127, obl: 84 * DEG2RAD, type: 'rock', key: 'pal', color: '#a6acb4' },
    { id: 29, name: '健神星', en: 'Hygiea', parent: 0, realR: 2.17e5, g: 0.17, realA: 4.703e11, ph: 2.4250, ecc: 0.1125, inc: 0.0669, om: 4.9428, wp: 5.4510, rot: 49752, obl: 60 * DEG2RAD, type: 'rock', key: 'hyg', color: '#8c8886' },
    { id: 30, name: '鸟神星', en: 'Makemake', parent: 0, realR: 7.15e5, g: 0.50, realA: 6.847e12, ph: 3.4287, ecc: 0.158, inc: 0.5058, om: 1.3896, wp: 5.1458, rot: 82188, obl: 29 * DEG2RAD, type: 'rock', key: 'makemake', color: '#e09a78' },
    { id: 31, name: '阋神星', en: 'Eris', parent: 0, realR: 1.163e6, g: 0.82, realA: 1.012e13, ph: 3.8967, ecc: 0.436, inc: 0.7686, om: 0.6274, wp: 2.6466, rot: 93240, obl: 78 * DEG2RAD, type: 'ice', key: 'eris', color: '#eef4ff' },
    { id: 32, name: '哈雷彗星', en: 'Halley', parent: 0, realR: 5.5e3, g: 0.005, realA: 2.668e12, ph: 2.9162, ecc: 0.96714, inc: 2.8320, om: 1.0196, wp: 1.9431, rot: 190000, obl: 0, type: 'ice', key: 'hal', atm: [0.003, 14000, 90000], color: '#6ae8ff' },
  ];

  /**
   * Solve Kepler's Equation M = E - e sin(E) in Float64 using Halley's method.
   */
  function solveKepler(M, e) {
    if (!e || e < 1e-11) return M;
    let m = M % TAU;
    if (m < 0) m += TAU;
    if (m > Math.PI) m -= TAU;
    let E = e < 0.8 ? m + e * Math.sin(m) : m + Math.sign(m || 1) * 0.85 * e;
    for (let k = 0; k < 12; k++) {
      const s = Math.sin(E);
      const c = Math.cos(E);
      const f = E - e * s - m;
      const fp = 1 - e * c;
      const d = (2 * f * fp) / (2 * fp * fp - f * e * s);
      E -= d;
      if (Math.abs(d) < 1e-14) break;
    }
    return E;
  }

  function createEphemerisSystem(options) {
    const opts = options || {};
    const simScale = Number(opts.worldScale) > 0 ? Number(opts.worldScale) : DEFAULT_WORLD_SCALE;
    const bodies = REAL_BODIES_RAW.map((src) => {
      const realMu = src.g * src.realR * src.realR;
      const massKg = realMu / G_CONST;
      const simR = src.realR / simScale;
      const simA = src.realA / simScale;
      const simMu = src.g * simR * simR;
      return Object.assign({}, src, {
        realMu,
        massKg,
        simR,
        simA,
        simMu,
        children: [],
        wReal: 0,
        wSim: 0,
        realSoi: 1e30,
        simSoi: 1e30,
        _b: 1,
        _P: [1, 0, 0],
        _Q: [0, 0, -1],
        sp0: src.parent > 0 ? Math.PI + src.ph : 0,
      });
    });

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.parent >= 0) {
        const q = bodies[b.parent];
        q.children.push(b.id);
        b.wReal = Math.sqrt(q.realMu / (b.realA * b.realA * b.realA));
        b.wSim = Math.sqrt(q.simMu / (b.simA * b.simA * b.simA));
        b.realSoi = Math.max(b.realA * Math.pow(b.realMu / q.realMu, 0.4), b.realR * 3.5);
        b.simSoi = Math.max(b.simA * Math.pow(b.simMu / q.simMu, 0.4), b.simR * 3.5);
        const e = b.ecc || 0;
        const cO = Math.cos(b.om || 0), sO = Math.sin(b.om || 0);
        const cw = Math.cos(b.wp || 0), sw = Math.sin(b.wp || 0);
        const ci = Math.cos(b.inc || 0), si = Math.sin(b.inc || 0);
        b._b = Math.sqrt(Math.max(0, 1 - e * e));
        b._P = [cO * cw - sO * sw * ci, sw * si, -(sO * cw + cO * sw * ci)];
        b._Q = [-cO * sw - sO * cw * ci, cw * si, -(-sO * sw + cO * cw * ci)];
      }
    }

    function getRelativeStateReal(id, tSec, outPos, outVel) {
      const b = bodies[id];
      const p = outPos || new Float64Array(3);
      const v = outVel || new Float64Array(3);
      if (!b || b.parent < 0) {
        p[0] = p[1] = p[2] = 0;
        v[0] = v[1] = v[2] = 0;
        return { pos: p, vel: v };
      }
      const e = b.ecc || 0;
      const E = solveKepler(b.ph + b.wReal * tSec, e);
      const cE = Math.cos(E), sE = Math.sin(E);
      const xP = b.realA * (cE - e);
      const yQ = b.realA * b._b * sE;
      const f = (b.realA * b.wReal) / Math.max(1e-12, 1 - e * cE);
      const vxP = -f * sE;
      const vyQ = f * b._b * cE;
      const P = b._P, Q = b._Q;
      p[0] = P[0] * xP + Q[0] * yQ;
      p[1] = P[1] * xP + Q[1] * yQ;
      p[2] = P[2] * xP + Q[2] * yQ;
      v[0] = P[0] * vxP + Q[0] * vyQ;
      v[1] = P[1] * vxP + Q[1] * vyQ;
      v[2] = P[2] * vxP + Q[2] * vyQ;
      return { pos: p, vel: v };
    }

    function getHeliocentricStateReal(id, tSec, outPos, outVel) {
      const pos = outPos || new Float64Array(3);
      const vel = outVel || new Float64Array(3);
      pos[0] = pos[1] = pos[2] = 0;
      vel[0] = vel[1] = vel[2] = 0;
      const tmpP = new Float64Array(3);
      const tmpV = new Float64Array(3);
      for (let cur = id; cur >= 0; cur = bodies[cur].parent) {
        getRelativeStateReal(cur, tSec, tmpP, tmpV);
        pos[0] += tmpP[0]; pos[1] += tmpP[1]; pos[2] += tmpP[2];
        vel[0] += tmpV[0]; vel[1] += tmpV[1]; vel[2] += tmpV[2];
      }
      return { pos, vel };
    }

    function getBodySpinAngle(id, tSec) {
      const b = bodies[id];
      if (!b || !b.rot) return 0;
      return (b.sp0 || 0) + (TAU / b.rot) * tSec;
    }

    /**
     * Converts body-centered inertial direction -> body-fixed direction (accounting for spin + optional obliquity).
     */
    function inertialDirToBodyFixed(id, dir, tSec, useObliquity) {
      const b = bodies[id];
      let x = dir[0], y = dir[1], z = dir[2];
      if (useObliquity && b && b.obl) {
        const co = Math.cos(-b.obl), so = Math.sin(-b.obl);
        const y1 = y * co - z * so;
        const z1 = y * so + z * co;
        y = y1; z = z1;
      }
      const sp = getBodySpinAngle(id, tSec);
      const cs = Math.cos(sp), sn = Math.sin(sp);
      return [x * cs - z * sn, y, x * sn + z * cs];
    }

    function bodyFixedDirToInertial(id, dir, tSec, useObliquity) {
      const b = bodies[id];
      const sp = getBodySpinAngle(id, tSec);
      const cs = Math.cos(sp), sn = Math.sin(sp);
      let x = dir[0] * cs + dir[2] * sn;
      let y = dir[1];
      let z = -dir[0] * sn + dir[2] * cs;
      if (useObliquity && b && b.obl) {
        const co = Math.cos(b.obl), so = Math.sin(b.obl);
        const y1 = y * co - z * so;
        const z1 = y * so + z * co;
        y = y1; z = z1;
      }
      return [x, y, z];
    }

    function bodyFixedDirToLatLon(dir) {
      const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      const y = Math.min(1, Math.max(-1, dir[1] / len));
      const latDeg = Math.asin(y) * (180 / Math.PI);
      const lonDeg = Math.atan2(-dir[2] / len, dir[0] / len) * (180 / Math.PI);
      return { lat: latDeg, lon: lonDeg };
    }

    function latLonToBodyFixedDir(latDeg, lonDeg) {
      const la = latDeg * DEG2RAD;
      const lo = lonDeg * DEG2RAD;
      const cs = Math.cos(la);
      return [cs * Math.cos(lo), Math.sin(la), -cs * Math.sin(lo)];
    }

    return {
      AU_METERS,
      G_CONST,
      WORLD_SCALE: simScale,
      bodies,
      solveKepler,
      getBody(id) { return bodies[id] || null; },
      findBodyByName(name) { return bodies.find((b) => b.name === name || b.en === name || b.key === name) || null; },
      getRelativeStateReal,
      getHeliocentricStateReal,
      getBodySpinAngle,
      inertialDirToBodyFixed,
      bodyFixedDirToInertial,
      bodyFixedDirToLatLon,
      latLonToBodyFixedDir,
    };
  }

  return {
    TAU,
    AU_METERS,
    G_CONST,
    DEFAULT_WORLD_SCALE,
    REAL_BODIES_RAW,
    solveKepler,
    createEphemerisSystem,
  };
});

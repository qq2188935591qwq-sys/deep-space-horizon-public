/**
 * WorldManager — Coordinates the continuous Solar System architecture:
 * EphemerisSystem, CoordinateSystem, FloatingOrigin, TerrainSystem, TerrainLOD,
 * TerrainStreamer, AtmosphereSystem, and PlanetRenderer.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DSHWorld = root.DSHWorld || {};
    root.DSHWorld.WorldManager = api;
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  function resolveDep(name) {
    if (root && root.DSHWorld && root.DSHWorld[name]) return root.DSHWorld[name];
    if (typeof require === 'function') {
      try { return require('./' + name + '.js'); } catch (_) {}
    }
    return null;
  }

  function createWorldManager(options) {
    const opts = options || {};
    const EphMod = opts.EphemerisSystem || resolveDep('EphemerisSystem');
    const CoordMod = opts.CoordinateSystem || resolveDep('CoordinateSystem');
    const OriginMod = opts.FloatingOrigin || resolveDep('FloatingOrigin');

    const worldScale = Number(opts.worldScale) > 0 ? Number(opts.worldScale) : 10;
    const ephemeris = EphMod ? EphMod.createEphemerisSystem({ worldScale }) : null;
    const coords = CoordMod ? CoordMod.createCoordinateSystem({ worldScale }) : null;
    const floatingOrigin = OriginMod ? OriginMod.createFloatingOrigin({ thresholdMeters: opts.originThresholdMeters || 4096 }) : null;

    // Optional later-stage subsystems (wired cleanly as Stage 2–4 land)
    let terrainSystem = opts.terrainSystem || null;
    let terrainLOD = opts.terrainLOD || null;
    let terrainStreamer = opts.terrainStreamer || null;
    let atmosphereSystem = opts.atmosphereSystem || null;
    let planetRenderer = opts.planetRenderer || null;

    const perfProfile = {
      isMobile: !!opts.isMobile,
      isSoftwareGL: !!opts.isSoftwareGL,
      qualityLevel: opts.qualityLevel != null ? opts.qualityLevel : 3,
      perfTier: 0,
      maxTerrainDepth: opts.isSoftwareGL ? 6 : (opts.isMobile ? 8 : 10),
      maxActiveChunks: opts.isSoftwareGL ? 48 : (opts.isMobile ? 96 : 160),
      workerConcurrency: opts.isSoftwareGL ? 1 : (opts.isMobile ? 1 : 2),
      patchSegments: opts.isSoftwareGL ? 10 : (opts.isMobile ? 14 : 18),
    };

    const telemetry = {
      simTimeSec: 0,
      activeBodyId: 1,
      activeBodyName: '地球',
      craftPosSim: new Float64Array(3),
      craftPosRealMeters: new Float64Array(3),
      craftVelSim: new Float64Array(3),
      craftVelRealMps: new Float64Array(3),
      craftHelioRealMeters: new Float64Array(3),
      altitudeSimMeters: 0,
      altitudeRealMeters: 0,
      distanceFromSunRealMeters: 0,
      distanceFromSunAU: 1,
    };

    const _bodyHelioPos = new Float64Array(3);
    const _bodyHelioVel = new Float64Array(3);

    function setQualityProfile(info) {
      const i = info || {};
      if (i.isMobile != null) perfProfile.isMobile = !!i.isMobile;
      if (i.isSoftwareGL != null) perfProfile.isSoftwareGL = !!i.isSoftwareGL;
      if (i.qualityLevel != null) perfProfile.qualityLevel = i.qualityLevel | 0;
      if (i.perfTier != null) perfProfile.perfTier = i.perfTier | 0;
      const q = perfProfile.qualityLevel;
      const tier = perfProfile.perfTier;
      if (perfProfile.isSoftwareGL) {
        perfProfile.maxTerrainDepth = 6;
        perfProfile.maxActiveChunks = 48;
        perfProfile.workerConcurrency = 1;
        perfProfile.patchSegments = 10;
      } else {
        perfProfile.maxTerrainDepth = Math.max(6, (perfProfile.isMobile ? 8 : 10) - (tier >= 2 ? 2 : tier) - (q <= 1 ? 1 : 0));
        perfProfile.maxActiveChunks = Math.max(40, (perfProfile.isMobile ? 96 : 168) - tier * 24 - (3 - q) * 16);
        perfProfile.workerConcurrency = perfProfile.isMobile || tier >= 2 ? 1 : 2;
        perfProfile.patchSegments = perfProfile.isMobile || q <= 1 ? 12 : (tier >= 1 ? 14 : 18);
      }
      if (terrainStreamer && terrainStreamer.setBudget) terrainStreamer.setBudget(perfProfile);
      if (terrainLOD && terrainLOD.setMaxDepth) terrainLOD.setMaxDepth(perfProfile.maxTerrainDepth);
      return perfProfile;
    }

    /**
     * Updates Float64 physics coordinates, FloatingOrigin anchor, and active planetary subsystems.
     * Note: accepts mission-scale state `(bodyId, rSim, vSim, tSec)` cleanly and maintains exact Float64 SI mirrors.
     */
    function updateFrame(state) {
      if (!state) return telemetry;
      const bodyId = state.bodyId | 0;
      const tSec = Number(state.tSec) || 0;
      const rSim = state.rSim || [0, 0, 0];
      const vSim = state.vSim || [0, 0, 0];

      telemetry.simTimeSec = tSec;
      telemetry.activeBodyId = bodyId;
      const body = ephemeris ? ephemeris.getBody(bodyId) : null;
      telemetry.activeBodyName = body ? body.name : '';

      telemetry.craftPosSim[0] = rSim[0] || 0;
      telemetry.craftPosSim[1] = rSim[1] || 0;
      telemetry.craftPosSim[2] = rSim[2] || 0;
      telemetry.craftVelSim[0] = vSim[0] || 0;
      telemetry.craftVelSim[1] = vSim[1] || 0;
      telemetry.craftVelSim[2] = vSim[2] || 0;

      if (coords) {
        coords.simPosToRealMeters(telemetry.craftPosSim, telemetry.craftPosRealMeters);
        coords.simPosToRealMeters(telemetry.craftVelSim, telemetry.craftVelRealMps);
      }
      if (ephemeris) {
        ephemeris.getHeliocentricStateReal(bodyId, tSec, _bodyHelioPos, _bodyHelioVel);
        telemetry.craftHelioRealMeters[0] = _bodyHelioPos[0] + telemetry.craftPosRealMeters[0];
        telemetry.craftHelioRealMeters[1] = _bodyHelioPos[1] + telemetry.craftPosRealMeters[1];
        telemetry.craftHelioRealMeters[2] = _bodyHelioPos[2] + telemetry.craftPosRealMeters[2];
        const rRealLen = Math.hypot(
          telemetry.craftPosRealMeters[0],
          telemetry.craftPosRealMeters[1],
          telemetry.craftPosRealMeters[2]
        );
        telemetry.altitudeRealMeters = body ? rRealLen - body.realR : 0;
        telemetry.altitudeSimMeters = body ? Math.hypot(rSim[0], rSim[1], rSim[2]) - body.simR : 0;
        const sunDist = Math.hypot(
          telemetry.craftHelioRealMeters[0],
          telemetry.craftHelioRealMeters[1],
          telemetry.craftHelioRealMeters[2]
        );
        telemetry.distanceFromSunRealMeters = sunDist;
        telemetry.distanceFromSunAU = sunDist / ephemeris.AU_METERS;
      }

      if (floatingOrigin) {
        floatingOrigin.update(bodyId, telemetry.craftPosSim, telemetry.craftHelioRealMeters);
      }

      return telemetry;
    }

    return {
      ephemeris,
      coords,
      floatingOrigin,
      perfProfile,
      telemetry,
      setQualityProfile,
      updateFrame,
      registerSubsystems(subs) {
        if (!subs) return;
        if (subs.terrainSystem) terrainSystem = subs.terrainSystem;
        if (subs.terrainLOD) terrainLOD = subs.terrainLOD;
        if (subs.terrainStreamer) terrainStreamer = subs.terrainStreamer;
        if (subs.atmosphereSystem) atmosphereSystem = subs.atmosphereSystem;
        if (subs.planetRenderer) planetRenderer = subs.planetRenderer;
      },
      getSubsystems() {
        return {
          ephemeris,
          coords,
          floatingOrigin,
          terrainSystem,
          terrainLOD,
          terrainStreamer,
          atmosphereSystem,
          planetRenderer,
        };
      },
      getStats() {
        return {
          activeBodyId: telemetry.activeBodyId,
          activeBodyName: telemetry.activeBodyName,
          altitudeRealMeters: telemetry.altitudeRealMeters,
          altitudeSimMeters: telemetry.altitudeSimMeters,
          distanceFromSunAU: telemetry.distanceFromSunAU,
          floatingOrigin: floatingOrigin ? floatingOrigin.getStats() : null,
          perfProfile: Object.assign({}, perfProfile),
          hasTerrainSystem: !!terrainSystem,
          hasTerrainLOD: !!terrainLOD,
          hasTerrainStreamer: !!terrainStreamer,
          hasAtmosphereSystem: !!atmosphereSystem,
          hasPlanetRenderer: !!planetRenderer,
        };
      },
    };
  }

  return { createWorldManager };
});

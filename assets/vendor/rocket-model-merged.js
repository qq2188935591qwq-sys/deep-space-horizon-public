/* Deep Space: Horizon — RocketModel 合并适配层
 * 新模型 V4（140 件写实程序化模型）+ 旧模型 Legacy（166 件，补 26 件 2026-12 新部件）。
 * 规则：
 *  - V4 有的零件（140 件）默认用 V4 的写实外观；
 *  - 26 件新部件（isF/f5/pafS/pafM/pafL/dock/truss/star48 等）V4 没有 → 回退 Legacy（保留实心 isF、两瓣 f5）；
 *  - 降落伞 pc* 与级间/分离器 dc* 用 Legacy（保留 16 幅伞衣/开伞动画、实心级间与分离环）；
 *  - 规格/物理数据仍用 Legacy 的 166 件 PARTS_BY_ID（与游戏预设、质量、接口完全一致）。
 */
(function (root) {
  'use strict';
  const T = root.THREE;
  const Legacy = root.RocketModelLegacy || root.RocketModel;
  const V4 = root.RocketModelV4;
  if (!Legacy) { console.warn('RocketModel merged: legacy model missing'); return; }
  if (!V4) { console.warn('RocketModel merged: V4 model missing, using legacy'); root.RocketModel = Legacy; return; }

  // 保留 Legacy 的类别/ID：降落伞、级间/分离器、以及 V4 缺失的 26 件
  const KEEP_LEGACY_KINDS = { pc: 1, dc: 1 };
  const KEEP_LEGACY_IDS = { isF: 1, f5: 1 };
  function shouldUseV4(d) {
    if (!d || !d.id) return false;
    if (KEEP_LEGACY_IDS[d.id] || KEEP_LEGACY_KINDS[d.k]) return false;
    return !!(V4.PARTS_BY_ID && V4.PARTS_BY_ID[d.id]);
  }


  // 合并同父级、同材质、同阴影标记的静态网格，保持外观不变但显著减少 draw call。
  function mergeStaticMeshes(g) {
    if (!g || !g.isObject3D) return;
    if (g.name === 'pl' || g.name === 'cn') return;
    for (const c of g.children.slice()) mergeStaticMeshes(c);
    if (g.name === 'pl' || g.name === 'cn') return;
    const buckets = new Map();
    for (const c of g.children) {
      if (!c.isMesh || c.isInstancedMesh || c.isSkinnedMesh || c.visible === false) continue;
      if (!c.geometry || !c.material || Array.isArray(c.material)) continue;
      if (!c.material.isMeshStandardMaterial && !c.material.isMeshPhysicalMaterial) continue;
      if (c.material.transparent || c.material.opacity < 1) continue;
      const key = c.material.uuid + '|' + (c.castShadow ? 1 : 0) + '|' + (c.receiveShadow ? 1 : 0);
      let arr = buckets.get(key); if (!arr) { arr = []; buckets.set(key, arr); }
      arr.push(c);
    }
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const geos = [];
      for (const c of list) {
        c.updateMatrix();
        let ng = null;
        try { ng = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); } catch (_) { ng = null; }
        if (!ng) continue;
        ng.applyMatrix4(c.matrix);
        geos.push(ng);
      }
      if (geos.length < 2) { geos.forEach(x => x.dispose && x.dispose()); continue; }
      let total = 0;
      for (const x of geos) total += (x.attributes.position ? x.attributes.position.count : 0);
      if (!total) { geos.forEach(x => x.dispose && x.dispose()); continue; }
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
      let off = 0;
      for (const x of geos) {
        const p = x.attributes.position, n = x.attributes.normal, u = x.attributes.uv, c = p ? p.count : 0;
        if (!c) continue;
        pos.set(p.array.subarray(0, c * 3), off * 3);
        if (n && n.array) nor.set(n.array.subarray(0, c * 3), off * 3);
        if (u && u.array) uv.set(u.array.subarray(0, c * 2), off * 2);
        off += c;
      }
      const merged = new T.BufferGeometry();
      merged.setAttribute('position', new T.BufferAttribute(pos, 3));
      merged.setAttribute('normal', new T.BufferAttribute(nor, 3));
      merged.setAttribute('uv', new T.BufferAttribute(uv, 2));
      const mesh = new T.Mesh(merged, list[0].material);
      mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow;
      mesh.name = list[0].name || 'merged';
      g.add(mesh);
      for (const c of list) g.remove(c);
      for (const x of geos) if (x.dispose) x.dispose();
    }
  }

  function buildPart(d) {
    if (shouldUseV4(d)) {
      try {
        const g = V4.buildPart(d);
        if (g) { mergeStaticMeshes(g); g.userData._rmModel = 'v4'; return g; }
      } catch (e) { console.warn('V4 model fallback:', d && d.id, e); }
    }
    const g = Legacy.buildPart(d);
    if (g && g.userData) g.userData._rmModel = 'legacy';
    return g;
  }

  function disposeRocket(g) {
    if (!g) return;
    const gs = new Set(), ms = new Set();
    g.traverse(o => {
      const geo = o.geometry;
      if (geo && geo.dispose && !(geo.userData && geo.userData._keep) && !gs.has(geo)) { gs.add(geo); geo.dispose(); }
      const list = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of list) {
        if (m && m.dispose && !(m.userData && m.userData._keep) && !ms.has(m)) { ms.add(m); m.dispose(); }
      }
    });
  }

  // 太阳翼/车轮：V4 与 Legacy 的 userData 约定一致，但用各自实现更稳妥
  function syncPartSolarPose(g, anim, kind) {
    if (!g) return;
    if (g.userData && g.userData._rmModel === 'v4' && V4.syncPartSolarPose) return V4.syncPartSolarPose(g, anim, kind);
    return Legacy.syncPartSolarPose ? Legacy.syncPartSolarPose(g, anim, kind) : undefined;
  }
  function syncPartWheelHeading(g, th) {
    if (!g) return;
    if (g.userData && g.userData._rmModel === 'v4' && V4.syncPartWheelHeading) return V4.syncPartWheelHeading(g, th);
    return Legacy.syncPartWheelHeading ? Legacy.syncPartWheelHeading(g, th) : undefined;
  }

  // 尾焰/喷管由游戏 Xfl() 统一驱动（V4 的 pl/nz/gimbals 与旧约定兼容）；这里只保留 Legacy 的附加效果
  function updateRocketEffects(rocket, options) {
    if (rocket && Legacy.updateRocketEffects) return Legacy.updateRocketEffects(rocket, options);
  }

  function prewarm() {
    try { if (V4.prewarm) V4.prewarm(); } catch (_) { }
    try { if (Legacy.prewarm) Legacy.prewarm(); } catch (_) { }
  }

  const facade = Object.assign({}, Legacy, {
    PARTS: Legacy.PARTS,
    PARTS_BY_ID: Legacy.PARTS_BY_ID,
    buildPart,
    disposeRocket,
    updateRocketEffects,
    syncPartSolarPose,
    syncPartWheelHeading,
    prewarm,
    v4PartIds: V4.PARTS ? V4.PARTS.map(p => p.id) : [],
    modelInfo: { legacy: 'v3 (166)', v4: 'v4 (140)', mergedAt: '2026-12-20', legacyKinds: ['pc', 'dc'], legacyIds: ['isF', 'f5'] }
  });
  root.RocketModel = facade;
  root.RocketModelMergedInfo = facade.modelInfo;
})(typeof self !== 'undefined' ? self : this);

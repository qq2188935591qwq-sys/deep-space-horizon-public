import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function extractScriptBlocks(src) {
  const blocks = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(src))) blocks.push(m[1]);
  return blocks;
}

const mainScript = extractScriptBlocks(html).find((s) => s.includes('function computeSolarVisibility('));
assert.ok(mainScript, 'Main script must define computeSolarVisibility');

function loadFn(name) {
  const start = mainScript.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Missing function ${name}`);
  let depth = 0, i = mainScript.indexOf('{', start);
  for (; i < mainScript.length; i++) {
    if (mainScript[i] === '{') depth++;
    else if (mainScript[i] === '}') {
      depth--;
      if (depth === 0) return mainScript.slice(start, i + 1);
    }
  }
  throw new Error(`Unclosed function ${name}`);
}

function makeLightingCtx() {
  const code = [
    'const cl = (x,a,b)=>Math.min(b,Math.max(a,x));',
    loadFn('smoothstep'),
    loadFn('computeSolarVisibility'),
    loadFn('computeEarthshineFactor'),
    loadFn('computePlumeGlowTarget'),
    loadFn('stepPlumeGlow'),
    loadFn('computePostConfig'),
    loadFn('computeAtmoModel'),
    'this.exports = { computeSolarVisibility, computeEarthshineFactor, computePlumeGlowTarget, stepPlumeGlow, computePostConfig, computeAtmoModel };',
  ].join('\n');
  const ctx = { Math, exports: null };
  vm.runInNewContext(code, ctx);
  return ctx.exports;
}

test('computeSolarVisibility produces smooth umbra, penumbra, and sunlit values', () => {
  const { computeSolarVisibility } = makeLightingCtx();
  const R = 637100;
  // Directly sunlit side
  assert.equal(computeSolarVisibility([R * 1.15, 0, 0], [1, 0, 0], R, 0.0046), 1);
  // Deep umbra behind Earth
  assert.equal(computeSolarVisibility([-R * 1.15, 0, 0], [1, 0, 0], R, 0.0046), 0);
  // Just past tangent edge => full sun
  assert.equal(computeSolarVisibility([-R * 1.15, R * 1.25, 0], [1, 0, 0], R, 0.0046), 1);
  // Penumbra transition right near edge must lie strictly between 0 and 1
  const penumbra = computeSolarVisibility([-R * 1.15, R * 1.00, 0], [1, 0, 0], R, 0.0046);
  assert.ok(penumbra > 0 && penumbra < 1, `Expected penumbra in (0,1), got ${penumbra}`);
});

test('computeEarthshineFactor reflects sunlit Earth on orbiting craft and Moon, zero on Mars', () => {
  const { computeEarthshineFactor } = makeLightingCtx();
  const earth = { ty: 'earth', p: 0, R: 637100 };
  const moon = { ty: 'moon', p: 1, R: 173700 };
  const mars = { ty: 'mars', p: 0, R: 339000 };

  // Low Earth orbit on sunlit side vs night side
  const leoDay = computeEarthshineFactor({ body: earth, rRel: [680000, 0, 0], sunDir: [1, 0, 0], earthR: 637100 });
  const leoNight = computeEarthshineFactor({ body: earth, rRel: [-680000, 0, 0], sunDir: [1, 0, 0], earthR: 637100 });
  assert.ok(leoDay.intensity > leoNight.intensity, 'Dayside LEO receives stronger Earthshine');
  assert.ok(leoNight.intensity > 0.05, 'Nightside LEO retains blue Earthshine fill so craft never snaps to pure black');
  assert.ok(leoNight.b > leoNight.r, 'Earthshine must be blue-tinted');

  // Lunar night side seeing full sunlit Earth
  const lunarFullEarth = computeEarthshineFactor({
    body: moon, earthIdx: 1, earthRel: [-38440000, 0, 0], sunDir: [1, 0, 0], earthR: 637100,
  });
  const lunarNewEarth = computeEarthshineFactor({
    body: moon, earthIdx: 1, earthRel: [38440000, 0, 0], sunDir: [1, 0, 0], earthR: 637100,
  });
  assert.ok(lunarFullEarth.intensity > lunarNewEarth.intensity, 'Full Earth gives stronger Earthshine on Moon than New Earth');
  assert.ok(lunarFullEarth.b > lunarFullEarth.r, 'Lunar Earthshine is cool blue-silver');

  // Distant Mars receives zero Earthshine
  const marsEs = computeEarthshineFactor({ body: mars, rRel: [400000, 0, 0], sunDir: [1, 0, 0], earthR: 637100 });
  assert.equal(marsEs.intensity, 0);
});

test('computePlumeGlowTarget distinguishes engine profiles and stepPlumeGlow decays smoothly', () => {
  const { computePlumeGlowTarget, stepPlumeGlow } = makeLightingCtx();
  const sl = computePlumeGlowTarget({ thrust: 1000, thr: 1, profile: 'liq-sl', df: 1, span: 20 });
  const vac = computePlumeGlowTarget({ thrust: 1000, thr: 1, profile: 'liq-vac', df: 1, span: 20 });
  const sol = computePlumeGlowTarget({ thrust: 1000, thr: 1, profile: 'solid', df: 1, span: 20 });
  const ion = computePlumeGlowTarget({ thrust: 10, thr: 1, profile: 'ion', df: 1, span: 10 });
  const off = computePlumeGlowTarget({ thrust: 0, thr: 0, profile: 'liq-sl', hi: 0 });
  const reentry = computePlumeGlowTarget({ thrust: 0, thr: 0, profile: 'liq-sl', hi: 1.1, dead: 0, gnd: 0 });

  assert.ok(sol.intensity > sl.intensity && sl.intensity > vac.intensity && vac.intensity > ion.intensity);
  assert.equal(ion.hex, 0x48beff);
  assert.equal(vac.hex, 0x9ec6ff);
  assert.equal(off.intensity, 0);
  assert.ok(reentry.intensity > 4);

  // Ignition ramps faster than shutdown cooldown
  const up = stepPlumeGlow(0, 18, 0.1);
  const down = stepPlumeGlow(18, 0, 0.1);
  assert.ok(up / 18 > (18 - down) / 18, 'Ignition ramp should rise faster than post-cutoff thermal decay');
  assert.ok(down > 0 && down < 18, 'Shutdown glow must decay smoothly instead of snapping to zero');
});

test('cinematic lighting pipeline keeps per-planet atmospheres, selective bloom, Main Menu XPOST, and high-contrast envSpace', () => {
  const { computePostConfig, computeAtmoModel } = makeLightingCtx();
  const ext = computePostConfig({ qLevel: 3, tier: 0, isSoft: false, isMobile: false });
  const med = computePostConfig({ qLevel: 1, tier: 0, isSoft: false, isMobile: false });
  const low = computePostConfig({ qLevel: 0, tier: 0, isSoft: false, isMobile: false });
  assert.equal(ext.bloomThreshold, 0.96);
  assert.equal(ext.exposure, 0.95);
  assert.ok(ext.bloom && ext.ssao && ext.fxaa);
  assert.ok(med.bloom && !med.ssao);
  assert.equal(low.enabled, false);

  const earthAt = computeAtmoModel({ R: 637100, atm: [1.225, 8500, 120000], ty: 'earth' });
  const marsAt = computeAtmoModel({ R: 339000, atm: [0.02, 11100, 100000], ty: 'mars' });
  const venusAt = computeAtmoModel({ R: 605200, atm: [65, 15900, 180000], ty: 'venus' });
  assert.ok(earthAt.bR[2] > earthAt.bR[0], 'Earth Rayleigh scattering must favor blue');
  assert.ok(marsAt.bR[0] > marsAt.bR[2], 'Mars scattering must favor warm red-amber');
  assert.ok(venusAt.bR[0] > venusAt.bR[2] && venusAt.bM[0] > marsAt.bM[0], 'Venus must keep dense amber haze');

  // Verify shader and Main Menu 2.0 integration markers
  assert.ok(html.includes('vec3 esTerm=uES*clamp(dot(n,uEsDir)*.85+.15,0.,1.)*(1.-lam);'));
  assert.ok(html.includes('float ngtMask=1.-smoothstep(-.18,.018,ndGeo);'));
  assert.ok(html.includes('XPOST.renderScenes(passes,true,po,false,{cam:_camM})'));
  assert.ok(html.includes('c.width=1024;c.height=512;'));
});

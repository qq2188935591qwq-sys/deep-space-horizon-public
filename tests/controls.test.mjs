import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function extractScriptBlocks(source) {
  const blocks = [];
  let idx = 0;
  while (true) {
    const sTag = source.indexOf('<script', idx);
    if (sTag === -1) break;
    const sClose = source.indexOf('>', sTag);
    if (sClose === -1) break;
    const tagContent = source.slice(sTag, sClose + 1);
    if (/\bsrc\s*=/i.test(tagContent)) {
      idx = sClose + 1;
      continue;
    }
    const eTag = source.indexOf('</script>', sClose);
    if (eTag === -1) break;
    blocks.push(source.slice(sClose + 1, eTag));
    idx = eTag + 9;
  }
  return blocks;
}

function loadSteeringHelpers() {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('function camSteerTarget'));
  assert.ok(mainScript, 'Main script with camSteerTarget must exist in index.html');

  const start = mainScript.indexOf('function camSteerTarget(');
  assert.ok(start >= 0, 'camSteerTarget function must exist in index.html');
  let depth = 0, end = -1;
  for (let i = mainScript.indexOf('{', start); i < mainScript.length; i++) {
    if (mainScript[i] === '{') depth++;
    else if (mainScript[i] === '}') {
      depth--;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  assert.ok(end > start, 'camSteerTarget function must have balanced braces');
  const steerFn = mainScript.slice(start, end);

  const snippet = `
    'use strict';
    const PI = Math.PI;
    const cl = (x,a,b)=>Math.min(b,Math.max(a,x));
    const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
    const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const len=a=>Math.hypot(a[0],a[1],a[2]);
    const cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const nr=a=>mul(a,1/(len(a)||1));
    ${steerFn}
    this.exports = { add, sub, mul, dot, len, cr, nr, camSteerTarget };
  `;
  const ctx = { Math, exports: null };
  vm.runInNewContext(snippet, ctx);
  return ctx.exports;
}

function rotateVec(v, omega, dt, h) {
  const wLen = h.len(omega);
  if (wLen < 1e-12) return v.slice();
  const k = h.mul(omega, 1 / wLen);
  const th = wLen * dt;
  const c = Math.cos(th);
  const s = Math.sin(th);
  // Rodrigues' rotation formula: v*cos(th) + (k x v)*sin(th) + k*(k.v)*(1-cos(th))
  return h.add(
    h.add(h.mul(v, c), h.mul(h.cr(k, v), s)),
    h.mul(k, h.dot(k, v) * (1 - c))
  );
}

function basisFromYawPitch(yaw, pitch, h) {
  const cp = Math.cos(pitch);
  const off = [Math.cos(yaw) * cp, Math.sin(pitch), Math.sin(yaw) * cp];
  const Fw = h.nr(h.mul(off, -1));
  const upv = [0, 1, 0];
  const Rt = h.nr(h.cr(Fw, upv));
  const Up = h.cr(Rt, Fw);
  return { Fw, Rt, Up };
}

test('all inline <script> blocks in index.html have valid JavaScript syntax', () => {
  const blocks = extractScriptBlocks(html);
  assert.ok(blocks.length >= 3, 'Expected multiple inline scripts in index.html');
  for (let i = 0; i < blocks.length; i++) {
    assert.doesNotThrow(() => {
      new vm.Script(blocks[i], { filename: `index-inline-${i}.js` });
    }, `Inline script #${i} should compile without syntax errors`);
  }
});

test('camera-relative steering: Left/Right always move rocket nose screen-left/screen-right across all camera yaws', () => {
  const h = loadSteeringHelpers();
  const yaws = [0, Math.PI / 4, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 2.7];

  for (const yaw of yaws) {
    const { Fw, Rt, Up } = basisFromYawPitch(yaw, 0.22, h);
    const nose = Up.slice(); // vertical rocket in screen Up direction

    // Press Left (padX = -1)
    const wLeft = h.camSteerTarget(nose, Fw, Rt, Up, -1, 0, 0, 0.5);
    const noseAfterLeft = rotateVec(nose, wLeft, 0.1, h);
    const deltaLeft = h.sub(noseAfterLeft, nose);
    assert.ok(
      h.dot(deltaLeft, h.mul(Rt, -1)) > 0.04,
      `yaw=${yaw}: pressing Left must deflect nose toward -Rt (got ${h.dot(deltaLeft, Rt)})`
    );

    // Press Right (padX = +1)
    const wRight = h.camSteerTarget(nose, Fw, Rt, Up, 1, 0, 0, 0.5);
    const noseAfterRight = rotateVec(nose, wRight, 0.1, h);
    const deltaRight = h.sub(noseAfterRight, nose);
    assert.ok(
      h.dot(deltaRight, Rt) > 0.04,
      `yaw=${yaw}: pressing Right must deflect nose toward +Rt`
    );
  }
});

test('camera-relative steering: works identically when rocket points away (+Fw) or toward (-Fw) camera', () => {
  const h = loadSteeringHelpers();
  const { Fw, Rt, Up } = basisFromYawPitch(1.8, 0.15, h);

  for (const nose of [Fw, h.mul(Fw, -1)]) {
    const cases = [
      { name: 'Left', px: -1, py: 0, expectDir: h.mul(Rt, -1) },
      { name: 'Right', px: 1, py: 0, expectDir: Rt },
      { name: 'Up', px: 0, py: -1, expectDir: Up },
      { name: 'Down', px: 0, py: 1, expectDir: h.mul(Up, -1) },
    ];
    for (const c of cases) {
      const w = h.camSteerTarget(nose, Fw, Rt, Up, c.px, c.py, 0, 0.5);
      const next = rotateVec(nose, w, 0.1, h);
      const d = h.sub(next, nose);
      assert.ok(
        h.dot(d, c.expectDir) > 0.04,
        `${c.name} steering should move nose along expected screen axis`
      );
    }
  }
});

test('camera-relative steering: handles parallel and antiparallel edge cases cleanly without NaN', () => {
  const h = loadSteeringHelpers();
  const { Fw, Rt, Up } = basisFromYawPitch(0, 0.2, h);

  // Parallel: nose already points screen-left (-Rt) and user holds Left
  const wPara = h.camSteerTarget(h.mul(Rt, -1), Fw, Rt, Up, -1, 0, 0, 0.5);
  assert.ok(h.len(wPara) < 1e-6, 'Parallel target should yield near-zero angular velocity');

  // Antiparallel: nose points Up and user presses Down
  const wAntiUp = h.camSteerTarget(Up, Fw, Rt, Up, 0, 1, 0, 0.5);
  assert.ok(Number.isFinite(wAntiUp[0]) && Number.isFinite(wAntiUp[1]) && Number.isFinite(wAntiUp[2]));
  assert.ok(Math.abs(h.len(wAntiUp) - 0.5) < 1e-5, 'Antiparallel Down should apply full steering rate');
  assert.ok(Math.abs(h.dot(wAntiUp, Up)) < 1e-6, 'Antiparallel rotation axis must be orthogonal to nose');

  // Antiparallel: nose points Right (+Rt) and user presses Left
  const wAntiSide = h.camSteerTarget(Rt, Fw, Rt, Up, -1, 0, 0, 0.5);
  assert.ok(Math.abs(h.len(wAntiSide) - 0.5) < 1e-5, 'Antiparallel Left should apply full steering rate');
  assert.ok(Math.abs(h.dot(wAntiSide, Rt)) < 1e-6, 'Antiparallel rotation axis must be orthogonal to nose');
});

test('roll input rotates strictly around the rocket nose axis', () => {
  const h = loadSteeringHelpers();
  const { Fw, Rt, Up } = basisFromYawPitch(0.7, 0.3, h);
  const nose = h.nr(h.add(Up, h.mul(Fw, 0.5)));

  const wRoll = h.camSteerTarget(nose, Fw, Rt, Up, 0, 0, 1, 0.5);
  assert.ok(Math.abs(h.len(wRoll) - 0.5) < 1e-6);
  assert.ok(Math.abs(h.dot(h.nr(wRoll), nose) - 1) < 1e-6, 'Positive roll axis must equal nose');

  const wRollNeg = h.camSteerTarget(nose, Fw, Rt, Up, 0, 0, -1, 0.5);
  assert.ok(Math.abs(h.dot(h.nr(wRollNeg), nose) + 1) < 1e-6, 'Negative roll axis must equal -nose');
});

test('index.html uses local bundled NASA/SSS 4K-8K textures, local PD audio, offline SFX/Starship audio, and Rayleigh/Mie uniforms', () => {
  assert.ok(!html.includes('solarsystemscope.com/textures/download'), 'Should not use CORS-blocked solarsystemscope URLs');
  assert.ok(!html.includes('commons.wikimedia.org/wiki/Special:FilePath'), 'Should not use rate-limited Wikimedia redirects');
  assert.ok(!html.includes('cdn.jsdelivr.net/gh/rse/soundfx'), 'All SFX must be bundled offline under ./assets/audio/sfx/');
  for (const key of ['click', 'stage', 'boom', 'thud', 'chute', 'rcs', 'milestone', 'warn', 'ign', 'roar']) {
    assert.ok(html.includes(`${key}:`), `SFX_URL must contain key '${key}'`);
  }
  assert.ok(html.includes('earthSpec:') && html.includes('earthClouds:') && html.includes('earthLights:') && html.includes('earthBump:') && html.includes('satRing:'));

  // Verify every ./assets/tex/* file in SRC exists and has a valid image header
  const texMatches = [...html.matchAll(/['"]\.\/(assets\/tex\/[^'"]+)['"]/g)].map(m => m[1]);
  assert.ok(texMatches.length >= 24, `Expected >= 24 local planetary textures, got ${texMatches.length}`);
  for (const rel of texMatches) {
    const abs = new URL(`../${rel}`, import.meta.url);
    assert.ok(fs.existsSync(abs), `Missing texture asset: ${rel}`);
    const buf = fs.readFileSync(abs);
    assert.ok(buf.length > 10000, `Texture asset too small: ${rel}`);
    const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    assert.ok(isJpg || isPng, `Invalid image header for ${rel}`);
  }

  // Verify every ./assets/audio/* file in MOVS exists and is valid MP3
  const audMatches = [...html.matchAll(/['"]\.\/(assets\/audio\/nw_[^'"]+)['"]/g)].map(m => m[1]);
  assert.equal(audMatches.length, 4, 'Expected 4 From the New World movements');
  for (const rel of audMatches) {
    const abs = new URL(`../${rel}`, import.meta.url);
    assert.ok(fs.existsSync(abs), `Missing audio asset: ${rel}`);
    const buf = fs.readFileSync(abs);
    assert.ok(buf.length > 1000000, `Audio asset unexpectedly small: ${rel}`);
  }

  // Verify all 10 offline SFX files including Starship ignition/roar exist
  const sfxFiles = ['click4.mp3', 'cannon2.mp3', 'cannon1.mp3', 'punch1.mp3', 'whoosh2.mp3', 'whoosh5.mp3', 'chime2.mp3', 'alarm1.mp3', 'starship_ign.mp3', 'starship_roar.mp3'];
  for (const f of sfxFiles) {
    assert.ok(html.includes(f), `SFX_URL missing '${f}'`);
    const abs = new URL(`../assets/audio/sfx/${f}`, import.meta.url);
    assert.ok(fs.existsSync(abs), `Missing offline SFX file: assets/audio/sfx/${f}`);
    assert.ok(fs.statSync(abs).size > 500, `Offline SFX file empty: ${f}`);
  }

  // Verify atmospheric Rayleigh+Mie and bump shader uniforms exist in both FS shader and build(RT)
  for (const sym of ['hBump', 'bumpSc', 'bumpMap', 'bR', 'bM', 'chap']) {
    assert.ok(html.includes(sym), `Shader/uniform parity missing symbol: ${sym}`);
  }
});

test('computeAtmoModel returns physical Rayleigh+Mie spectra across planets', () => {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find(s => s.includes('function computeAtmoModel'));
  assert.ok(mainScript, 'computeAtmoModel must exist in index.html');
  const start = mainScript.indexOf('function computeAtmoModel(');
  let depth = 0, end = -1;
  for (let i = mainScript.indexOf('{', start); i < mainScript.length; i++) {
    if (mainScript[i] === '{') depth++;
    else if (mainScript[i] === '}') {
      depth--;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  const ctx = { exports: null };
  vm.runInNewContext(`${mainScript.slice(start, end)}; this.exports = computeAtmoModel;`, ctx);
  const fn = ctx.exports;

  const earth = fn({ R: 6.371e5, atm: [1.225, 8500, 1e5], ty: 'earth', gl: [.34, .58, 1] });
  assert.ok(earth.AR > 1.05 && earth.Hs > 0);
  assert.ok(earth.bR[2] > earth.bR[1] && earth.bR[1] > earth.bR[0], 'Earth Rayleigh must scatter blue strongest');

  const mars = fn({ R: 3.39e5, atm: [.02, 11100, 8e4], ty: 'mars', gl: [1, .55, .35] });
  assert.ok(mars.bR[0] > mars.bR[2], 'Mars dusty atmosphere must scatter red/ochre strongest');

  const moon = fn({ R: 1.737e5, ty: 'moon' });
  assert.equal(moon.AR, 1, 'Airless worlds have AR === 1');
});

test('resolveNewWorldMovement maps every game phase to the expected From the New World movement', () => {
  const blocks = extractScriptBlocks(html);
  const bgmScript = blocks.find(s => s.includes('function resolveNewWorldMovement'));
  assert.ok(bgmScript, 'resolveNewWorldMovement must exist in index.html');
  const start = bgmScript.indexOf('function resolveNewWorldMovement(');
  let depth = 0, end = -1;
  for (let i = bgmScript.indexOf('{', start); i < bgmScript.length; i++) {
    if (bgmScript[i] === '{') depth++;
    else if (bgmScript[i] === '}') {
      depth--;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  const ctx = { exports: null };
  vm.runInNewContext(`${bgmScript.slice(start, end)}; this.exports = resolveNewWorldMovement;`, ctx);
  const resolve = ctx.exports;

  assert.equal(resolve({ hasIntro: true, mode: 'vab', bodyIdx: 1, inAtm: true }), 'm4', 'VAB plays Mvmt IV (Allegro con fuoco)');
  assert.equal(resolve({ hasIntro: false, mode: 'vab', bodyIdx: 1, inAtm: true }), 'm4', 'VAB plays Mvmt IV (Allegro con fuoco)');
  assert.equal(resolve({ hasIntro: false, mode: 'fl', bodyIdx: 1, inAtm: true }), 'm4', 'Launch / Atmospheric flight plays Mvmt IV (Allegro con fuoco)');
  assert.equal(resolve({ hasIntro: false, mode: 'fl', bodyIdx: 1, inAtm: false }), 'm1', 'Earth orbital cruise plays Mvmt I (Adagio-Allegro molto)');
  assert.equal(resolve({ hasIntro: false, mode: 'mp', bodyIdx: 1, inAtm: false }), 'm1', 'Solar system map over Earth orbit plays Mvmt I');
  assert.equal(resolve({ hasIntro: false, mode: 'fl', bodyIdx: 2, inAtm: false }), 'm3', 'Moon SOI plays Mvmt III (Scherzo)');
  assert.equal(resolve({ hasIntro: false, mode: 'mp', bodyIdx: 7, inAtm: false }), 'm3', 'Saturn SOI plays Mvmt III (Scherzo)');
  assert.equal(resolve({ hasIntro: false, mode: 'fl', bodyIdx: 1, inAtm: true, manualMov: 'm2' }), 'm2', 'Manual override takes precedence');
});

function loadNamedFn(name) {
  const blocks = extractScriptBlocks(html);
  const script = blocks.find((s) => s.includes(`function ${name}(`));
  assert.ok(script, `${name} must exist in index.html`);
  const start = script.indexOf(`function ${name}(`);
  let depth = 0, end = -1;
  for (let i = script.indexOf('{', start); i < script.length; i++) {
    if (script[i] === '{') depth++;
    else if (script[i] === '}') {
      depth--;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  assert.ok(end > start, `${name} must have balanced braces`);
  const ctx = { exports: null };
  vm.runInNewContext(`${script.slice(start, end)}; this.exports = ${name};`, ctx);
  return ctx.exports;
}

test('pickDefaultQuality unlocks ultra default on desktop, defaults mobile to high for FPS, and protects low-RAM/software WebGL', () => {
  const pick = loadNamedFn('pickDefaultQuality');
  assert.equal(pick({ isSoft: false, isMobile: false, memGB: 16 }), 3, 'High-RAM desktop defaults to ultra');
  assert.equal(pick({ isSoft: false, isMobile: false, memGB: 5 }), 2, 'Mid-RAM device defaults to high');
  assert.equal(pick({ isSoft: false, isMobile: true, memGB: 8 }), 2, 'Mobile defaults to high (2K textures/no SSR) instead of ultra, to protect frame rate');
  assert.equal(pick({ isSoft: false, isMobile: true, memGB: 4 }), 1, 'Low-RAM 4GB mobile defaults to medium');
  assert.equal(pick({ isSoft: false, isMobile: false, memGB: 4 }), 1, 'Low-RAM device defaults to medium');
  assert.equal(pick({ isSoft: true, isMobile: false, memGB: 16 }), 1, 'Software WebGL defaults to medium');
  assert.equal(pick({ saved: '0', isMobile: false, memGB: 16 }), 0, 'Saved localStorage quality overrides heuristic');
  assert.equal(pick({ saved: '99', isMobile: false, memGB: 16 }), 3, 'Out-of-range saved quality clamps cleanly');
});

test('computeTexBudget keeps desktop 4K but caps mobile maps at 2K, respecting low-RAM and MAX_TEXTURE_SIZE', () => {
  const budget = loadNamedFn('computeTexBudget');
  // Medium tier / 4GB mobile stays bounded at 1024 hero / 512 secondary
  assert.equal(budget({ maxTex: 16384, isMobile: true, memGB: 4, qLevel: 1, key: 'earth' }), 1024);
  assert.equal(budget({ maxTex: 16384, isMobile: true, memGB: 4, qLevel: 1, key: 'earthBump' }), 512);
  assert.equal(budget({ maxTex: 16384, isMobile: true, memGB: 4, qLevel: 1, key: 'venus' }), 512);

  // Mobile is capped at 2048 hero / 1024 secondary even at ultra (memory bandwidth + FPS guard)
  assert.equal(budget({ maxTex: 16384, isMobile: true, memGB: 8, qLevel: 3, key: 'earth' }), 2048);
  assert.equal(budget({ maxTex: 16384, isMobile: true, memGB: 8, qLevel: 3, key: 'earthClouds' }), 1024);
  // Desktop ultra keeps 4096 hero & planetary maps and 2048 secondary maps
  assert.equal(budget({ maxTex: 16384, isMobile: false, memGB: 16, qLevel: 3, key: 'earth' }), 4096);
  assert.equal(budget({ maxTex: 16384, isMobile: false, memGB: 16, qLevel: 3, key: 'venus' }), 4096);
  assert.equal(budget({ maxTex: 16384, isMobile: false, memGB: 16, qLevel: 3, key: 'ceres' }), 4096);
  assert.equal(budget({ maxTex: 16384, isMobile: false, memGB: 16, qLevel: 3, key: 'gan' }), 4096);
  assert.equal(budget({ maxTex: 16384, isMobile: false, memGB: 16, qLevel: 3, key: 'enc' }), 4096);
  assert.equal(budget({ maxTex: 16384, isMobile: false, memGB: 16, qLevel: 3, key: 'earthClouds' }), 2048);
  assert.equal(budget({ maxTex: 16384, isMobile: false, memGB: 16, qLevel: 3, key: 'earthSpec' }), 2048);

  // Low tier or software WebGL keeps memory minimal
  assert.equal(budget({ maxTex: 8192, isSoft: true, qLevel: 1, key: 'earth' }), 1024);
  assert.equal(budget({ maxTex: 8192, isSoft: true, qLevel: 1, key: 'plu' }), 512);

  // Never exceeds WebGL MAX_TEXTURE_SIZE
  assert.equal(budget({ maxTex: 2048, isMobile: false, memGB: 16, qLevel: 3, key: 'earth' }), 2048);
});

test('imgDimsFromBuffer reads real PNG and JPEG dimensions from bundled textures', () => {
  const parseDims = loadNamedFn('imgDimsFromBuffer');
  const ring = new Uint8Array(fs.readFileSync(new URL('../assets/tex/saturn_ring.png', import.meta.url)));
  const ringDims = parseDims(ring);
  assert.ok(ringDims && ringDims.w >= 1024 && ringDims.h >= 64, `Expected valid PNG dims, got ${JSON.stringify(ringDims)}`);

  const earth = new Uint8Array(fs.readFileSync(new URL('../assets/tex/earth.jpg', import.meta.url)));
  const earthDims = parseDims(earth);
  assert.ok(earthDims && earthDims.w >= 4096 && earthDims.h >= 2048, `Expected valid JPEG dims, got ${JSON.stringify(earthDims)}`);
});

test('index.html enforces lazy terrain generation, disposal, and webglcontextlost guards', () => {
  assert.ok(!html.includes('正在预加载天体地形'), 'Must not eagerly generate all 14 planetary terrains on boot');
  assert.ok(html.includes('webglcontextlost') && html.includes('webglcontextrestored'), 'Must handle WebGL context loss and recovery');
  assert.ok(html.includes('disposeObj('), 'Must dispose destroyed rocket/debris/icon GPU resources');
});

test('propellant helpers classify solid boosters, inline solid stages, and liquid parts accurately', () => {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('function isSolidProp('));
  assert.ok(mainScript, 'Main script must define isSolidProp');
  const fns = ['isSolidProp', 'propType', 'plumeProfile'].map((name) => {
    const start = mainScript.indexOf(`function ${name}(`);
    let depth = 0, end = -1;
    for (let i = mainScript.indexOf('{', start); i < mainScript.length; i++) {
      if (mainScript[i] === '{') depth++;
      else if (mainScript[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    return mainScript.slice(start, end);
  }).join('\n');
  const ctx = { exports: null };
  vm.runInNewContext(`${fns}; this.exports = { isSolidProp, propType, plumeProfile };`, ctx);
  const { isSolidProp, propType, plumeProfile } = ctx.exports;

  assert.equal(isSolidProp({ id: 'sb', k: 'sb', n: 'r', fuel: 'solid' }), true);
  assert.equal(isSolidProp({ id: 'srM', k: 'sb', n: 'tb', fuel: 'solid' }), true);
  assert.equal(isSolidProp({ id: 'soyB', k: 'sb', n: 'r', fuel: 'liquid' }), false);
  assert.equal(isSolidProp({ id: 'eL', k: 'en', n: 'tb' }), false);

  assert.equal(propType({ id: 'srL', k: 'sb', n: 'tb', fuel: 'solid' }), 'solid');
  assert.equal(propType({ id: 'soyB', k: 'sb', n: 'r', fuel: 'liquid' }), 'liquid');
  assert.equal(propType({ id: 'tM', k: 'tk', n: 'tb' }), 'liquid');
  assert.equal(propType({ id: 'pod', k: 'pod', n: 'tb' }), null);

  assert.equal(plumeProfile({ id: 'srM', k: 'sb', n: 'tb', fuel: 'solid', e: [6.8e5, 215, 250] }), 'solid');
  assert.equal(plumeProfile({ id: 'eV', k: 'en', e: [7e4, 190, 350] }), 'liq-vac');
  assert.equal(plumeProfile({ id: 'eL', k: 'en', e: [1.9e6, 285, 320] }), 'liq-sl');
  assert.equal(plumeProfile({ id: 'be3', k: 'en', e: [4.9e5, 380, 455] }), 'liq-vac');
});

test('st() separates liquid/solid fuel totals and stages inline solid cores by decoupler height', () => {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('function st('));
  assert.ok(mainScript, 'Main script must define st()');
  const extract = (name) => {
    const start = mainScript.indexOf(`function ${name}(`);
    let depth = 0, end = -1;
    for (let i = mainScript.indexOf('{', start); i < mainScript.length; i++) {
      if (mainScript[i] === '{') depth++;
      else if (mainScript[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    return mainScript.slice(start, end);
  };
  const ctx = { G0: 9.81, exports: null };
  vm.runInNewContext(`${extract('isSolidProp')}\n${extract('st')}\nthis.exports = st;`, ctx);
  const st = ctx.exports;

  // Stack: inline solid core srM (y=1.8) -> decoupler dc (y=3.7) -> liquid upper tank tM (y=5.1) + eV (y=4.2) + pod (y=7.0)
  const parts = [
    { d: { id: 'srM', k: 'sb', n: 'tb', fuel: 'solid', m: 720, f: 8200, e: [6.8e5, 215, 250] }, y: 1.8, f: 8200 },
    { d: { id: 'dc', k: 'dc', n: 'tb', m: 60 }, y: 3.7, f: 0 },
    { d: { id: 'eV', k: 'en', n: 'tb', m: 300, e: [7e4, 190, 350] }, y: 4.2, f: 0 },
    { d: { id: 'tM', k: 'tk', n: 'tb', m: 500, f: 5200 }, y: 5.1, f: 5200 },
    { d: { id: 'pod', k: 'pod', n: 'tb', m: 1200 }, y: 7.0, f: 0 },
    // Side solid booster (stage 0)
    { d: { id: 'sb', k: 'sb', n: 'r', fuel: 'solid', m: 450, f: 3500, e: [3.3e5, 200, 235] }, y: 2.5, f: 3500 },
  ];
  const res = st(parts);
  assert.equal(res.n, 2, 'Should compute 2 stages: bottom solid core+booster in S0 and upper liquid stage in S1');
  assert.equal(res.solF, 8200 + 3500);
  assert.equal(res.liqF, 5200);
  assert.equal(res.sd[0].hasSol, 1);
  assert.equal(res.sd[0].sf, 8200 + 3500);
  assert.equal(res.sd[1].hasLiq, 1);
  assert.equal(res.sd[1].hasSol, 0);
  assert.equal(res.sd[1].lf, 5200);
  assert.ok(res.dv > 2000 && res.twr > 4, 'Should compute valid Δv and TWR');
});

test('volumetric plume shader, pad Z-fighting fix, landing assist HUD, and audio parity hold', () => {
  for (const sym of ['PLUME_VS', 'PLUME_FS', 'uTm', 'uThr', 'uSl', 'uVac', 'uKind', 'normalBias']) {
    assert.ok(html.includes(sym), `Missing expected symbol: ${sym}`);
  }
  const xlhMatch = html.match(/function Xlh\(\)\{[\s\S]*?\n\}/);
  assert.ok(xlhMatch && !xlhMatch[0].includes('if(1||'), 'Landing assist HUD Xlh() must be enabled (no 1|| guard)');
  assert.ok(html.includes('requestAnimationFrame(step)'), 'VAB fillBar should batch icon generation smoothly');
  assert.ok(html.includes('function audUpd(') && html.includes('function resolveNewWorldMovement('), 'Audio system must remain intact');
});

test('loadTex flips ImageBitmap vertically so WebGL planets and skybox render right-side-up', () => {
  const loadTexMatch = html.match(/const loadTex=[\s\S]*?return null\};/);
  assert.ok(loadTexMatch, 'loadTex must exist in index.html');
  assert.ok(loadTexMatch[0].includes("imageOrientation:'flipY'"), 'loadTex must request imageOrientation: flipY for ImageBitmap');
  assert.ok(loadTexMatch[0].includes('t.flipY=!flipped'), 'loadTex must set t.flipY = !flipped to avoid double-flip on canvas fallback');
});

test('all presets in PRE resolve valid parts, achieve TWR >= 1.0, and provide ample orbital/deep-space Δv', () => {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('const PRE=['));
  assert.ok(mainScript, 'Main script must define PRE and D');

  const dStart = mainScript.indexOf('const D=[');
  const dEnd = mainScript.indexOf('function brushed()');
  const preStart = mainScript.indexOf('const PRE=[');
  const preEnd = mainScript.indexOf('function preset(sp)');
  assert.ok(dStart >= 0 && dEnd > dStart && preStart >= 0 && preEnd > preStart);

  const extractFn = (name) => {
    const start = mainScript.indexOf(`function ${name}(`);
    let depth = 0, end = -1;
    for (let i = mainScript.indexOf('{', start); i < mainScript.length; i++) {
      if (mainScript[i] === '{') depth++;
      else if (mainScript[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    return mainScript.slice(start, end);
  };

  const snippet = `
    const PI = Math.PI, G0 = 9.81;
    ${mainScript.slice(dStart, dEnd)}
    ${extractFn('isSolidProp')}
    ${extractFn('propType')}
    ${extractFn('plumeProfile')}
    ${extractFn('st')}
    ${mainScript.slice(preStart, preEnd)}
    this.exports = { D, DM, PRE, st, plumeProfile };
  `;
  const ctx = { Math, exports: null };
  vm.runInNewContext(snippet, ctx);
  const { D, DM, PRE, st, plumeProfile } = ctx.exports;

  assert.ok(PRE.length >= 17, `Expected >= 17 presets including SLS & VASIMR & HabRing, got ${PRE.length}`);
  assert.ok(D.length >= 90, `Expected >= 90 modular + preset parts, got ${D.length}`);
  assert.equal(plumeProfile(DM.eIon), 'ion');
  assert.equal(plumeProfile(DM.eNuc), 'nuc');

  for (const pr of PRE) {
    const built = [];
    for (const t of pr.p) {
      const [id, rel, pi, th0 = 0, n = 1, dy = 0] = t;
      const d = DM[id];
      assert.ok(d, `Preset '${pr.n}' references unknown part '${id}'`);
      if (!built.length) {
        built.push({ d, x: 0, y: d.h / 2, z: 0, par: -1, rel: '', th: 0, f: d.f || 0 });
        continue;
      }
      const a = built[pi];
      assert.ok(a, `Preset '${pr.n}' references invalid parent index ${pi}`);
      if (rel === 'u') built.push({ d, x: a.x, y: a.y + a.d.h / 2 + d.h / 2, z: a.z, par: pi, rel, f: d.f || 0 });
      else if (rel === 'd') built.push({ d, x: a.x, y: a.y - a.d.h / 2 - d.h / 2, z: a.z, par: pi, rel, f: d.f || 0 });
      else for (let k = 0; k < n; k++) {
        const th = th0 + k * 2 * Math.PI / n, ex = a.d.k === 'rd' ? .15 : a.d.r;
        if (d.k === 'sb' && d.n === 'r') {
          const y = a.y - a.d.h / 2 + d.h / 2;
          built.push({ d: DM.rd, x: a.x, y, z: a.z, par: pi, rel: 'r', f: 0 });
          built.push({ d, x: a.x + Math.cos(th) * (ex + .3 + d.r), y, z: a.z + Math.sin(th) * (ex + .3 + d.r), par: built.length - 1, rel: 'r', f: d.f || 0 });
        } else {
          built.push({ d, x: a.x + Math.cos(th) * (ex + d.r), y: a.y + dy, z: a.z + Math.sin(th) * (ex + d.r), par: pi, rel: 'r', f: d.f || 0 });
        }
      }
    }
    const minY = Math.min(...built.map((p) => p.y - p.d.h / 2));
    built.forEach((p) => { p.y -= minY; p.parRd = p.par >= 0 && built[p.par].d.k === 'rd'; });
    for (const p of built) {
      if (p.rel !== 'r' && !p.parRd) {
        assert.ok(Math.hypot(p.x, p.z) < 1e-6, `Preset '${pr.n}' core part '${p.d.id}' misaligned off centerline: (${p.x}, ${p.z})`);
      }
    }
    const res = st(built);
    assert.ok(res.F0 > 0, `Preset '${pr.n}' must have liftoff thrust`);
    assert.ok(res.twr >= 1.10, `Preset '${pr.n}' liftoff TWR too low: ${res.twr.toFixed(2)}`);
    assert.ok(res.dv >= 1800, `Preset '${pr.n}' Δv unexpectedly low: ${res.dv.toFixed(0)}`);
  }
});

test('plasma bow-shock heating shader, ablative heat shields, fuel crossfeed guard, and audio limiter are wired', () => {
  for (const sym of ['HEAT_VS', 'HEAT_FS', 'XHT_GEO', '#htb', '#htf', 'th.leadAblFrac', 'MLim', 'trimLoopBounds']) {
    assert.ok(html.includes(sym), `Missing expected heating/audio symbol: ${sym}`);
  }
  // Liquid booster phys() fix: integrated liquid boosters burn own tank and core engines do not drain upper stages across decouplers
  assert.ok(html.includes("if(sol||p.d.k==='sb')q=p.f>0?p:null"), 'Liquid side boosters (soyB/czB) must burn their own tank');
  assert.ok(html.includes('x.stg>p.stg'), 'Core liquid engines must respect stage decoupler boundaries');
  // Master limiter wraps both SFX and XBGM
  assert.ok(html.includes('cp.connect(MLim)') && html.includes('MB.connect(typeof MLim'), 'Both SFX compressor and XBGM bus must feed MLim');
});

test('performance optimization: pooled GPU Points particles, material cache, frustum culling, and zero CSS blur over WebGL', () => {
  assert.ok(!/\.g\{[^}]*backdrop-filter\s*:\s*blur/i.test(html), '.g panels must not apply expensive backdrop-filter blur over WebGL');
  assert.ok(!/\bXpx\b/.test(html), 'Legacy Sprite-per-particle Xpx array must be completely removed');
  for (const sym of ['XPT_A', 'XPT_N', 'XDB', 'DynamicDrawUsage', 'setDrawRange', 'XMC', 'perfInfo']) {
    assert.ok(html.includes(sym), `Missing expected performance symbol: ${sym}`);
  }
});

function loadNamedFromMain(names) {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes(`function ${names[0]}(`));
  assert.ok(mainScript, `Main script with ${names[0]} must exist`);
  const defs = names.map((name) => {
    const start = mainScript.indexOf(`function ${name}(`);
    assert.ok(start >= 0, `${name} must exist`);
    let depth = 0, end = -1;
    for (let i = mainScript.indexOf('{', start); i < mainScript.length; i++) {
      if (mainScript[i] === '{') depth++;
      else if (mainScript[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    return mainScript.slice(start, end);
  }).join('\n');
  return { defs, mainScript };
}

test('time warp allows up to 10x in atmosphere or while thrusting, and preserves up to 1e7x outside atmosphere when coasting', () => {
  const { defs } = loadNamedFromMain(['maxWarpIndex', 'isRocketThrusting', 'isSolidProp']);
  const ctx = {
    WARP: [1, 2, 5, 10, 50, 100, 1e3, 1e4, 1e5, 1e6, 1e7],
    exports: null,
  };
  vm.runInNewContext(`${defs}\nthis.exports = { maxWarpIndex, isRocketThrusting };`, ctx);
  const { maxWarpIndex, isRocketThrusting } = ctx.exports;

  assert.equal(maxWarpIndex({ inAtm: true, thrusting: false }), 3, 'Inside atmo caps at WARP[3] = 10x');
  assert.equal(ctx.WARP[3], 10);
  assert.equal(maxWarpIndex({ inAtm: false, thrusting: true }), 3, 'Thrusting in vacuum caps at WARP[3] = 10x');
  assert.equal(maxWarpIndex({ inAtm: true, thrusting: true }), 3, 'Inside atmo + thrusting caps at 10x');
  assert.equal(maxWarpIndex({ inAtm: false, thrusting: false }), 10, 'Vacuum coasting preserves full WARP[10] = 1e7x');

  assert.equal(isRocketThrusting({ dead: 0, F: 0, burn: 0, ig: 1, thr: 0, st: 0 }, [{ alive: 1, stg: 0, f: 500, d: { k: 'en', e: [1e5, 280, 320] } }]), false, 'Ignition at 0 throttle on liquid engine is not thrusting');
  assert.equal(isRocketThrusting({ dead: 0, F: 0, burn: 0, ig: 1, thr: 0.4, st: 0 }, []), true, 'Ignition with positive throttle counts as thrusting');
  assert.equal(isRocketThrusting({ dead: 0, F: 0, burn: 0, ig: 1, thr: 0, st: 0 }, [{ alive: 1, stg: 0, f: 500, d: { id: 'sb', k: 'sb', fuel: 'solid', e: [3e5, 200, 235] } }]), true, 'Ignition with active solid booster counts as thrusting even at 0 throttle');
  assert.equal(isRocketThrusting({ dead: 1, F: 1e5, burn: 1, ig: 1, thr: 1, st: 0 }, []), false, 'Dead vessel is never thrusting');
  assert.equal(isRocketThrusting({ dead: 0, F: 0, burn: 0, ig: 1, thr: 1, st: 0 }, [
    { alive: 1, stg: 0, f: 0, d: { k: 'tk', id: 'tM' } },
    { alive: 1, stg: 0, f: 0, d: { k: 'en', id: 'eD', e: [9e4, 280, 320] } },
  ]), false, 'Empty liquid stage with ignition left on must not block time warp');
  assert.equal(isRocketThrusting({ dead: 0, F: 0, burn: 0, ig: 1, thr: 0.5, st: 0 }, [
    { alive: 1, stg: 0, f: 500, d: { k: 'sb', id: 'liqSB', fuel: 'liquid', e: [3e5, 250, 290] } },
  ]), true, 'Fueled liquid side booster at positive throttle counts as thrusting');
  assert.ok(html.includes("if(!d||!d.persistent||d.gnd||!d.r||d.fair||d.type==='fairing-half'||!d.controllable)continue;if(d.b!==S.b)continue;"), 'Spent boosters/fairings and other-body debris must not lock high time warp');
  assert.ok(html.includes("附近有未着陆的受控飞行器（距离 < 50 km 或轨道低），最高支持 ×10"), 'Near-field warp cap must report accurate reason instead of blaming thrusting');
  assert.ok(html.includes('while(rem>1e-6&&n++<32){const h=Math.min(rem,1/60);phys(h);attitude(h,cb0);rem-=h}'), 'Physical warp substeps phys() + attitude() cleanly');
});

test('ignition button preserves current throttle instead of forcing 100%', () => {
  const igLine = html.match(/\$\('#ig'\)\.onclick=[^\n]+/);
  assert.ok(igLine, '#ig click handler must exist');
  assert.ok(!/S\.thr\s*=/.test(igLine[0]), '#ig click handler must never overwrite S.thr');
  assert.ok(igLine[0].includes('if(S.ig||FP.some') && igLine[0].includes('S.ig=1'), '#ig click handler toggles S.ig and can stop forced upper-stage engines');
  assert.ok(igLine[0].includes('第 '), 'ignition feedback must name the active stage');
  assert.ok(igLine[0].includes('上面级在分离后点火'), 'ignition feedback must explain that upper-stage engines ignite after separation');
});

test('rocketMotionDir clears hull bounds and switches cleanly between surface-relative and orbital frames', () => {
  const { defs } = loadNamedFromMain(['rocketMotionDir']);
  const snippet = `
    const PI = Math.PI;
    const cl = (x,a,b)=>Math.min(b,Math.max(a,x));
    const sub = (a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    const mul = (a,s)=>[a[0]*s,a[1]*s,a[2]*s];
    const len = a=>Math.hypot(a[0],a[1],a[2]);
    const _v0 = { x: 0, y: 1, z: 0, set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}, applyQuaternion(){return this;} };
    ${defs}
    this.exports = rocketMotionDir;
  `;
  const ctx = { Math, exports: null };
  vm.runInNewContext(snippet, ctx);
  const rocketMotionDir = ctx.exports;

  const bdAtm = { R: 6.371e5, rot: 86164, atm: [1.225, 8500, 1e5] };
  assert.equal(rocketMotionDir({ dead: 0, gnd: 1, r: [6.371e5, 0, 0], v: [0, 0, 50] }, bdAtm), null);
  assert.equal(rocketMotionDir({ dead: 1, gnd: 0, r: [6.5e5, 0, 0], v: [0, 0, 500] }, bdAtm), null);
  assert.equal(rocketMotionDir({ dead: 0, gnd: 0, r: [6.5e5, 0, 0], v: [0, 0.5, 0] }, { R: 6.371e5, rot: 0 }), null);

  const stOrb = { dead: 0, gnd: 0, r: [7e5, 0, 0], v: [0, 0, 2400], top: 18, bot: 12, rmax: 2.5, q: {} };
  const md = rocketMotionDir(stOrb, bdAtm);
  assert.ok(md && Math.abs(md.spd - 2400) < 1e-6);
  assert.ok(md.startDist > stOrb.rmax, 'Arrow start must clear rocket hull radius');
  assert.ok(md.tipDist > md.startDist);
  assert.ok(html.includes('ensureVelArr') && html.includes('运动方向') && html.includes("'运动箭头'"));
});

test('trajectory prediction skips grounded vessel, handles child SOI proximity, and preserves XTR/flTraj safeguards', () => {
  const predMatch = html.match(/function predict\(\)\{[\s\S]*?\n\}/);
  assert.ok(predMatch, 'predict() must exist');
  assert.ok(predMatch[0].includes('if(S.gnd||S.dead)return{P:[[]],E:[]}'), 'predict() must return empty trajectory when grounded or dead');
  assert.ok(predMatch[0].includes('b.ch&&b.ch.length') && predMatch[0].includes('b.R*1.002'), 'predict() must refine steps near child SOIs and place impact markers at R*1.002');
  assert.ok(html.includes('const _trR=[0,0,0];') && html.includes("si===0?'#4dd2ff':'#ffb84d'"), 'XTR uses zero-GC _trR buffer and distinct SOI phase colors');
  assert.ok(html.includes('z>1.5') && html.includes('so=Math.max(22,(S.top+S.bot)*1.35+S.rmax*2)'), 'flTraj clips near plane cleanly and starts outside rocket standoff radius');
});

test('resolveMusicTrack switches only on menu, takeoff and planet events', () => {
  const { defs } = loadNamedFromMain(['resolveMusicTrack']);
  const ctx = { exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = resolveMusicTrack;`, ctx);
  const resolve = ctx.exports;

  // No event: never rotate, even in atmosphere/reentry or after a long time.
  assert.equal(resolve({ mode: 'fl', current: 'm4', inAtm: true, cycle: 5 }), 'm4');
  assert.equal(resolve({ mode: 'fl', current: 'm1', inAtm: false, cycle: 9 }), 'm1');
  assert.equal(resolve({ mode: 'fl', reentry: true, current: 'm4', cycle: 0 }), 'm4');
  assert.equal(resolve({ mode: 'vab', current: 'm2', cycle: 2 }), 'm2');
  assert.equal(resolve({ mode: 'vab', cycle: 0 }), 'm2');

  // Main-menu changes pick from New World + Beethoven before Planets suite.
  assert.equal(resolve({ event: 'menu', current: 'm2', cycle: 0 }), 'm4');
  assert.equal(resolve({ event: 'menu', current: 'm1', cycle: 1 }), 'm4');
  // VAB and Takeoff always play New World 4th movement unless manually overridden.
  assert.equal(resolve({ event: 'vab', current: 'm2', cycle: 0 }), 'm4');
  assert.equal(resolve({ event: 'takeoff', current: 'm2', cycle: 1 }), 'm4');
  assert.equal(resolve({ event: 'takeoff', current: 'm1', cycle: 0 }), 'm4');
  // Entering a planet's vicinity prioritizes New World & Beethoven ahead of Planets suite.
  assert.equal(resolve({ event: 'planet', bodyIdx: 2, current: 'm4', cycle: 0 }), 'm3');
  assert.equal(resolve({ event: 'planet', bodyIdx: 2, current: 'm3', cycle: 0 }), 'm1');
  assert.equal(resolve({ event: 'planet', bodyIdx: 1, current: 'm3', cycle: 0 }), 'm1');
  assert.equal(resolve({ event: 'planet', bodyIdx: 2, current: 'm4', cycle: 1 }), 'm1');
  // Manual override always wins.
  assert.equal(resolve({ event: 'takeoff', manualMov: 'c4', current: 'm2', cycle: 1 }), 'c4');

  assert.ok(html.includes("XBGM.notify('takeoff',1)"), 'launch() must fire the takeoff music event');
  assert.ok(html.includes("if(ctx.hasIntro)evt='menu'") && html.includes("evt='planet';body=ctx.pvIdx"), 'Menu and planet-vicinity events must be detected');
  assert.ok(html.includes("prevFlightBody!==null&&ctx.bodyIdx!==prevFlightBody"), 'SOI changes must trigger a planet-vicinity switch');
  assert.ok(!html.includes('minHoldMs') && !html.includes('cycT'), 'The old timed rotation/hold logic must be gone');
  assert.ok(!html.includes("prevPVOn&&!pvOn"), 'Closing preview to the main menu must not fire a duplicate menu switch');
  assert.ok(html.includes("if(nm==='NotAllowedError'||nm==='AbortError')return;"), 'Transient play interruptions must not mark a track failed');
  assert.ok(html.includes('dCur.el.readyState>=2'), 'Music must only start once the deck has buffered data');
  assert.ok(html.includes('d.lv+=(tgt-d.lv)*(tgt===1?.32:.36)'), 'Track changes must use a short crossfade to avoid two decoders stuttering');
  assert.ok(html.includes("if((XSOFT&&!(window.XQU>=3))||(X_MOB&&!(window.XQU>=2)))return;"), 'Lens flare must be gated off on medium-quality mobile');
  assert.ok(html.includes('t.anisotropy=Math.min(X_MOB?((window.XQU||0)>=2?8:4):16'), 'Mobile procedural texture anisotropy must be capped (4 medium / 8 high)');

  for (const id of ['c2:', 'c3:', 'c4:', 'c5:', 'c6:', 'id="bgm"', 'id="vbgm"', 'nextTrack()']) {
    assert.ok(html.includes(id), `Expanded music system missing: ${id}`);
  }
});

test('flight music envelope: quiet launch, rises out of atmosphere, holds on landing, fades after touchdown', () => {
  const { defs } = loadNamedFromMain(['advanceMusicEnvelope']);
  const ctx = { exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = advanceMusicEnvelope;`, ctx);
  const step = ctx.exports;
  const cfg = { low: .4, quiet: .5, holdMs: 10000, fadeMs: 20000 };
  const st = { mode: 'launch', hold: 1, landedAt: 0, airborne: false, gain: .4, tau: 1.8 };
  const envCtx = (o) => Object.assign({ flight: true, gnd: false, alt: 0, hasAtm: true, atmTop: 70000 }, o);

  step(st, envCtx({ gnd: true, alt: 10 }), 0, cfg);
  assert.ok(Math.abs(st.gain - .4) < 1e-9, 'Music starts small on the launch pad');
  step(st, envCtx({ alt: 35000 }), 1000, cfg);
  assert.ok(st.gain > .5 && st.gain < .9, 'Music rises gradually while climbing out of the atmosphere');
  step(st, envCtx({ alt: 69000 }), 2000, cfg);
  assert.equal(st.mode, 'cruise');
  assert.equal(st.gain, 1, 'Leaving the atmosphere reaches full music volume');

  const cruiseGain = st.gain;
  step(st, envCtx({ alt: 20000 }), 3000, cfg);
  assert.equal(st.mode, 'cruise');
  assert.equal(st.gain, cruiseGain, 'Descent / landing approach must not change the music level');

  step(st, envCtx({ gnd: true, alt: 0 }), 4000, cfg);
  assert.equal(st.mode, 'landed');
  assert.equal(st.gain, 1, 'Touchdown holds the current volume');
  step(st, envCtx({ gnd: true, alt: 0 }), 9000, cfg);
  assert.equal(st.gain, 1, 'Volume stays unchanged while fully landed for a while');
  step(st, envCtx({ gnd: true, alt: 0 }), 18000, cfg);
  assert.ok(st.gain < 1 && st.gain > .5, 'Music slowly fades down after the landing hold expires');
  step(st, envCtx({ gnd: true, alt: 0 }), 40000, cfg);
  assert.ok(Math.abs(st.gain - .5) < 1e-9, 'Music settles at the quiet landed level');

  step(st, envCtx({ flight: false }), 50000, cfg);
  assert.equal(st.mode, 'idle');
  assert.equal(st.gain, 1);
  assert.ok(html.includes('advanceMusicEnvelope(bgmEnv,{flight:ctx.mode===\'fl\''), 'XBGM must drive the flight music envelope');
  assert.ok(html.includes('setTargetAtTime(master,AC.currentTime,bgmEnv.tau||2)'), 'Master gain must apply the envelope smoothly');
});

test('3D planetary occlusion XoccInit/Xocc hides objects behind foreground spheres without self-occluding', () => {
  const { defs } = loadNamedFromMain(['XoccInit', 'Xocc']);
  const snippet = `
    const BD = [
      { i: 0, R: 1000 },
      { i: 1, R: 100 },
      { i: 2, R: 40 },
    ];
    const lb = [], _occB = BD.map(() => [0, 0, 0, 0, 0, 0]);
    let CP = [0, 0, 500];
    const bp = (i) => i === 0 ? [0, 0, -2000] : i === 1 ? [500, 0, 0] : [0, 0, 0];
    ${defs}
    this.exports = { XoccInit, Xocc, bp };
  `;
  const ctx = { Math, exports: null };
  vm.runInNewContext(snippet, ctx);
  const { XoccInit, Xocc, bp } = ctx.exports;

  XoccInit(0, [0, 0, 500]);
  assert.equal(Xocc(bp(0), 0), true, 'Sun at z=-2000 behind Moon(R=40 at origin) from cam z=500 must be occluded');
  assert.equal(Xocc(bp(2), 2), false, 'Moon must not self-occlude when skipIdx === Moon.i');
  assert.equal(Xocc(bp(1), 1), false, 'Earth off to the side at x=500 must remain visible');
  assert.equal(Xocc([0, 0, 200], -1), false, 'Point in front of Moon (z=200 vs z=0) must remain visible');
});

test('landing freeze safeguards, dark-environment lighting, and upgraded VAB/pad trees are present', () => {
  for (const sym of [
    'ENV_SPACE', 'rimL', 'navBcn', 'FLS.forEach', 'hemF.position.set(up[0],up[1],up[2])',
    'SURF_RK_GEO', 'earthLandMask', 'mkCrown', 'Xchunk', 'Xtrees',
    "if(mode==='mp'||WIN)WINF=window_()", 'if(S.dead)return;',
  ]) {
    assert.ok(html.includes(sym), `Missing expected safeguard/lighting/scene symbol: ${sym}`);
  }
});

test('celestial bodies all revolve via Keplerian bp()/rel()/rv() and include expanded moons, dwarf planets, and Halley comet', () => {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('const BD=['));
  assert.ok(mainScript, 'Main script must define BD');
  const start = mainScript.indexOf('const X=(n,p,Rk');
  const end = mainScript.indexOf('function soi(', start);
  assert.ok(start >= 0 && end > start);

  const snippet = `
    const PI = Math.PI;
    const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
    const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const len=a=>Math.hypot(a[0],a[1],a[2]);
    ${mainScript.slice(start, end)}
    this.exports = { BD, solveKep, rel, rv, bp, sub, dot, cr, len };
  `;
  const ctx = { Math, exports: null };
  vm.runInNewContext(snippet, ctx);
  const { BD, solveKep, rel, rv, bp, sub, dot, cr, len } = ctx.exports;

  assert.ok(BD.length >= 32, `Expected >= 32 celestial bodies, got ${BD.length}`);
  const expectedNames = ['太阳', '地球', '月球', '火星', '火卫一', '火卫二', '土卫二', '土卫五', '土卫八', '天卫一', '天卫三', '天卫四', '海卫一', '冥卫一', '智神星', '健神星', '鸟神星', '阋神星', '哈雷彗星'];
  for (const name of expectedNames) {
    assert.ok(BD.some((b) => b.n === name), `BD missing celestial body: ${name}`);
  }

  // Verify Halley high eccentricity and retrograde inclination
  const halley = BD.find((b) => b.n === '哈雷彗星');
  assert.ok(halley && halley.ecc > 0.95 && halley.inc > 2.5, 'Halley must use authentic high-eccentricity retrograde Keplerian orbit');

  // Verify Kepler solver residual near 0 even for e = 0.96714
  for (const M of [-2.9, -0.5, 0.05, 1.4, 3.0]) {
    const E = solveKep(M, halley.ecc);
    const Mnorm = (((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
    const Mchk = Mnorm > Math.PI ? Mnorm - 2 * Math.PI : Mnorm;
    assert.ok(Math.abs(E - halley.ecc * Math.sin(E) - Mchk) < 1e-11, `solveKep residual too high for M=${M}`);
  }

  // Verify every non-Sun body obeys true 3D Keplerian mechanics (Vis-Viva, angular momentum, radial bounds, SOI >= 3.5*R)
  for (const b of BD) {
    if (b.p < 0) continue;
    const q = BD[b.p];
    const e = b.ecc || 0;
    assert.ok(b.w > 0, `${b.n} must have positive mean motion w`);
    assert.ok(b.soi >= b.R * 3.5, `${b.n} SOI (${b.soi}) must be >= 3.5*R (${b.R * 3.5})`);
    const p0 = bp(b.i, 0);
    const p1 = bp(b.i, 10000);
    assert.ok(len(sub(p1, p0)) > 1000, `${b.n} position must evolve smoothly with time`);

    for (const t of [0, 5000, 1.2e7]) {
      const r = rel(b.i, t);
      const v = rv(b.i, t);
      const rLen = len(r);
      const v2 = dot(v, v);
      assert.ok(rLen >= b.a * (1 - e) * (1 - 1e-6) && rLen <= b.a * (1 + e) * (1 + 1e-6),
        `${b.n} radius ${rLen} out of Keplerian bounds [${b.a * (1 - e)}, ${b.a * (1 + e)}]`);
      const visVivaDiff = Math.abs(v2 - q.mu * (2 / rLen - 1 / b.a)) / (q.mu / b.a);
      assert.ok(visVivaDiff < 1e-8, `${b.n} violates Vis-Viva equation at t=${t}: relErr=${visVivaDiff}`);
      const hExpect = Math.sqrt(q.mu * b.a * (1 - e * e));
      const hDiff = Math.abs(len(cr(r, v)) - hExpect) / hExpect;
      assert.ok(hDiff < 1e-8, `${b.n} violates angular momentum conservation at t=${t}: relErr=${hDiff}`);
    }

    if ((b.inc || 0) > 0.05) {
      const maxY = Math.max(Math.abs(rel(b.i, 0)[1]), Math.abs(rel(b.i, 0.25 * (2 * Math.PI / b.w))[1]));
      assert.ok(maxY > b.a * 0.01, `${b.n} inclined orbit (inc=${b.inc}) must produce 3D out-of-plane motion`);
    }
  }
});

test('zero-GC rkStep matches rk numerically and computePlanetScreenRect culls offscreen spheres cleanly', () => {
  const { defs } = loadNamedFromMain(['rk', 'rkStep', 'computePlanetScreenRect']);
  const snippet = `
    const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
    const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    ${defs}
    this.exports = { rk, rkStep, computePlanetScreenRect };
  `;
  const ctx = { Math, exports: null };
  vm.runInNewContext(snippet, ctx);
  const { rk, rkStep, computePlanetScreenRect } = ctx.exports;

  let rRef = [7e5, 1.2e4, -3e4], vRef = [0, 320, 2380];
  const rMut = rRef.slice(), vMut = vRef.slice();
  const mu = 3.986e12;
  for (let i = 0; i < 40; i++) {
    [rRef, vRef] = rk(rRef, vRef, mu, 12.5);
    rkStep(rMut, vMut, mu, 12.5);
  }
  for (let k = 0; k < 3; k++) {
    assert.ok(Math.abs(rRef[k] - rMut[k]) < 1e-9, `rkStep r[${k}] must match rk`);
    assert.ok(Math.abs(vRef[k] - vMut[k]) < 1e-9, `rkStep v[${k}] must match rk`);
  }

  const Fw = [0, 0, -1], Rt = [1, 0, 0], Up = [0, 1, 0], asp = 16 / 9, th = Math.tan(25 * Math.PI / 180);
  // Centered sphere in front of camera shrinks quad below fullscreen
  const rcCenter = computePlanetScreenRect([0, 0, -1000], 50, Fw, Rt, Up, asp, th);
  assert.ok(rcCenter && rcCenter[2] < 0.2 && rcCenter[3] < 0.25, 'Distant centered sphere shrinks quad rect');
  // Camera inside sphere radius falls back to fullscreen quad
  assert.deepEqual(Array.from(computePlanetScreenRect([0, 0, -40], 50, Fw, Rt, Up, asp, th)), [0, 0, 1, 1]);
  // Far off-screen sphere is culled to null
  assert.equal(computePlanetScreenRect([5000, 0, -500], 50, Fw, Rt, Up, asp, th), null);

  for (const sym of ['rkStep(', 'uRect', 'mkBatch(', 'mergeGeoList(', 'XG(', 'function clamps(', 'Xtrees(alt)']) {
    assert.ok(html.includes(sym), `Missing expected perf symbol: ${sym}`);
  }
});

test('classical music suite keeps From the New World primary and bundles real PD classical recordings', () => {
  const { defs } = loadNamedFromMain(['resolveMusicTrack']);
  const ctx = { exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = resolveMusicTrack;`, ctx);
  const resolveMusicTrack = ctx.exports;

  // From the New World remains the primary suite for the event-driven cues.
  assert.equal(resolveMusicTrack({ event: 'takeoff', current: 'm2', cycle: 0 }), 'm4');
  assert.equal(resolveMusicTrack({ event: 'planet', bodyIdx: 2, current: 'm4', cycle: 0 }), 'm3');
  assert.equal(resolveMusicTrack({ event: 'planet', bodyIdx: 1, current: 'm3', cycle: 0 }), 'm1');

  const clFiles = ['cl_mars.mp3', 'cl_venus.mp3', 'cl_jupiter.mp3', 'cl_ode.mp3', 'cl_egmont.mp3'];
  for (const f of ['cl_air.mp3', 'cl_clair.mp3', 'cl_danube.mp3', 'cl_morning.mp3', 'cl_swan.mp3']) {
    assert.ok(!html.includes(`./assets/audio/${f}`), `Removed track still referenced: ${f}`);
    assert.ok(!fs.existsSync(new URL(`../assets/audio/${f}`, import.meta.url)), `Removed audio file still exists: ${f}`);
  }
  for (const f of clFiles) {
    assert.ok(html.includes(`./assets/audio/${f}`), `MOVS missing classical track ./assets/audio/${f}`);
    const abs = new URL(`../assets/audio/${f}`, import.meta.url);
    assert.ok(fs.existsSync(abs), `Missing classical audio file: assets/audio/${f}`);
    const buf = fs.readFileSync(abs);
    assert.ok(buf.length > 500000, `Classical MP3 unexpectedly small: ${f}`);
    const isId3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
    const isSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
    assert.ok(isId3 || isSync, `Invalid MP3 header for ${f}`);
  }
  assert.ok(html.includes("TRACKS=['m2','m4','m1','m3','c2','c3','c4','c5','c6']"), 'Playlist orders all 4 From the New World movements first');
});

test('sun lighting & corona shader eliminates square clipping, flat map dot, and wide glare washout, and weather system is completely removed', () => {
  // Weather system must be completely absent
  for (const sym of ['id="wx"', 'function Xwx(', 'function XwxRoll(', 'XCL', 'WXN', 'XWM', 'XWf']) {
    assert.ok(!html.includes(sym), `Weather symbol '${sym}' should have been removed from index.html`);
  }
  assert.ok(!/\bXR\b/.test(html), 'Rain particle buffer XR should have been removed');

  // Sun shader + bounding rect fixes
  assert.ok(!html.includes('.42*exp(-rho*.07)'), 'Legacy slow-decay corona formula must be replaced');
  assert.ok(!html.includes('step(0.,tc)'), 'Hard step(0.,tc) cutoff must be replaced with smoothstep');
  assert.ok(html.includes('if(sun>.5&&rho>=12.6)discard;'), 'Sun corona fragment discard must lie outside smooth corona fadeout');
  assert.ok(html.includes('effR*(isSun?14:'), 'Sun bounding sphere radius must cover full 14*effR corona to prevent rectangular box clipping');
  assert.ok(html.includes('pow(mu,.52)'), 'Solar photosphere must apply limb darkening');
  assert.ok(html.includes('1.-smoothstep(7.5,11.5,dr)'), 'Solar corona must fade smoothly to zero strictly inside quad bounds');
  assert.ok(html.includes('if(pr<5&&b.p>=0)'), 'Map view must not stamp a flat 2D dot over the Sun');
  assert.ok(html.includes('smoothstep(.99982,.99996,sg)*3.6'), 'Atmospheric sky dome must render a crisp solar disc rather than a huge blurry washout');
});

test('Xhf generates distinct cratered/mesa/ice-ridge terrain profiles without NaN', () => {
  const { defs } = loadNamedFromMain(['Xh', 'Xn', 'Xhf']);
  const snippet = `
    const cl = (x,a,b)=>Math.min(b,Math.max(a,x));
    const Xeh = (x,z) => Math.sin(x*0.01) * 5;
    ${defs}
    this.exports = Xhf;
  `;
  const ctx = { Math, exports: null };
  vm.runInNewContext(snippet, ctx);
  const Xhf = ctx.exports;

  for (const ty of ['moon', 'rock', 'mars', 'ice', 'venus', 'titan']) {
    const hf = Xhf(ty, 17);
    const samples = [];
    for (let x = -800; x <= 800; x += 200) {
      for (let z = -800; z <= 800; z += 200) {
        const h = hf.h(x, z);
        const c = hf.c(x, z);
        assert.ok(Number.isFinite(h), `${ty} height at (${x},${z}) must be finite`);
        assert.ok(Number.isFinite(c) && c > 0.4 && c < 1.6, `${ty} color tint at (${x},${z}) must stay bounded`);
        samples.push(h);
      }
    }
    const min = Math.min(...samples), max = Math.max(...samples);
    assert.ok(max - min > 3, `${ty} terrain should produce noticeable relief (range=${(max - min).toFixed(2)})`);
  }
});

test('high-craft planet shader, atmospheric clouds, terrain micro-detail, VAB, and Launch Pad details are wired', () => {
  for (const sym of [
    'pTy', 'airglow', 'cldLit', 'twTerm', 'uCloudSteps',
    'attachTerrainDetailMat', 'tdCliff', 'vTdTX', 'vTdTZ',
    'meadowC', 'tdMacroFade',
    'SURF_OUTCROP_GEO', 'SF.rk2=rk2', 'if(SF.rk2)SF.rk2.visible=!sea',
    'cldDens', 'hgPhase', 'uVolSteps', 'deepC', 'shalC',
    'wallTx', 'v_stripe', 'v_cwin', 'v_bcn', 'p_elvc', 'p_fire', 'p_crane',
  ]) {
    assert.ok(html.includes(sym), `Missing upgraded visual/scene symbol: ${sym}`);
  }
  assert.ok(html.includes("['黄昏',17.75]"), 'Dusk preset must sit at golden sunset hour');
});

test('computeEclipseOccluders detects solar and lunar eclipse geometries accurately', () => {
  const { defs } = loadNamedFromMain(['computeEclipseOccluders']);
  const ctx = { Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = computeEclipseOccluders;`, ctx);
  const computeEclipseOccluders = ctx.exports;

  const sun = { i: 0, p: -1, R: 6.96e7, a: 0, ph: 0, w: 0, ch: [] };
  const earth = { i: 1, p: 0, R: 6.37e5, a: 1.5e9, ph: 0, w: 0, ch: [] };
  const moon = { i: 2, p: 1, R: 1.74e5, a: 3.84e6, ph: 0, w: 0, ch: [] };
  earth.ch = [moon];
  const bodies = [sun, earth, moon];

  // Moon at ph=0 -> Moon is radially outward from Earth (+X); Sun is toward -X.
  // So Moon sees Earth between itself and Sun (lunar eclipse geometry, occluder r > 1.1)
  const occMoon = computeEclipseOccluders(moon, bodies, 0);
  assert.equal(occMoon.length, 1);
  assert.ok(occMoon[0].x < -10, 'Earth should sit toward Sun (-X) from Moon');
  assert.ok(occMoon[0].r > 3.0, 'Earth occluder radius in Moon radii must exceed 1.1 for lunar eclipse tint');

  // Earth has child Moon in +X direction
  const occEarth = computeEclipseOccluders(earth, bodies, 0);
  assert.equal(occEarth.length, 1);
  assert.ok(occEarth[0].x > 5 && occEarth[0].r < 0.3, 'Moon occluder relative to Earth in Earth radii');
  assert.equal(computeEclipseOccluders(sun, bodies, 0).length, 0, 'Sun itself has no eclipse occluders');
});

test('computeRcsJetDir computes cold-gas exhaust opposite commanded torque', () => {
  const { defs } = loadNamedFromMain(['computeRcsJetDir']);
  const ctx = { Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = computeRcsJetDir;`, ctx);
  const computeRcsJetDir = ctx.exports;

  // Nozzle at nose (+Y), pitch right around -Z => force +X => exhaust jet -X
  const jet = computeRcsJetDir([0, 0, -1], [0, 3, 0]);
  assert.ok(jet && Math.abs(jet[0] + 1) < 1e-6 && Math.abs(jet[1]) < 1e-6 && Math.abs(jet[2]) < 1e-6);

  // Coincident torque axis and relPos produces null instead of NaN
  assert.equal(computeRcsJetDir([0, 1, 0], [0, 2, 0]), null);
});

test('5-pillar visual & simulation enhancements are wired across shaders, VAB, pad, ocean, and flight FX', () => {
  for (const sym of [
    'padArms', 'padCrew', 'armSwing', 'lampCones', 'padG.userData.sea',
    'v_grs', 'window.X_VDUST',
    'S._rcsCmd', 'dmPulse', 'computeRcsJetDir(', 'Xsplash(', 'isEarthOceanAt(',
    'uSplash', 'gWave(vec2 p', 'S._inWater',
    'uEcl[4]', 'uSunA', 'bloodG', 'hiCld', 'flareRing', 'fillEclipseUniforms(',
  ]) {
    assert.ok(html.includes(sym), `Missing 5-pillar symbol: ${sym}`);
  }
});

test('computeMachInfo models transonic vapor cone peak, dynamic pressure qPa, and vacuum falloff', () => {
  const { defs } = loadNamedFromMain(['computeMachInfo']);
  const snippet = `
    const cl = (x,a,b)=>Math.min(b,Math.max(a,x));
    ${defs}
    this.exports = computeMachInfo;
  `;
  const ctx = { Math, exports: null };
  vm.runInNewContext(snippet, ctx);
  const computeMachInfo = ctx.exports;

  // Vacuum produces zero aerodynamic/vapor effects
  const vac = computeMachInfo(2500, 0, 300);
  assert.equal(vac.sl, 0);
  assert.equal(vac.cone, 0);
  assert.equal(vac.wisp, 0);
  assert.equal(vac.qPa, 0);

  // Sea-level static produces Mach 0 and zero cone
  const stat = computeMachInfo(0, 1.225, 300);
  assert.equal(stat.mach, 0);
  assert.ok(stat.cone < 1e-12);
  assert.equal(stat.qPa, 0);

  // Transonic peak at Mach 1.0 in sea-level air
  const trans = computeMachInfo(300, 1.225, 300);
  assert.ok(Math.abs(trans.mach - 1.0) < 1e-9);
  assert.ok(trans.cone > 0.99, `Expected peak vapor cone near 1.0, got ${trans.cone}`);
  assert.ok(Math.abs(trans.qPa - 55125) < 1e-6);
  assert.ok(trans.wisp > 0.9);

  // Deep hypersonic Mach 6 has vanished vapor cone
  const hyper = computeMachInfo(1800, 1.225, 300);
  assert.ok(Math.abs(hyper.mach - 6.0) < 1e-9);
  assert.ok(hyper.cone < 0.01, `Hypersonic vapor cone should vanish (got ${hyper.cone})`);
});

test('shader & simulation upgrades (Saturn ring shadows, Halley dual tail, GRS, hexagon, gimbal, vapor cone, pad/VAB life, Keplerian & epic parts) are wired', () => {
  for (const sym of [
    'pSub', 'rN', 'gimbals', 'igWave', 'XVC', 'VCONE_FS',
    'computeMachInfo(', 'grsD', 'hexB', 'ionT', 'dustT',
    'solveKep', 'telM', 'asds', 'p_crw', 'radar', 'v_hstg', 'sV.userData.crane',
    'crewDrag', 'habRing', 'eVasimr', 'eRaptor', 'sbFive', 'SLS 阿尔忒弥斯重型运载',
  ]) {
    assert.ok(html.includes(sym), `Missing upgraded shader/simulation symbol: ${sym}`);
  }
});

test('stepRover drives, steers, aligns pitch/roll to slopes, and handles low-g airtime & handbrake', () => {
  const { defs } = loadNamedFromMain(['surfaceFluidAt', 'stepRover']);
  const ctx = {
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Math, Number, exports: null
  };
  vm.runInNewContext(`${defs}\nthis.exports = stepRover;`, ctx);
  const stepRover = ctx.exports;

  const mkRv = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, spd: 0, steer: 0, wheelRot: 0, gnd: 1, bat: 100, dist: 0, pitch: 0, roll: 0, lights: 1 });
  const earth = { g: 9.81 }, moon = { g: 1.62 };

  // Flat forward acceleration + right turn on Earth
  const r1 = mkRv();
  for (let i = 0; i < 40; i++) stepRover(r1, { fwd: 1, turn: 0.6, brake: false, boost: false }, earth, 0.05, () => 0);
  assert.ok(r1.spd > 5 && r1.spd <= 16.05, `Expected brisk Earth rover speed, got ${r1.spd}`);
  assert.ok(r1.dist > 5, `Expected traveled distance > 5 m, got ${r1.dist}`);
  assert.ok(r1.wheelRot > 5, 'Wheels must spin with travel');
  assert.ok(Math.abs(r1.yaw) > 0.1, 'Steering input must rotate rover yaw');

  // Slope pitch/roll alignment on a tilted plane y = 0.25*z + 0.1*x
  const r2 = mkRv();
  const hTilt = (x, z) => 0.25 * z + 0.1 * x;
  r2.y = hTilt(0, 0);
  for (let i = 0; i < 20; i++) stepRover(r2, { fwd: 0, turn: 0, brake: true }, earth, 0.05, hTilt);
  assert.ok(Math.abs(r2.pitch - Math.atan(0.25)) < 0.05, `Pitch should align with forward slope (~0.245), got ${r2.pitch}`);
  assert.ok(Math.abs(r2.roll - Math.atan(0.1)) < 0.05, `Roll should align with side slope (~0.099), got ${r2.roll}`);

  // Handbrake brings rover to rest cleanly
  const r3 = mkRv(); r3.spd = 12;
  for (let i = 0; i < 30; i++) stepRover(r3, { fwd: 0, turn: 0, brake: true }, earth, 0.05, () => 0);
  assert.ok(Math.abs(r3.spd) < 0.2, `Expected handbrake stop, got spd=${r3.spd}`);

  // Crest jump on low-gravity Moon triggers airborne drop then settles cleanly
  const r4 = mkRv(); r4.spd = 14; r4.yaw = 0;
  const hCliff = (x, z) => (z > 0.3 ? -3.0 : 0);
  stepRover(r4, { fwd: 1, turn: 0, brake: false }, moon, 0.04, hCliff);
  assert.equal(r4.gnd, 0, 'Crossing sharp downward drop should launch rover airborne');
  for (let i = 0; i < 80; i++) stepRover(r4, { fwd: 0, turn: 0, brake: false }, moon, 0.05, hCliff);
  assert.equal(r4.gnd, 1, 'Rover should land back onto terrain under lunar gravity');
  assert.ok(Number.isFinite(r4.x) && Number.isFinite(r4.y) && Number.isFinite(r4.z));
});

test('terrainLocalY, clampFlPan, and stepMapFreeCam behave accurately and stay finite', () => {
  const { defs } = loadNamedFromMain(['terrainLocalY', 'clampFlPan', 'stepMapFreeCam']);
  const ctx = {
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Math, exports: null
  };
  vm.runInNewContext(`${defs}\nthis.exports = { terrainLocalY, clampFlPan, stepMapFreeCam };`, ctx);
  const { terrainLocalY, clampFlPan, stepMapFreeCam } = ctx.exports;

  // Flat pad zone within 60m blends smoothly into procedural relief beyond 60m
  const h0 = terrainLocalY(0, 0, { R: 6.371e5 }, () => 50, true);
  assert.ok(Math.abs(h0 - (-0.3)) < 1e-6);
  const hFar = terrainLocalY(500, 0, { R: 3.39e5 }, () => 25, false);
  assert.ok(Math.abs(hFar - (25 - 250000 / (2 * 3.39e5))) < 1e-5);

  // Flight inspection pan clamps excess offset and tapers gently when zoomed very far out
  const pClamped = clampFlPan([500, 0, 0], 20, 1.0);
  assert.ok(Math.abs(Math.hypot(...pClamped) - Math.max(16, 20 * 1.15)) < 1e-6);
  const pNull = clampFlPan(null, 20, 1);
  assert.deepEqual([...pNull], [0, 0, 0]);

  // Map free cam moves proportional to zoom distance along camera Right/Up axes
  const np = stepMapFreeCam([1000, 2000, 3000], 100, -50, [0, 0, -1], [1, 0, 0], [0, 1, 0], 1e5);
  assert.ok(np[0] < 1000 && np[1] < 2000 && Math.abs(np[2] - 3000) < 1e-6);
});

test('collision samples the displayed terrain grid and compensates spherical curvature', () => {
  const { defs } = loadNamedFromMain(['terrainGridY', 'surfaceContactRadius']);
  const ctx = { Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = { terrainGridY, surfaceContactRadius };`, ctx);
  const { terrainGridY, surfaceContactRadius } = ctx.exports;
  const na = 4, radii = [0, 1, 2], heights = new Float32Array(radii.length * na);
  for (let i = 0; i < radii.length; i++) for (let j = 0; j < na; j++) heights[i * na + j] = i * 10;
  const grid = { nr: 2, na, r: Float32Array.from(radii), y: heights };
  assert.ok(Math.abs(terrainGridY(0, 0, grid)) < 1e-6, 'Center vertex must sample at zero');
  assert.ok(Math.abs(terrainGridY(0.5, 0, grid) - 5) < 1e-4 && Math.abs(terrainGridY(0, 0.5, grid) - 5) < 1e-4, 'Polar interpolation must follow the rendered triangle split');
  assert.ok(Math.abs(terrainGridY(1, 0, grid) - 10) < 1e-5, 'Grid vertices must return their exact displayed height');
  assert.equal(terrainGridY(3, 0, grid), null, 'Outside the rendered mesh the sampler must fall back to analytic heights');
  assert.equal(surfaceContactRadius({ R: 100 }, 2, 1, 0, 0), 103);
  assert.ok(Math.abs(surfaceContactRadius({ R: 100 }, 2, 1, 3, 4) - Math.hypot(103, 3, 4)) < 1e-9);
  assert.ok(html.includes('SF.gGrid={nr:NR,na:NA,r:gridR,y:gridY}'), 'Terrain builder must expose its exact grid');
  assert.ok(html.includes('terrainDisplayY(lx,lz,b,SF.hf.h,false)') && html.includes('surfaceContactRadius(b,S.bot,surfOff,lx,lz)'), 'Rocket contact must use the displayed mesh height and curvature-corrected radius');
  assert.ok(html.includes('window.PAD_GGRID={nr:NR,na:NA,r:gridR,y:gridY}'), 'Launch-pad mesh must expose its grid for pad collision/camera sampling');
  assert.ok(html.includes('padDisplayY(x,z,bd,Xeh)') && html.includes('padDisplayY(px,pz,bd,Xeh)'), 'Pad rover contact and camera clamp must sample the displayed pad terrain');
  assert.ok(html.includes('pa.setY(i,terrainDisplayY(px,pz,b,hf?hf.h:null,false)+.05)'), 'Ground decals must hug the displayed terrain grid');
  assert.ok(html.includes('const hAt=(x,z)=>terrainDisplayY(x,z,b,SF.hf?SF.hf.h:()=>0,false)'), 'Preview surface scan must sample the displayed terrain');
});

test('Kimi graphics patch wires mipmaps, crater textures, lens flare and atmospheric exposure', () => {
  assert.ok(html.includes('t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=Math.min(X_MOB?((window.XQU||0)>=2?8:4):16,RD.capabilities.getMaxAnisotropy()||1);'), 'Procedural planet textures must enable mipmaps and anisotropic filtering (16 desktop, 4/8 mobile)');
  assert.ok(html.includes('hiG=(!X_MOB&&!XSOFT)?2048:512'), 'Desktop procedural texture resolution must be raised to 2048');
  assert.ok(html.includes('aniso=Math.min(GFX_CFG.aniso||16,RD.capabilities.getMaxAnisotropy()||1)'), 'NASA texture anisotropy must honor GFX_CFG.aniso capped by GPU max anisotropy');
  assert.ok(html.includes('const mic=F3(px*24+sd_,sn*24,pz*24-sd_,2)') && html.includes('crk-='), 'Rock-type planets must use analytic impact craters plus micro mottling');
  assert.ok(html.includes('function drawFlare()') && html.includes('flTraj();drawFlare();'), 'Flight render pass must draw the sun lens flare overlay');
  assert.ok(html.includes('window.__expMul||1') && html.includes('expAdapt(dt);updatePartLod();render()'), 'Atmospheric exposure adaptation must feed the post-process exposure uniform');
  assert.ok(html.includes('if((XSOFT&&!(window.XQU>=3))||(X_MOB&&!(window.XQU>=2)))return;'), 'Lens flare must stay disabled for low-quality software/mobile rendering');
  assert.ok(html.includes('air=!bd.atm,r1=air?10+16*I:18+34*I'), 'Sun glare must be a small physical corona, not a 140 px golden wash');
  assert.ok(!html.includes('const gh=[[.42,16'), 'Camera lens ghost sprites must be removed');
  assert.ok(html.includes("if(!S.gnd&&FP.some(Xfair)&&len(S.r)-_sbd.R>_fAlt)"), 'Fairing jettison must wait for realistic altitude');
});

test('rover, free cameras, terrain spires, and main-menu preview UI symbols are wired', () => {
  for (const sym of [
    'buildRoverMesh', 'roverFrame', 'roverSyncMesh', 'toggleRover', 'RVST', 'roverPod',
    '月火巡视登陆车（载车）', '#rvh', '#rvb', '#camrst', '#mpf', '#ipv', '#pv', '#pvBar',
    'openPreview', 'closePreview', 'pvUpdate', 'pvRender',
    'SURF_SPIRE_GEO', 'SF.spires', 'tdCliff', 'flPan', 'mpFree', 'mpPos',
  ]) {
    assert.ok(html.includes(sym), `Missing feature symbol in index.html: ${sym}`);
  }
});

test('real-world planetary sites, NASA DEM sampling, regional Xhf relief & RGB palettes, and liquid/lava shader modes are valid', () => {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('const REAL_SITES='));
  assert.ok(mainScript, 'Main script must define REAL_SITES');
  const rsStart = mainScript.indexOf('function latLonFromDir(');
  const rsEnd = mainScript.indexOf('const vpan=', rsStart);
  assert.ok(rsStart >= 0 && rsEnd > rsStart);

  const snippet = `
    const cl = (x,a,b)=>Math.min(b,Math.max(a,x));
    const Xeh = (x,z) => Math.sin(x*0.005)*8;
    ${loadNamedFromMain(['Xh', 'Xn']).defs}
    ${mainScript.slice(rsStart, rsEnd)}
    this.exports = { latLonFromDir, samplePlanetDEM, REAL_SITES, pickSurfaceSite, Xhf };
  `;
  const ctx = { Math, exports: null };
  vm.runInNewContext(snippet, ctx);
  const { latLonFromDir, samplePlanetDEM, REAL_SITES, pickSurfaceSite, Xhf } = ctx.exports;

  // Lat/lon mapping
  const [laN, lo0] = latLonFromDir([0, 1, 0]);
  assert.ok(Math.abs(laN - 90) < 1e-4);
  const [laEq, loEast] = latLonFromDir([0, 0, -1]);
  assert.ok(Math.abs(laEq) < 1e-4 && Math.abs(loEast - 90) < 1e-4);

  // DEM bilinear sampling with synthetic 4x2 map
  const demBody = {
    n: '火星',
    _dem: {
      w: 4, h: 2,
      data: new Uint8Array([
        200, 100, 60, 255,  220, 120, 80, 255,  180, 90, 50, 255,  160, 80, 40, 255,
        80, 40, 20, 255,    100, 50, 30, 255,   90, 45, 25, 255,   70, 35, 15, 255,
      ]),
    },
  };
  const demS = samplePlanetDEM(demBody, 18.4, 77.5);
  assert.ok(demS && demS.lum > 0.1 && demS.rgb.every(Number.isFinite));

  // All major celestial worlds have valid REAL_SITES
  for (const name of ['地球', '月球', '火星', '木卫一', '木卫二', '土卫二', '土卫六', '冥王星', '火卫一', '海卫一', '谷神星', '灶神星']) {
    assert.ok(Array.isArray(REAL_SITES[name]) && REAL_SITES[name].length >= 1, `Missing REAL_SITES for ${name}`);
    for (const site of REAL_SITES[name]) {
      assert.ok(site.id && site.name && site.desc && Array.isArray(site.pal) && site.pal.length === 3);
      assert.ok(site.lat >= -90 && site.lat <= 90 && site.lon >= -180 && site.lon <= 180);
    }
  }

  // Named anchors win near their real coordinates; far-away landings auto-generate from the real map/DEM
  const picked = pickSurfaceSite({ n: '火星', ty: 'mars', R: 3390 }, [0.496, -0.24, 0.834]); // Valles Marineris anchor
  assert.ok(picked && REAL_SITES['火星'].includes(picked) && picked.id === 'valles_canyon');
  const autoFar = pickSurfaceSite({ n: '火星', ty: 'mars', R: 3390 }, [0, -0.24, 0.85]);
  assert.equal(autoFar.auto, true, 'Mars landings far from named anchors should auto-generate');

  // Verify diverse geological regimes produce rich finite relief and finite RGB colors
  for (const [bName, ty, siteId] of [
    ['火星', 'mars', 'valles_canyon'],
    ['火星', 'mars', 'olympus_shield'],
    ['火星', 'mars', 'jezero_delta'],
    ['地球', 'earth', 'himalayas'],
    ['地球', 'earth', 'grand_canyon'],
    ['地球', 'earth', 'sahara_erg'],
    ['月球', 'moon', 'tycho_crater'],
    ['月球', 'moon', 'mare_tranq'],
    ['冥王星', 'ice', 'sputnik_nitrogen'],
    ['土卫六', 'titan', 'kraken_shore'],
    ['木卫一', 'rock', 'loki_caldera'],
    ['土卫二', 'ice', 'tiger_stripes'],
    ['谷神星', 'rock', 'occator_faculae'],
  ]) {
    const site = REAL_SITES[bName].find((s) => s.id === siteId);
    const hf = Xhf(ty, 19, bName, { site, dem: demS });
    const hs = [];
    for (let x = -1200; x <= 1200; x += 300) {
      for (let z = -1200; z <= 1200; z += 300) {
        const h = hf.h(x, z);
        const rgb = hf.rgb(x, z, h);
        assert.ok(Number.isFinite(h), `${siteId} h finite`);
        assert.ok(rgb.every((v) => Number.isFinite(v) && v >= 0.05 && v <= 2.0), `${siteId} rgb bounded`);
        hs.push(h);
      }
    }
    const span = Math.max(...hs) - Math.min(...hs);
    assert.ok(span > 10, `${siteId} must have distinct relief (span=${span.toFixed(1)})`);
  }

  // Verify wired makemake key & new UI/shader features are present
  assert.ok(html.includes("key:'makemake'"), 'makemake texture key should be wired on Makemake');
  assert.ok(html.includes('./assets/tex/makemake.jpg'), 'SRC should reference ./assets/tex/makemake.jpg');
  for (const sym of ['#pvSites', '#pvSiteMeta', 'selectPvSite', 'uWMode', 'uMars', 'titanSea', 'cratAO', 'grabDem', '_dem', 'finalizeCanvasTex', 'SURF_SKY']) {
    assert.ok(html.includes(sym), `Missing real-terrain/quality symbol: ${sym}`);
  }
});

test('all 30 textures in assets/tex are wired in SRC and all 28 solid bodies have REAL_SITES with .sci and valid Xhf biomes', () => {
  const texDir = new URL('../assets/tex', import.meta.url);
  const texFiles = fs.readdirSync(texDir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
  assert.equal(texFiles.length, 36, 'Expected 36 texture files in assets/tex');
  for (const f of texFiles) {
    assert.ok(html.includes(`assets/tex/${f}`), `Texture asset assets/tex/${f} must be referenced in index.html`);
  }

  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('const REAL_SITES=') && s.includes('const BD='));
  assert.ok(mainScript);
  const bdStart = mainScript.indexOf('const X=(');
  const bdEnd = mainScript.indexOf('BD.forEach', bdStart);
  assert.ok(bdStart >= 0 && bdEnd > bdStart, 'BD block bounds');
  const rsStart = mainScript.indexOf('function latLonFromDir(');
  const rsEnd = mainScript.indexOf('const SFC=', rsStart);
  assert.ok(rsStart >= 0 && rsEnd > rsStart, 'REAL_SITES..Xhf block bounds');
  const { defs: roDefs } = loadNamedFromMain(['surfaceFluidAt', 'roverScan', 'stepRover', 'terrainLocalY']);
  const snippet = `
    const PI=Math.PI,TAU=PI*2,G0=9.80665;
    const cl=(x,a,b)=>Math.min(b,Math.max(a,x));
    const toast=()=>{},sfx=()=>{};
    ${mainScript.slice(bdStart, bdEnd)}
    ${loadNamedFromMain(['Xh', 'Xn']).defs}
    ${mainScript.slice(rsStart, rsEnd)}
    ${roDefs}
    this.exports = { BD, REAL_SITES, Xhf, surfaceFluidAt, roverScan, stepRover, samplePlanetDEM };
  `;
  const ctx = { Math, Number, exports: null };
  vm.runInNewContext(snippet, ctx);
  const { BD, REAL_SITES, Xhf, surfaceFluidAt, roverScan, stepRover } = ctx.exports;

  const solidBodies = BD.filter((b) => b.p >= 0 && !b.gas);
  assert.equal(solidBodies.length, 39, 'Expected 39 solid bodies in BD');
  for (const b of solidBodies) {
    const sites = REAL_SITES[b.n];
    assert.ok(Array.isArray(sites) && sites.length >= 1, `Solid body ${b.n} missing REAL_SITES`);
    for (const s of sites) {
      assert.ok(typeof s.sci === 'string' && s.sci.trim().length > 2, `Site ${b.n}/${s.id} missing .sci field`);
    }
  }

  for (const [bName, ty, siteId] of [
    ['哈雷彗星', 'rock', 'halley_vents'],
    ['鸟神星', 'ice', 'makemake_tholin'],
    ['冥卫一', 'ice', 'serenity_chasma'],
    ['天卫三', 'ice', 'messina_chasmata'],
  ]) {
    const site = REAL_SITES[bName].find((s) => s.id === siteId);
    assert.ok(site, `Missing site ${siteId} on ${bName}`);
    const hf = Xhf(ty, 19, bName, { site });
    const hs = [];
    for (let x = -900; x <= 900; x += 300) {
      for (let z = -900; z <= 900; z += 300) {
        const h = hf.h(x, z);
        const rgb = hf.rgb(x, z, h);
        assert.ok(Number.isFinite(h), `${siteId} h finite`);
        assert.ok(rgb.every((v) => Number.isFinite(v) && v >= 0.05 && v <= 2.0), `${siteId} rgb bounded`);
        hs.push(h);
      }
    }
    assert.ok(Math.max(...hs) - Math.min(...hs) > 5, `${siteId} relief span > 5`);
  }

  // Fluid detection across Earth ocean, Titan methane sea, and Io lava caldera
  assert.equal(surfaceFluidAt({ ty: 'earth' }, null, 0, 0, -5, true).mode, 0);
  const titanFl = surfaceFluidAt({ ty: 'titan' }, { liquid: 1 }, 0, 0, -3.2, false);
  assert.equal(titanFl.mode, 1);
  assert.ok(titanFl.depth > 1.0);
  const ioFl = surfaceFluidAt({ ty: 'rock' }, { liquid: 2 }, 0, 0, -3.5, false);
  assert.equal(ioFl.mode, 2);
  assert.ok(ioFl.depth > 1.0);

  // Rover stops at Io lava lake margin (lavaWarn === 1, position preserved)
  const ioBody = BD.find((b) => b.n === '木卫一');
  const ioSite = REAL_SITES['木卫一'].find((s) => s.id === 'loki_caldera');
  const rvLava = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, spd: 8, steer: 0, wheelRot: 0, gnd: 1, bat: 100, dist: 0, pitch: 0, roll: 0, lights: 1 };
  const lavaHAt = (x, z) => (z > 0.1 ? -3.5 : 0);
  stepRover(rvLava, { fwd: 1, turn: 0 }, ioBody, 0.05, lavaHAt, { site: ioSite });
  assert.equal(rvLava.lavaWarn, 1, 'Rover must trigger lavaWarn before entering lava pool');
  assert.equal(rvLava.x, 0);
  assert.equal(rvLava.z, 0);

  // Rover rebounds from deep Titan hydrocarbon shore (shoreWarn === 1, velocity reversed)
  const titanBody = BD.find((b) => b.n === '土卫六');
  const titanSite = REAL_SITES['土卫六'].find((s) => s.id === 'kraken_shore');
  const rvShore = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, spd: 10, steer: 0, wheelRot: 0, gnd: 1, bat: 100, dist: 0, pitch: 0, roll: 0, lights: 1 };
  const shoreHAt = (x, z) => (z > 0.1 ? -3.0 : 0);
  stepRover(rvShore, { fwd: 1, turn: 0 }, titanBody, 0.05, shoreHAt, { site: titanSite });
  assert.equal(rvShore.shoreWarn, 1, 'Rover must trigger shoreWarn at deep methane sea');
  assert.ok(rvShore.spd < 0, 'Rover should rebound cleanly at deep liquid edge');

  // Rover science scan returns finite structured reading
  const scanRes = roverScan(titanBody, titanSite, 0, 0, () => 0);
  assert.ok(scanRes && Number.isFinite(scanRes.slope) && Number.isFinite(scanRes.albedo) && scanRes.msg.includes(titanSite.sci));
});

test('dead-code cleanup, new rover/preview controls, and Android build-apk branding', () => {
  assert.ok(!html.includes('function window_old'), 'Dead function window_old should be removed');
  const renderMatches = html.match(/function render\(/g) || [];
  assert.equal(renderMatches.length, 1, 'Duplicate function render() should be removed');
  for (const id of ['#rvBs', '#rvSc', '#pvRv', '#pvSc', '#pvPad']) {
    assert.ok(html.includes(id.slice(1)), `Missing control element ${id}`);
  }
  const buildApk = fs.readFileSync(new URL('../android/build-apk.sh', import.meta.url), 'utf8');
  assert.ok(!/whalefall|whale-fall|鲸落/i.test(buildApk), 'android/build-apk.sh should not contain leftover unrelated branding');
});

test('stepRover closed-loop solar charging responds to sunEl, inverse-square solarK, night drain, and low-battery speed throttle', () => {
  const { defs } = loadNamedFromMain(['surfaceFluidAt', 'stepRover']);
  const ctx = {
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Math, Number, exports: null
  };
  vm.runInNewContext(`${defs}\nthis.exports = stepRover;`, ctx);
  const stepRover = ctx.exports;

  const earth = { g: 9.81, atm: [1.225, 8500, 1e5], ty: 'earth', p: 0, a: 1.496e10 };
  const pluto = { g: 0.62, ty: 'ice', p: 0, a: 5.9e11 };

  // Parked in Earth noon sunlight charges depleted battery positively
  const rvDay = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, spd: 0, steer: 0, wheelRot: 0, gnd: 1, bat: 50, dist: 0, pitch: 0, roll: 0, lights: 0 };
  stepRover(rvDay, { fwd: 0, turn: 0, brake: true }, earth, 0.05, () => 0, { sunEl: 0.9, solarK: 1.0 });
  assert.ok(rvDay.bat > 50 && rvDay.solarRate > 0.8, `Expected net positive Earth noon charging, got solarRate=${rvDay.solarRate}`);

  // Driving with lights + boost in deep night (sunEl=-0.4) drains battery
  const rvNight = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, spd: 0, steer: 0, wheelRot: 0, gnd: 1, bat: 50, dist: 0, pitch: 0, roll: 0, lights: 1 };
  stepRover(rvNight, { fwd: 1, turn: 0, brake: false, boost: true }, earth, 0.05, () => 0, { sunEl: -0.4, solarK: 1.0 });
  assert.ok(rvNight.solarRate < 0 && rvNight.bat < 50, `Expected net drain at night under boost, got solarRate=${rvNight.solarRate}`);

  // Outer-system inverse-square yields much lower solar generation than Earth noon
  const rvPluto = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, spd: 0, steer: 0, wheelRot: 0, gnd: 1, bat: 50, dist: 0, pitch: 0, roll: 0, lights: 0 };
  stepRover(rvPluto, { fwd: 0, turn: 0, brake: true }, pluto, 0.05, () => 0, { sunEl: 0.9, solarK: 0.04 });
  assert.ok(rvPluto.solarRate < rvDay.solarRate * 0.35, 'Pluto far-sun solar charging must be sharply lower than Earth noon');

  // Low battery (<8%) enforces limp speed ceiling <= 6.55 m/s even with boost held
  const rvLow = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, spd: 0, steer: 0, wheelRot: 0, gnd: 1, bat: 5, dist: 0, pitch: 0, roll: 0, lights: 0 };
  for (let i = 0; i < 60; i++) stepRover(rvLow, { fwd: 1, turn: 0, brake: false, boost: true }, earth, 0.05, () => 0, { sunEl: -0.2, solarK: 0.04 });
  assert.equal(rvLow.lowBat, 1);
  assert.ok(rvLow.spd <= 6.55, `Expected low-battery limp speed <= 6.55 m/s, got ${rvLow.spd}`);
});

test('evaluateGroundImpact distinguishes safe touchdown, partial crushable landing, and fatal crash', () => {
  const { defs } = loadNamedFromMain(['evaluateGroundImpact']);
  const ctx = {
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Math, exports: null
  };
  vm.runInNewContext(`${defs}\nthis.exports = evaluateGroundImpact;`, ctx);
  const evaluateGroundImpact = ctx.exports;

  const mkParts = () => ([
    { alive: 1, y: 12, d: { k: 'pod' } },
    { alive: 1, y: 7, d: { k: 'tk' } },
    { alive: 1, y: 3, d: { k: 'en' } },
    { alive: 1, y: 1.5, d: { k: 'lg' } },
  ]);

  const safe = evaluateGroundImpact({ vVert: 6, vHoriz: 8, parts: mkParts(), lgOn: true, isLiquid: false });
  assert.equal(safe.outcome, 'safe');
  assert.equal(safe.damageCount, 0);

  const partial = evaluateGroundImpact({ vVert: 24, vHoriz: 12, parts: mkParts(), lgOn: true, isLiquid: false });
  assert.equal(partial.outcome, 'partial');
  assert.equal(partial.survive, true);
  assert.ok(partial.damageCount >= 1 && partial.breakIds.includes(3), 'Landing gear at bottom (index 3) should absorb first impact');
  assert.ok(!partial.breakIds.includes(0), 'Command pod (index 0) must be preserved on survivable partial impact');

  const fatal = evaluateGroundImpact({ vVert: 68, vHoriz: 15, parts: mkParts(), lgOn: true, isLiquid: false });
  assert.equal(fatal.outcome, 'crash');
  assert.equal(fatal.survive, false);

  const podOnlyHard = evaluateGroundImpact({ vVert: 24, vHoriz: 5, parts: [{ alive: 1, y: 5, d: { k: 'pod' } }], lgOn: false, isLiquid: false });
  assert.equal(podOnlyHard.outcome, 'crash');
});

test('airbag landing gear raises survivable touchdown limits while non-airbag gear stays unchanged', () => {
  const { defs } = loadNamedFromMain(['evaluateGroundImpact']);
  const ctx = { cl: (x, a, b) => Math.min(b, Math.max(a, x)), Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = evaluateGroundImpact;`, ctx);
  const evaluateGroundImpact = ctx.exports;
  const mkParts = (gearId) => ([
    { alive: 1, y: 12, d: { k: 'pod' } },
    { alive: 1, y: 1.5, d: { k: 'lg', id: gearId } },
  ]);
  const noBag = evaluateGroundImpact({ vVert: 17, vHoriz: 5, parts: mkParts('lg'), lgOn: true, isLiquid: false });
  const bag = evaluateGroundImpact({ vVert: 17, vHoriz: 5, parts: mkParts('airbag'), lgOn: true, isLiquid: false });
  assert.equal(noBag.outcome, 'partial', '17 m/s vertical exceeds regular gear safe limit');
  assert.equal(bag.outcome, 'safe', 'Airbag gear must raise the safe touchdown limit by 35%');
  const noBagCrash = evaluateGroundImpact({ vVert: 50, vHoriz: 5, parts: mkParts('lg'), lgOn: true, isLiquid: false });
  const bagSurvive = evaluateGroundImpact({ vVert: 50, vHoriz: 5, parts: mkParts('airbag'), lgOn: true, isLiquid: false });
  assert.equal(noBagCrash.outcome, 'crash', '50 m/s vertical is fatal without an airbag');
  assert.equal(bagSurvive.outcome, 'partial', 'Airbag gear must raise the fatal limit by 30% and preserve the pod');
});

test('STAR 48 upper stage is flagged as solid propellant so it burns without a liquid tank', () => {
  const { defs } = loadNamedFromMain(['isSolidProp', 'propType', 'isRocketThrusting']);
  const ctx = { Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = { isSolidProp, propType, isRocketThrusting };`, ctx);
  const { isSolidProp, propType, isRocketThrusting } = ctx.exports;
  assert.match(html, /id:'star48'[^}]*fuel:'solid'/, 'STAR 48 catalog entry must declare solid fuel');
  assert.match(html, /id:'star48'[^}]*f:1800/, 'STAR 48 must carry 1800 kg of solid propellant');
  const d = { id: 'star48', k: 'en', solid: 1, prof: 'solid', fuel: 'solid', e: [6.6e4, 250, 286] };
  assert.equal(isSolidProp(d), true);
  assert.equal(propType(d), 'solid');
  assert.equal(isSolidProp({ id: 'eM', k: 'en' }), false);
  assert.equal(isRocketThrusting({ dead: 0, F: 0, burn: 0, ig: 1, thr: 0, st: 0 }, [{ alive: 1, stg: 0, f: 1800, d }]), true, 'Solid upper stage must ignite and produce thrust at zero throttle like other solid motors');
});

test('validateFlightSnapshot validates quicksave payloads and getQualityConfig scales render tiers', () => {
  const { defs } = loadNamedFromMain(['validateFlightSnapshot', 'getQualityConfig']);
  const ctx = {
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Array, Number, Math, exports: null
  };
  vm.runInNewContext(`${defs}\nthis.exports = { validateFlightSnapshot, getQualityConfig };`, ctx);
  const { validateFlightSnapshot, getQualityConfig } = ctx.exports;

  const good = {
    v: 1,
    t: Date.now(),
    S: { b: 1, r: [637200, 0, 0], v: [0, 0, 46.5], q: [0, 0, 0, 1], t: 10 },
    parts: [{ id: 'pod', x: 0, y: 1, z: 0, f: 0, alive: 1 }],
  };
  assert.equal(validateFlightSnapshot(good, { partMap: { pod: {} } }).ok, true);
  assert.equal(validateFlightSnapshot(null).ok, false);
  assert.equal(validateFlightSnapshot({ ...good, S: { ...good.S, b: -1 } }).ok, false);
  assert.equal(validateFlightSnapshot({ ...good, S: { ...good.S, r: [NaN, 0, 0] } }).ok, false);
  assert.equal(validateFlightSnapshot({ ...good, parts: [] }).ok, false);
  assert.equal(validateFlightSnapshot(good, { partMap: { tk: {} } }).ok, false);

  const low = getQualityConfig(0, false, 2);
  const ultra = getQualityConfig(3, false, 2);
  const soft = getQualityConfig(3, true, 2);
  assert.equal(low.shadows, false);
  assert.equal(ultra.shadows, true);
  assert.ok(ultra.pixelRatio >= low.pixelRatio && ultra.shadowSize > low.shadowSize && ultra.fxScale > low.fxScale);
  assert.equal(soft.pixelRatio, 1);
  assert.equal(soft.shadows, false);

  for (const sym of [
    '#fsv', '#fsvp', '#camm', '#hlpM', '#uiQual',
    'serializeFlightSnapshot', 'quicksave', 'quickload',
    'CAM_MODES', 'cycleCamMode', 'applyQualitySettings', 'evaluateGroundImpact',
    'computeParachuteDragArea', 'isFlightFreeZoom', 'computeMapWarpStep', 'shouldRefreshPrediction',
    'XvecFromAim', 'adjustNavballAim', 'computeTurnPreview', 'confirmNavballAim', 'cancelNavballAim'
  ]) {
    assert.ok(html.includes(sym), `Missing feature upgrade symbol: ${sym}`);
  }
});

test('evaluateTutorialStep advances through all 7 interactive onboarding steps accurately', () => {
  const { defs, mainScript } = loadNamedFromMain(['evaluateTutorialStep']);
  const tsStart = mainScript.indexOf('const TUTORIAL_STEPS=[');
  const tsEnd = mainScript.indexOf('const TUT={', tsStart);
  assert.ok(tsStart >= 0 && tsEnd > tsStart, 'TUTORIAL_STEPS block must exist');
  const ctx = { exports: null };
  vm.runInNewContext(`${mainScript.slice(tsStart, tsEnd)}\n${defs}\nthis.exports = { TUTORIAL_STEPS, evaluateTutorialStep };`, ctx);
  const { TUTORIAL_STEPS, evaluateTutorialStep } = ctx.exports;

  assert.equal(TUTORIAL_STEPS.length, 8, 'Tutorial has 7 active steps plus completion card');
  assert.deepEqual(Array.from(TUTORIAL_STEPS, (s) => s.id), [
    'vab_pick', 'vab_sym', 'vab_launch', 'fl_thr', 'fl_ig', 'fl_turn', 'fl_stage', 'done',
  ]);

  assert.equal(evaluateTutorialStep('vab_pick', { partCount: 1 }).complete, false);
  assert.equal(evaluateTutorialStep('vab_pick', { pickedPart: true, partCount: 2 }).complete, true);
  assert.equal(evaluateTutorialStep('vab_pick', { loadedPreset: true, partCount: 6 }).complete, true);

  assert.equal(evaluateTutorialStep('vab_sym', { symChanged: false, sym: 1, twr: 1.5 }).complete, false);
  assert.equal(evaluateTutorialStep('vab_sym', { symChanged: true, sym: 2, twr: 1.8 }).complete, true);

  assert.equal(evaluateTutorialStep('vab_launch', { mode: 'vab' }).complete, false);
  assert.equal(evaluateTutorialStep('vab_launch', { mode: 'fl' }).complete, true);

  assert.equal(evaluateTutorialStep('fl_thr', { mode: 'fl', thr: 0.64 }).complete, false);
  assert.equal(evaluateTutorialStep('fl_thr', { mode: 'fl', thr: 0.65 }).complete, true);

  assert.equal(evaluateTutorialStep('fl_ig', { mode: 'fl', ig: 1, gnd: 1, alt: 0 }).complete, false);
  assert.equal(evaluateTutorialStep('fl_ig', { mode: 'fl', ig: 1, gnd: 0, alt: 12 }).complete, true);
  assert.equal(evaluateTutorialStep('fl_ig', { mode: 'fl', ig: 1, gnd: 1, alt: 30 }).complete, true);

  assert.equal(evaluateTutorialStep('fl_turn', { mode: 'fl', alt: 80, pitched: true, tiltDeg: 10 }).complete, false);
  assert.equal(evaluateTutorialStep('fl_turn', { mode: 'fl', alt: 180, pitched: true, tiltDeg: 2 }).complete, true);
  assert.equal(evaluateTutorialStep('fl_turn', { mode: 'fl', alt: 200, pitched: false, tiltDeg: 5 }).complete, true);
  assert.equal(evaluateTutorialStep('fl_turn', { mode: 'fl', alt: 1500, pitched: false, tiltDeg: 0 }).complete, true);

  assert.equal(evaluateTutorialStep('fl_stage', { mode: 'fl', st: 0, baseSt: 0, alt: 5000 }).complete, false);
  assert.equal(evaluateTutorialStep('fl_stage', { mode: 'fl', st: 1, baseSt: 0, alt: 5000 }).complete, true);
  assert.equal(evaluateTutorialStep('fl_stage', { mode: 'fl', st: 0, baseSt: 0, alt: 62000 }).complete, true);

  assert.equal(evaluateTutorialStep('done', { mode: 'fl' }).complete, false);
});

test('placeTutorialCard keeps card inside viewport and avoids target spotlight overlap on desktop and mobile', () => {
  const { defs } = loadNamedFromMain(['placeTutorialCard']);
  const ctx = {
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Math, exports: null,
  };
  vm.runInNewContext(`${defs}\nthis.exports = placeTutorialCard;`, ctx);
  const placeTutorialCard = ctx.exports;

  const assertCardFits = (tr, cw, ch, vw, vh, label) => {
    const pos = placeTutorialCard(tr, cw, ch, vw, vh, { l: 12, t: 12, r: 12, b: 12 });
    assert.ok(pos.left >= 12 && pos.left + cw <= vw - 12, `${label} horizontally out of bounds: ${JSON.stringify(pos)}`);
    assert.ok(pos.top >= 12 && pos.top + ch <= vh - 12, `${label} vertically out of bounds: ${JSON.stringify(pos)}`);
    if (tr) {
      const ix = Math.max(0, Math.min(pos.left + cw, tr.right + 6) - Math.max(pos.left, tr.left - 6));
      const iy = Math.max(0, Math.min(pos.top + ch, tr.bottom + 6) - Math.max(pos.top, tr.top - 6));
      assert.equal(ix * iy, 0, `${label} overlaps spotlight target (${ix}x${iy}): pos=${JSON.stringify(pos)} tr=${JSON.stringify(tr)}`);
    }
  };

  // Desktop 1440x900 targets across all edges/corners + null fallback
  for (const [label, tr] of [
    ['desktop-ps', { left: 1358, top: 320, right: 1430, bottom: 360 }],
    ['desktop-go', { left: 1330, top: 10, right: 1430, bottom: 60 }],
    ['desktop-thrw', { left: 10, top: 430, right: 44, bottom: 580 }],
    ['desktop-pad', { left: 10, top: 800, right: 130, bottom: 890 }],
    ['desktop-sg', { left: 1370, top: 820, right: 1430, bottom: 880 }],
    ['desktop-done', null],
  ]) {
    assertCardFits(tr, 324, 175, 1440, 900, label);
  }

  // Mobile 390x844 targets
  for (const [label, tr] of [
    ['mobile-vt-ps', { left: 306, top: 180, right: 378, bottom: 215 }],
    ['mobile-go', { left: 280, top: 10, right: 380, bottom: 60 }],
    ['mobile-thrw', { left: 10, top: 530, right: 42, bottom: 680 }],
    ['mobile-ig', { left: 320, top: 700, right: 380, bottom: 738 }],
    ['mobile-pad', { left: 10, top: 750, right: 130, bottom: 834 }],
    ['mobile-sg', { left: 324, top: 774, right: 380, bottom: 830 }],
    ['mobile-done', null],
  ]) {
    assertCardFits(tr, 324, 175, 390, 844, label);
  }
});

test('shouldAutoStartTutorial respects first-run flag, ?autostart=1, and preview mode, and tutorial DOM/UI entries exist', () => {
  const { defs } = loadNamedFromMain(['shouldAutoStartTutorial']);
  const ctx = { exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = shouldAutoStartTutorial;`, ctx);
  const shouldAutoStartTutorial = ctx.exports;

  assert.equal(shouldAutoStartTutorial({ tutDone: false, autostart: false, previewOpen: false }), true);
  assert.equal(shouldAutoStartTutorial({ tutDone: true, autostart: false, previewOpen: false }), false);
  assert.equal(shouldAutoStartTutorial({ tutDone: false, autostart: true, previewOpen: false }), false);
  assert.equal(shouldAutoStartTutorial({ tutDone: false, autostart: false, previewOpen: true }), false);

  for (const sym of [
    'id="tutSpot"', 'id="tutCard"', 'id="vtut"', 'id="hlpTut"', "tbTut.id='uiTut'",
    "TUT_KEY='dsh.tutDone'", 'startTutorial', 'stopTutorial', 'tutIsDone', 'window.__bootGame',
  ]) {
    assert.ok(html.includes(sym), `Missing onboarding tutorial symbol in index.html: ${sym}`);
  }
});

test('KSP/SFS camera math helpers provide viewport-normalized drag, smooth trackpad wheel zoom, and frame-rate-independent inertial damping', () => {
  const { defs } = loadNamedFromMain(['calcDragRotDelta', 'wheelZoomFactor', 'stepCamSmooth']);
  const ctx = {
    PI: Math.PI,
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Math,
    exports: null,
  };
  vm.runInNewContext(`${defs}\nthis.exports = { calcDragRotDelta, wheelZoomFactor, stepCamSmooth };`, ctx);
  const { calcDragRotDelta, wheelZoomFactor, stepCamSmooth } = ctx.exports;

  // Viewport normalization: mobile narrow screen still yields crisp, comfortable angular orbit
  const desk = calcDragRotDelta(100, -40, 1440, 900, 1);
  const mob = calcDragRotDelta(100, -40, 390, 844, 1);
  assert.ok(desk.dyaw < 0 && desk.dpit < 0, 'Dragging right decreases yaw and dragging up decreases pitch');
  assert.ok(Math.abs(mob.dyaw) > Math.abs(desk.dyaw) && Math.abs(mob.dyaw) < Math.PI, 'Mobile drag has responsive angular rate without spinning uncontrollably');

  // Wheel zoom factor: trackpad micro-tick smooth (<1% step), line/page deltaMode honored, extreme spikes clamped
  const fMicro = wheelZoomFactor(4, 0, 1);
  const fIn = wheelZoomFactor(-100, 0, 1);
  const fLine = wheelZoomFactor(3, 1, 1);
  const fSpike = wheelZoomFactor(5000, 0, 1);
  assert.ok(fMicro > 1 && fMicro < 1.01, `Micro trackpad delta=4 should yield <1% zoom step, got ${fMicro}`);
  assert.ok(fIn < 1 && fIn > 0.8, `Scroll-up zooms in (<1), got ${fIn}`);
  assert.ok(Math.abs(fLine - wheelZoomFactor(96, 0, 1)) < 1e-6, 'deltaMode=1 (line) scales by 32px per line');
  assert.equal(fSpike, wheelZoomFactor(260, 0, 1), 'Extreme wheel spikes are clamped');

  // Step smoothing: frame-rate independent convergence + inertial coasting + boundary clamp
  let a = { cur: 0, tgt: 0, vel: 4 };
  for (let i = 0; i < 15; i++) a = stepCamSmooth(a.cur, a.tgt, a.vel, 1 / 60, { stiffness: 30, friction: 7.5 });
  let b = { cur: 0, tgt: 0, vel: 4 };
  for (let i = 0; i < 30; i++) b = stepCamSmooth(b.cur, b.tgt, b.vel, 1 / 120, { stiffness: 30, friction: 7.5 });
  assert.ok(a.cur > 0.3 && Math.abs(a.cur - b.cur) < 0.02, `Damped inertia must be frame-rate consistent (60Hz=${a.cur}, 120Hz=${b.cur})`);
  assert.ok(a.vel < 4 && a.vel > 0.1, 'Velocity coasts smoothly downward');

  const clamped = stepCamSmooth(1.2, 1.29, 3.0, 0.05, { stiffness: 30, friction: 7.5, min: -0.35, max: 1.3 });
  assert.ok(clamped.tgt <= 1.3 && clamped.cur <= 1.3 && clamped.vel === 0, 'Clamp stops overshoot velocity at pitch bounds');

  for (const sym of [
    'const CAM_FX=', 'function camFxKey(', 'function syncExtCam(', 'function stepOrbCam(',
    'e.shiftKey', "toast('视角已居中')", 'CAM_FX.vab.px=CAM_FX.vab.py=CAM_FX.vab.pz=0',
  ]) {
    assert.ok(html.includes(sym), `Missing KSP/SFS camera symbol in index.html: ${sym}`);
  }
});

test('celestial texture seam elimination and zero-gap VAB rocket geometry & radial offsets are present', () => {
  // Dual-longitude anti-seam sampler in FS
  assert.ok(html.includes('vec4 texSph(sampler2D smp,vec3 q,float du,float v)'), 'FS must define dual-meridian texSph sampler');
  assert.ok(html.includes('texSph(map,ns,0.,uv.y)'), 'Main albedo sampling must use texSph');
  assert.ok(html.includes('texSph(bumpMap,ns,0.,uv.y)'), 'Bump sampling must use texSph');
  assert.ok(html.includes('texSph(cldMap,sampP,duC+stepUv.x,clamp(uv.y+stepUv.y,.001,.999))'), 'Volumetric cloud raymarching must sample via texSph');
  assert.ok(html.includes('texSph(ngtMap,ns,0.,uv.y)'), 'Nightlights sampling must use texSph');
  assert.ok(html.includes('texSph(specMap,ns,0.,uv.y)'), 'Specular ocean sampling must use texSph');

  // RepeatWrapping on spherical CanvasTextures and loaded textures (Clamp on rings)
  assert.ok(html.includes('t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping'), 'gen() must set RepeatWrapping horizontally');
  assert.ok(html.includes('t.wrapS=isRing?T.ClampToEdgeWrapping:T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping'), 'loadTex/loadTexImg must repeat planet textures and clamp rings');
  assert.ok(html.includes('((((lo_-q[0]+540)%360)-180))'), 'Procedural gen() must wrap longitudes modularly across +-180 seam');

  // Zero-gap VAB part geometry & radial offset fixes
  assert.ok(html.includes("tk_domed_"), 'Standard tanks must use formed domed endcaps');
  assert.ok(html.includes('M(Y(r*1.025,r*1.025,Math.max(.10,h*.035),40),dk'), 'Tank stack interfaces must have continuous end collars');
  assert.ok(html.includes('dcXL2:{topR:1.25,bottomR:1.9}') && html.includes('const topR=1.25,botR=1.9'), 'Heavy adapter must match engine and tank interface diameters');
  assert.ok(html.includes("M(Y(r*(iv?.46:.70),r*(iv?.86:.76),h*.22,24,1),dk,-h*.39)"), 'eIon/eVasimr must include lower collar skirt');
  assert.ok(html.includes("M(Y(r*.42,r*.42,h*.07,20),dk,h*.465)"), 'roverPod must cap mast top flush at +h/2');
  assert.ok(!html.includes("ex=rd?.15:a.d.r"), 'cands/commit/preset must use exact a.d.r instead of shrinking rd attachment radius to 0.15');
});

test('high-performance quality scaling, enhanced atmospheric scatter, and procedural terrain biomes are fully validated', () => {
  const { defs } = loadNamedFromMain(['getQualityConfig', 'Xhf', 'calcDragRotDelta']);
  const ctx = {
    Math, Number, cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Xn: (x, z) => Math.sin(x) * Math.cos(z),
    Xh: (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); },
    exports: null,
  };
  vm.runInNewContext(`${defs}\nthis.exports = { getQualityConfig, Xhf };`, ctx);
  const { getQualityConfig, Xhf } = ctx.exports;

  // Quality scaling configuration
  const qUlt = getQualityConfig(3, false, 3);
  const qLow = getQualityConfig(0, false, 1);
  assert.ok(qUlt.pixelRatio >= qLow.pixelRatio);
  assert.ok(qUlt.shadows === true && qLow.shadows === false);

  // Terrain height and RGB palette generation for diverse regolith regimes
  const hf = Xhf('mars', 42, '火星', { site: { id: 'valles_canyon', amp: 100, pal: [[.8,.4,.2],[.9,.6,.4],[.3,.2,.2]] } });
  const hVal = hf.h(200, 300);
  const rgbVal = hf.rgb(200, 300, hVal);
  assert.ok(Number.isFinite(hVal), 'Terrain height must be finite');
  assert.ok(Array.isArray(rgbVal) && rgbVal.every(v => Number.isFinite(v) && v >= 0.05 && v <= 2.0), 'Terrain RGB palette must be bounded');

  // Verify atmospheric scatter and shader uniform symbols
  for (const sym of ['chap', 'texSph', 'cratAO', 'airglow', 'eclF', 'getQualityConfig']) {
    assert.ok(html.includes(sym), `Missing high-quality atmosphere/terrain symbol: ${sym}`);
  }
});

test('modular rover wheel parts and 月火巡视登陆车（载车） preset integrate into VAB part catalog D', () => {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('const D=['));
  assert.ok(mainScript, 'Main script must define D and PRE');
  const dStart = mainScript.indexOf('const D=[');
  const dEnd = mainScript.indexOf('function brushed()');
  const preStart = mainScript.indexOf('const PRE=[');
  const preEnd = mainScript.indexOf('function preset(sp)');
  const ctx = { Math, exports: null };
  vm.runInNewContext(`const PI=Math.PI,G0=9.81;${mainScript.slice(dStart, dEnd)}\n${mainScript.slice(preStart, preEnd)}\nthis.exports={D,DM,PRE};`, ctx);
  const { D, DM, PRE } = ctx.exports;

  assert.equal(D.length, 166, 'Part catalog should include 166 parts (140 + 24 KSP/SFS-style additions + 5 m payload fairing + 3.7 m interstage shroud)');
  for (const wid of ['rvWheel', 'rvBogie', 'rvWheelL']) {
    assert.ok(DM[wid], `Missing wheel part ${wid}`);
    assert.equal(DM[wid].k, 'whl');
    assert.equal(DM[wid].n, 'r');
    assert.ok(DM[wid].wRad > 0 && DM[wid].wDrop > 0, `${wid} must specify wheel radius and bottom drop clearance`);
  }
  const rvPreset = PRE.find((p) => p.n.includes('月火巡视登陆车'));
  assert.ok(rvPreset, 'Missing 月火巡视登陆车 preset');
  assert.ok(rvPreset.p.some((t) => t[0] === 'roverPod'), 'Preset must mount modular roverPod');
  assert.ok(rvPreset.p.some((t) => t[0] === 'rvBogie'), 'Preset must mount modular rvBogie wheels');
  assert.ok(rvPreset.p.some((t) => t[0] === 'f5'), 'Preset must mount the SFS 5 m payload fairing');
  assert.ok(rvPreset.p.some((t) => t[0] === 'isF'), 'Preset must mount the 3.7 m interstage shroud over the F9 engine bay');
});

test('extractCraftRoverMetrics identifies direct-drive rovers and decoupler-mounted rover subassemblies', () => {
  const { defs } = loadNamedFromMain(['extractCraftRoverMetrics']);
  const ctx = { Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = extractCraftRoverMetrics;`, ctx);
  const extract = ctx.exports;

  const noWheels = [
    { alive: 1, par: -1, x: 0, y: 1, z: 0, f: 0, d: { id: 'pod', k: 'pod', m: 1200, r: 0.7, h: 1.5 } },
    { alive: 1, par: 0, x: 0, y: 0, z: 0, f: 2000, d: { id: 'tM', k: 'tk', m: 400, r: 0.7, h: 2.0 } },
  ];
  const r0 = extract(noWheels);
  assert.equal(r0.canDrive, false);
  assert.equal(r0.canDirectDrive, false);
  assert.equal(r0.canDeployStage, false);
  assert.equal(r0.wheelCount, 0);

  const direct = [
    { alive: 1, par: -1, x: 0, y: 1, z: 0, f: 0, d: { id: 'roverPod', k: 'pod', m: 780, r: 0.78, h: 0.76 } },
    { alive: 1, par: 0, x: 0.9, y: 0.8, z: 0, f: 0, d: { id: 'rvBogie', k: 'whl', m: 115, r: 0.34, h: 0.74, wRad: 0.28, wDrop: 0.56 } },
    { alive: 1, par: 0, x: -0.9, y: 0.8, z: 0, f: 0, d: { id: 'rvBogie', k: 'whl', m: 115, r: 0.34, h: 0.74, wRad: 0.28, wDrop: 0.56 } },
    { alive: 1, par: 0, x: 0, y: 1.1, z: 0.8, f: 0, d: { id: 'spL', k: 'sp', m: 80, r: 0.5, h: 0.5 } },
    { alive: 1, par: 0, x: 0.8, y: 1.2, z: 0.4, f: 0, d: { id: 'rtg', k: 'pw', m: 48, r: 0.32, h: 1.0 } },
  ];
  const r1 = extract(direct);
  assert.equal(r1.canDrive, true);
  assert.equal(r1.canDirectDrive, true);
  assert.equal(r1.canDeployStage, false);
  assert.equal(r1.wheelCount, 6);
  assert.ok(r1.solarPower > 1.0 && r1.rtgPower > 0.32, 'Rover pod + RTG part must raise RTG power above 0.32');

  // Carrier stack with decoupler separating descent stage from modular wheeled rover
  const stacked = [
    { alive: 1, par: -1, x: 0, y: 6, z: 0, f: 0, d: { id: 'pod', k: 'pod', m: 1200, r: 0.7, h: 1.5 } },
    { alive: 1, par: 0, x: 0, y: 4, z: 0, f: 5000, d: { id: 'tM', k: 'tk', m: 500, r: 0.7, h: 2.0 } },
    { alive: 1, par: 1, x: 0, y: 2, z: 0, f: 0, d: { id: 'eM', k: 'en', m: 400, r: 0.7, h: 1.2 } },
    { alive: 1, par: 0, x: 0, y: 7.1, z: 0, f: 0, d: { id: 'dcS', k: 'dc', m: 45, r: 0.7, h: 0.25 } },
    { alive: 1, par: 3, x: 0, y: 7.7, z: 0, f: 0, d: { id: 'roverPod', k: 'pod', m: 780, r: 0.78, h: 0.76 } },
    { alive: 1, par: 4, x: 0.9, y: 7.5, z: 0, f: 0, d: { id: 'rvBogie', k: 'whl', m: 115, r: 0.34, h: 0.74, wRad: 0.28, wDrop: 0.56 } },
    { alive: 1, par: 4, x: -0.9, y: 7.5, z: 0, f: 0, d: { id: 'rvBogie', k: 'whl', m: 115, r: 0.34, h: 0.74, wRad: 0.28, wDrop: 0.56 } },
  ];
  const r2 = extract(stacked);
  assert.equal(r2.canDrive, true);
  assert.equal(r2.canDeployStage, true);
  assert.equal(r2.deployDecouplerIndex, 3);
  assert.deepEqual(Array.from(r2.roverIndices).sort((a, b) => a - b), [4, 5, 6]);
  assert.deepEqual(Array.from(r2.carrierIndices).sort((a, b) => a - b), [0, 1, 2]);
  assert.equal(r2.wheelCount, 6);
});

test('computeParkedTransform rotates parked craft position, surface velocity, and quaternion coherently with planet spin', () => {
  const { defs } = loadNamedFromMain(['computeParkedTransform']);
  const ctx = { PI: Math.PI, Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = computeParkedTransform;`, ctx);
  const computeParkedTransform = ctx.exports;

  const bd = { R: 637100, rot: 3600 };
  const c = { t0: 0, r0: [637110, 1200, 0], v0: [0, 0, 0], q0: [0, 0, 0, 1] };
  // Quarter rotation (900 s = PI/2)
  const tf = computeParkedTransform(c, bd, 900);
  assert.ok(Math.abs(tf.r[0]) < 1e-6 && Math.abs(tf.r[1] - 1200) < 1e-6 && Math.abs(tf.r[2] + 637110) < 1e-4, `Expected 90deg Y-axis co-rotation, got ${JSON.stringify(tf.r)}`);
  const omega = (2 * Math.PI) / 3600;
  assert.ok(Math.abs(tf.v[0] - omega * tf.r[2]) < 1e-6 && Math.abs(tf.v[2] + omega * tf.r[0]) < 1e-6);
  const qNorm = Math.hypot(tf.q[0], tf.q[1], tf.q[2], tf.q[3]);
  assert.ok(Math.abs(qNorm - 1) < 1e-9, 'Quaternion must remain unit length');
  assert.ok(Math.abs(Math.abs(tf.q[1]) - Math.SQRT1_2) < 1e-6, 'Quarter rotation around Y gives qy = +-sin(pi/4)');
});

test('stepRover scales grip, speed, and recharge dynamically from assembled craft parts while keeping legacy defaults', () => {
  const { defs } = loadNamedFromMain(['stepRover', 'surfaceFluidAt']);
  const cl = (x, a, b) => Math.min(b, Math.max(a, x));
  const ctx = { cl, Math, Number, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = stepRover;`, ctx);
  const stepRover = ctx.exports;

  const bMoon = { R: 1.737e5, g: 1.62, atm: null, ty: 'moon', a: 1.496e10, p: 1 };
  const hFlat = () => 0;

  const mkRv = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, spd: 0, steer: 0, wheelRot: 0, gnd: 1, bat: 50, pitch: 0, roll: 0, lights: 0 });
  const light6 = mkRv();
  const heavy2 = mkRv();
  for (let i = 0; i < 30; i++) {
    stepRover(light6, { fwd: 1, turn: 0 }, bMoon, 0.05, hFlat, { sunEl: 0.9, solarK: 1, wheelCount: 6, massKg: 850, wheelRadius: 0.34, solarPower: 1.6, rtgPower: 0.25 });
    stepRover(heavy2, { fwd: 1, turn: 0 }, bMoon, 0.05, hFlat, { sunEl: 0.9, solarK: 1, wheelCount: 2, massKg: 6000, wheelRadius: 0.20, solarPower: 0.1, rtgPower: 0.05 });
  }
  assert.ok(light6.spd > heavy2.spd * 1.4, `6-wheel lightweight rover (${light6.spd}) should out-accelerate 2-wheel 6t craft (${heavy2.spd})`);
  assert.ok(light6.solarRate > heavy2.solarRate, 'More solar wings and RTG should yield higher net charge rate');
});

test('validateFlightSnapshot supports optional parked crafts array and unified rover symbols exist', () => {
  const { defs } = loadNamedFromMain(['validateFlightSnapshot']);
  const ctx = { Number, Array, Object, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = validateFlightSnapshot;`, ctx);
  const validate = ctx.exports;

  const base = {
    v: 1,
    S: { b: 1, r: [637105, 0, 0], v: [0, 0, 46], q: [0, 0, 0, 1], t: 10 },
    parts: [{ id: 'roverPod', x: 0, y: 1, z: 0, f: 0 }],
  };
  assert.equal(validate(base).ok, true, 'Legacy v1 snapshot without crafts remains valid');

  const withCraft = {
    ...base,
    crafts: [{
      label: '着陆母船',
      b: 1,
      r0: [637105, 0, 10],
      v0: [0, 0, 46],
      q0: [0, 0, 0, 1],
      parts: [{ id: 'pod', x: 0, y: 2, z: 0, f: 0 }],
    }],
  };
  assert.equal(validate(withCraft, { partMap: { roverPod: {}, pod: {} } }).ok, true);

  const badCraft = { ...base, crafts: [{ b: 1, r0: [637105, 0, 10], v0: [0, 0, 46], q0: [0, 0, 0, 1], parts: [{ id: 'unknownPart', x: 0, y: 0, z: 0 }] }] };
  assert.equal(validate(badCraft, { partMap: { roverPod: {} } }).ok, false);

  for (const sym of ['deployRoverStage', 'switchCraft', 'clearParkedCrafts', 'syncCraftWheels', 'CRAFTS', 'applyLocalGroundPose', 'syncPartWheelHeading']) {
    assert.ok(html.includes(sym), `Missing unified rover architecture symbol: ${sym}`);
  }
});

test('terrain LOD, PBR material parameters, animated water shader, and dynamic footprint decals are wired and valid', () => {
  // 1. Concentric multi-tier LOD grid and space-to-surface transition
  assert.ok(html.includes('nInner=Math.floor(NR*0.28)'), 'Concentric inner LOD density must be computed');
  assert.ok(html.includes('rInner=120') && html.includes('rOuter=40000'), 'LOD grid must span from fine 120m inner ring to 40000m outer horizon');
  assert.ok(html.includes('alt<80000'), 'Space-to-surface transition must begin up to 80km');

  // 2. Physical PBR material channels (Roughness, Metalness, Albedo, AO)
  for (const sym of ['#include <metalnessmap_fragment>', 'roughnessFactor=clamp(.95+', 'metalnessFactor=0.;', 'wetSand=smoothstep', 'wVor(']) {
    assert.ok(html.includes(sym), `Missing PBR material shader symbol: ${sym}`);
  }

  // 3. Dynamic water wave shaders with Schlick Fresnel, cloud shadows, and foam
  for (const sym of ['cloudShd=mix(1.0,0.74', 'fresnel=f0+(1.-f0)', 'wn3=', 'shoreFoam=']) {
    assert.ok(html.includes(sym), `Missing dynamic wave water shader symbol: ${sym}`);
  }

  // 4. Earth night lights, sun rays, and plume physics
  for (const sym of ['ngtMap', 'earthLights', 'ray=1.+', 'lowG=cl(9.8/gLocal', 'plume_rk']) {
    assert.ok(html.includes(sym), `Missing earth night lights / sun rays / plume symbol: ${sym}`);
  }
});

test('evaluateBlackout gates hypersonic comms attenuation cleanly and credits deep-space dish', () => {
  const { defs } = loadNamedFromMain(['evaluateBlackout']);
  const cl = (x, a, b) => Math.min(b, Math.max(a, x));
  const ctx = { cl, Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = evaluateBlackout;`, ctx);
  const evalBO = (o) => JSON.parse(JSON.stringify(ctx.exports(o)));

  assert.deepEqual(evalBO({ hi: 0.9, rho: 0, mach: 8, hasDish: false }), { active: false, intensity: 0, commsFactor: 1 }, 'Vacuum should never blackout');
  assert.deepEqual(evalBO({ hi: 0.9, rho: 0.02, mach: 2.8, hasDish: false }), { active: false, intensity: 0, commsFactor: 1 }, 'Sub-hypersonic speed should not blackout');
  assert.deepEqual(evalBO({ hi: 0.25, rho: 0.02, mach: 8, hasDish: false }), { active: false, intensity: 0, commsFactor: 1 }, 'Low heat index should not blackout');

  const hot = evalBO({ hi: 0.95, rho: 0.05, mach: 8.5, hasDish: false });
  assert.equal(hot.active, true);
  assert.ok(hot.intensity > 0.6 && hot.commsFactor >= 0.28 && hot.commsFactor < 0.6);

  const dishHot = evalBO({ hi: 0.95, rho: 0.05, mach: 8.5, hasDish: true });
  assert.ok(dishHot.intensity < hot.intensity && dishHot.commsFactor > hot.commsFactor, 'Deep-space dish should reduce blackout intensity');
});

test('achievement definitions and evaluateAchievements unlock expected milestones without duplicates', () => {
  const { defs, mainScript } = loadNamedFromMain(['evaluateAchievements']);
  const achMatch = mainScript.match(/const ACH_DEFS=\[[\s\S]*?\];/);
  assert.ok(achMatch, 'ACH_DEFS must exist in main script');
  const ctx = { Set, Object, Math, exports: null };
  vm.runInNewContext(`${achMatch[0]}\n${defs}\nthis.exports = { ACH_DEFS, evaluateAchievements };`, ctx);
  const { ACH_DEFS, evaluateAchievements } = ctx.exports;
  const evalAch = (c, u) => Array.from(evaluateAchievements(c, u));

  assert.equal(ACH_DEFS.length, 60);
  const unlocked = new Set();

  assert.deepEqual(evalAch({ dead: true, bodyIdx: 1, alt: 120000 }, unlocked), []);

  const first = evalAch({ bodyIdx: 1, gnd: 0, alt: 105000, orbitClosed: true, pe: 110000, stageSepCount: 2 }, unlocked);
  assert.deepEqual(first.sort(), ['karman', 'liftoff', 'multi_stage', 'orbit_earth']);

  // Idempotent on subsequent ticks
  assert.deepEqual(evalAch({ bodyIdx: 1, gnd: 0, alt: 105000, orbitClosed: true, pe: 110000, stageSepCount: 2 }, unlocked), []);

  const marsLand = evalAch({
    bodyIdx: 3, gnd: 1, onPad: 0, inWater: 0, lgOn: 1, hasLegs: 1, touchV: 2.4, roverDist: 120,
  }, unlocked);
  assert.deepEqual(marsLand.sort(), ['deep_land', 'mars_land', 'mars_soi', 'rover_100', 'soft_touch']);

  const returnReentry = evalAch({ bodyIdx: 1, gnd: 1, onPad: 0, hadReentry: true }, unlocked);
  assert.deepEqual(returnReentry, ['reentry_safe']);
});

test('computeEngineEffectiveThrust enforces per-engine enable/force/limiter and SRB ignition latching', () => {
  const { defs } = loadNamedFromMain(['computeEngineEffectiveThrust', 'isSolidProp']);
  const cl = (x, a, b) => Math.min(b, Math.max(a, x));
  const ctx = { cl, G0: 9.81, Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = computeEngineEffectiveThrust;`, ctx);
  const eff = ctx.exports;

  const liq = { alive: 1, stg: 0, enOn: true, tLim: 0.5, d: { k: 'en', e: [100000, 280, 320] } };
  const active = eff(liq, { ig: 1, st: 0, thr: 1 }, 0);
  assert.equal(active.active, true);
  assert.ok(Math.abs(active.thrust - 50000) < 1e-3, '50% thrust limiter halves thrust');

  const disabled = eff({ ...liq, enOn: false }, { ig: 1, st: 0, thr: 1 }, 0);
  assert.equal(disabled.active, false);
  assert.equal(disabled.thrust, 0);

  const forced = eff({ ...liq, stg: 3, enOn: 'force', tLim: 1 }, { ig: 0, st: 0, thr: 0 }, 0);
  assert.equal(forced.active, true);
  assert.ok(forced.thrust >= 4999, 'Forced engine override provides minimum 5% thrust even if master throttle is 0');

  const srbUnlit = { alive: 1, stg: 2, f: 400, lit: 0, d: { id: 'sb', k: 'sb', fuel: 'solid', e: [200000, 220, 250] } };
  assert.equal(eff(srbUnlit, { ig: 1, st: 0, thr: 1 }, 0).active, false);
  assert.equal(eff({ ...srbUnlit, lit: 1 }, { ig: 0, st: 0, thr: 0 }, 0).active, true, 'Manually lit SRB keeps burning independently');
});

test('computeSolarDragArea and computeCraftPower reflect deployed, stowed, and snapped solar panels', () => {
  const { defs } = loadNamedFromMain(['computeSolarDragArea', 'computeCraftPower']);
  const cl = (x, a, b) => Math.min(b, Math.max(a, x));
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const nr = (a) => mul(a, 1 / (len(a) || 1));
  const ctx = { cl, len, dot, mul, nr, Math, Array, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = { computeSolarDragArea, computeCraftPower };`, ctx);
  const { computeSolarDragArea, computeCraftPower } = ctx.exports;

  const openPanel = [{ alive: 1, spOpen: true, spBroken: false, d: { id: 'spL', k: 'sp' } }];
  const closedPanel = [{ alive: 1, spOpen: false, spBroken: false, d: { id: 'spL', k: 'sp' } }];
  const brokenPanel = [{ alive: 1, spOpen: true, spBroken: true, d: { id: 'spL', k: 'sp' } }];

  assert.equal(computeSolarDragArea(openPanel), 8.5);
  assert.equal(computeSolarDragArea(closedPanel), 0);
  assert.equal(computeSolarDragArea(brokenPanel), 0);

  const sA = [-1.496e10, 0, 0];
  const up = [1, 0, 0];
  const pOpen = computeCraftPower(openPanel, { atm: null }, sA, up);
  const pClosed = computeCraftPower(closedPanel, { atm: null }, sA, up);
  assert.ok(pOpen.solarKw > 0.9 && pClosed.solarKw === 0, 'Only intact open solar panels generate solar power');

  const decel = [{ alive: 1, d: { id: 'inflatableDecel', k: 'hs' } }];
  assert.ok(Math.abs(computeSolarDragArea(decel) - 15.2) < 1e-9, 'Inflatable decelerator must add 15.2 m² drag area');
  const rtg = computeCraftPower([{ alive: 1, d: { id: 'rtg', k: 'pw' } }], { atm: null }, sA, up);
  assert.ok(Math.abs(rtg.rtgKw - 0.11) < 1e-9, 'RTG part must add 0.11 kW of continuous power');
});

test('stepDebrisBody integrates orbital gravity, atmospheric drag, and ground impact explosions', () => {
  const { defs } = loadNamedFromMain(['stepDebrisBody', 'rkStep']);
  const PI = Math.PI;
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const nr = (a) => mul(a, 1 / (len(a) || 1));
  const ctx = { PI, len, sub, mul, dot, nr, Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = stepDebrisBody;`, ctx);
  const stepDebrisBody = ctx.exports;

  const bd = { R: 6.371e5, mu: 3.986e12, rot: 86164, gas: false };
  const fastFall = { r: [6.371e5 + 10, 0, 0], v: [-50, 0, 0], m: 300, rad: 0.8, gnd: 0, t: 0 };
  const hitRes = stepDebrisBody(fastFall, bd, 0.5, () => 1.2);
  assert.equal(hitRes.hit, true);
  assert.equal(hitRes.explode, true);
  assert.equal(fastFall.gnd, 1);

  // Co-rotation while grounded
  const xBefore = fastFall.r[0];
  const gndRes = stepDebrisBody(fastFall, bd, 100, () => 1.2);
  assert.equal(gndRes.hit, false);
  assert.ok(Math.abs(fastFall.r[2]) > 0 && fastFall.r[0] < xBefore, 'Grounded debris co-rotates with planet spin');
});

test('reentry plasma shader, achievements modal, and SFS part menu controls are properly wired', () => {
  for (const sym of [
    'uAtmCol', 'XHC2', 'evaluateBlackout', '#htb.blackout',
    'id="achM"', 'id="iach"', 'id="vach"', "ab.id='uiAch'",
    'id="partMenu"', 'pickFlightPart', 'openPartMenu', 'closePartMenu',
    'spHinge', 'syncPartSolarPose', 'stepDebrisBody',
  ]) {
    assert.ok(html.includes(sym), `Missing expected SFS/reentry/achievement symbol: ${sym}`);
  }
});

test('Phase 1 CC0 asset pipeline, unified 2K surface texture budget guard, WebP parser, Earth coast heightfield, and LOD shaders are valid', () => {
  for (const vFile of ['assets/vendor/RGBELoader.js', 'assets/vendor/GLTFLoader.js']) {
    const abs = new URL(`../${vFile}`, import.meta.url);
    assert.ok(fs.existsSync(abs), `Missing vendor loader: ${vFile}`);
    assert.ok(fs.statSync(abs).size > 4000, `Vendor loader unexpectedly small: ${vFile}`);
    assert.ok(html.includes(vFile), `index.html must reference ${vFile}`);
  }

  for (const sym of [
    'XASSET_CATALOG', 'XASSETS', 'mkProcPbrSet', 'bootPhase1',
    'FogExp2', 'ACESFilmicToneMapping', 'uWaveNor', 'uShoreX', 'shoreFoam', 'mintC',
    'GRASS_NEAR_GEO', 'GRASS_FAR_GEO', 'SHRUB_NEAR_GEO', 'SHRUB_FAR_GEO', 'CONTACT_DISC_GEO',
    'applyLodScaleFadeMat', 'tdSamp', 'uSandMap', 'uRockMap', 'launch_tower', 'radar_dish',
  ]) {
    assert.ok(html.includes(sym), `Missing Phase 1 symbol: ${sym}`);
  }

  // computeSurfaceTexBudget delivers 4K on desktop ultra, caps mobile at 2K (or 1K at medium), keeps 512 software fallback
  const surfBudget = loadNamedFn('computeSurfaceTexBudget');
  assert.equal(surfBudget({ maxTex: 16384, isSoft: false, isMobile: true, memGB: 4, qLevel: 1, allow4k: false }), 1024);
  assert.equal(surfBudget({ maxTex: 16384, isSoft: false, isMobile: true, memGB: 8, qLevel: 3, allow4k: true }), 2048);
  assert.equal(surfBudget({ maxTex: 16384, isSoft: false, isMobile: false, memGB: 16, qLevel: 3, allow4k: false }), 2048);
  assert.equal(surfBudget({ maxTex: 16384, isSoft: false, isMobile: false, memGB: 16, qLevel: 3, allow4k: true }), 4096);
  assert.equal(surfBudget({ maxTex: 8192, isSoft: true, isMobile: false, memGB: 16, qLevel: 2, allow4k: true }), 512);

  // WebP VP8X dimension parser
  const parseDims = loadNamedFn('imgDimsFromBuffer');
  const vp8x = new Uint8Array(30);
  vp8x.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58], 0);
  // width-1 = 2047 (0x7FF), height-1 = 2047 (0x7FF)
  vp8x[24] = 0xFF; vp8x[25] = 0x07; vp8x[26] = 0x00;
  vp8x[27] = 0xFF; vp8x[28] = 0x07; vp8x[29] = 0x00;
  assert.deepEqual({ ...parseDims(vp8x) }, { w: 2048, h: 2048 });

  // Earth Cape Canaveral coast heightfield & shoreline consistency
  const { defs } = loadNamedFromMain(['Xh', 'Xn', 'earthCoastShoreX', 'earthCoastHeight', 'surfaceFluidAt']);
  const ctx = {
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Math, exports: null,
  };
  vm.runInNewContext(`${defs}\nthis.exports = { earthCoastShoreX, earthCoastHeight, surfaceFluidAt };`, ctx);
  const { earthCoastShoreX, earthCoastHeight, surfaceFluidAt } = ctx.exports;

  const hSpawn = earthCoastHeight(3.2, 2.0);
  assert.ok(hSpawn > 1.0, `Rover spawn must be dry coastal meadow above sea level, got ${hSpawn}`);
  const flSpawn = surfaceFluidAt({ ty: 'earth' }, { id: 'earth_coast' }, 3.2, 2.0, hSpawn, false);
  assert.equal(flSpawn.depth, 0, 'Rover spawn must not be flooded');

  for (const z of [-200, 0, 200]) {
    const sx = earthCoastShoreX(z);
    const hAtShore = earthCoastHeight(sx, z);
    const hSea = earthCoastHeight(sx + 160, z);
    assert.ok(Math.abs(hAtShore - (-1.45)) < 0.25, `Shoreline height at z=${z} should cross sea level -1.45, got ${hAtShore}`);
    assert.ok(hSea < -10, `Offshore height at z=${z} should drop into coastal shelf, got ${hSea}`);
    const flSea = surfaceFluidAt({ ty: 'earth' }, { id: 'earth_coast' }, sx + 160, z, hSea, false);
    assert.equal(flSea.mode, 0);
    assert.ok(flSea.depth > 8);
  }
});

test('Phase 2 BIOME_CONFIG covers all solar-system biomes with PBR textures, airless lighting, icy spires, and lunar Earthrise', () => {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('const BIOME_CONFIG='));
  assert.ok(mainScript, 'Main script must define BIOME_CONFIG');

  const cfgStart = mainScript.indexOf('const BIOME_CONFIG=');
  const cfgEnd = mainScript.indexOf('function computeAtmoModel(', cfgStart);
  assert.ok(cfgStart >= 0 && cfgEnd > cfgStart, 'BIOME_CONFIG and getBiomeConfig block must exist');

  const ctx = { Object, exports: null };
  vm.runInNewContext(`${mainScript.slice(cfgStart, cfgEnd)}; this.exports = { BIOME_CONFIG, getBiomeConfig };`, ctx);
  const { BIOME_CONFIG, getBiomeConfig } = ctx.exports;

  assert.equal(Object.keys(BIOME_CONFIG).length, 10, 'BIOME_CONFIG must define 10 core biome archetypes');

  // Earth sites
  const eaCoast = getBiomeConfig({ n: '地球', ty: 'earth', atm: [1.225] }, { id: 'earth_coast' });
  assert.equal(eaCoast.tdMode, 0);
  assert.equal(eaCoast.shoreX, 295);
  assert.equal(eaCoast.foliage, 'coast');

  const him = getBiomeConfig({ n: '地球', ty: 'earth', atm: [1.225] }, { id: 'himalayas' });
  assert.equal(him.tdMode, 5);
  assert.equal(him.snowAlt, 38);
  assert.equal(him.foliage, 'alpine');
  assert.equal(him.mist, 'alpine');

  const canyon = getBiomeConfig({ n: '地球', ty: 'earth', atm: [1.225] }, { id: 'grand_canyon' });
  assert.equal(canyon.pbrBase, 'rock_layered');

  const sahara = getBiomeConfig({ n: '地球', ty: 'earth', atm: [1.225] }, { id: 'sahara_erg' });
  assert.equal(sahara.pbrBase, 'beach_sand');
  assert.equal(sahara.mist, 'sand');

  // Moon & airless rocky worlds
  const moonTycho = getBiomeConfig({ n: '月球', ty: 'moon' }, { id: 'tycho_crater' });
  assert.equal(moonTycho.airless, true);
  assert.equal(moonTycho.fogD, 0);
  assert.equal(moonTycho.hdri, 'space_stars');
  assert.ok(moonTycho.horizonEarthScale >= 5, 'Moon horizon Earth scale must enlarge Earth above crater horizon');
  assert.equal(moonTycho.pbrBase, 'lunar_regolith');

  const moonMare = getBiomeConfig({ n: '月球', ty: 'moon' }, { id: 'mare_tranq' });
  assert.equal(moonMare.spireType, 'none');

  // Mars regular vs polar ice cap
  const marsVal = getBiomeConfig({ n: '火星', ty: 'mars', atm: [0.02] }, { id: 'valles_canyon' });
  assert.equal(marsVal.pbrBase, 'mars_dust');
  assert.equal(marsVal.mist, 'mars');
  assert.equal(marsVal.airless, false);

  const marsPol = getBiomeConfig({ n: '火星', ty: 'mars', atm: [0.02] }, { id: 'polar_spiral' });
  assert.equal(marsPol.pbrShore, 'ice_fractured');
  assert.ok(marsPol.snowAlt < 30);

  // Venus & Io
  const venus = getBiomeConfig({ n: '金星', ty: 'venus', atm: [65] }, { id: 'maxwell_highlands' });
  assert.equal(venus.pbrBase, 'basalt_volcanic');
  assert.ok(venus.fogD >= 0.0005, 'Venus must have thick sulfuric cloud fog');

  const io = getBiomeConfig({ n: '木卫一', ty: 'rock' }, { id: 'loki_caldera' });
  assert.equal(io.airless, true);
  assert.equal(io.pbrBase, 'basalt_volcanic');
  assert.equal(io.mist, 'ember');
  assert.ok(io.rockRgb[0] > 0.95, 'Io rockRgb triggers glowing magma fissure branch');

  // Icy moons & Titan
  const enc = getBiomeConfig({ n: '土卫二', ty: 'ice' }, { id: 'tiger_stripes' });
  assert.equal(enc.pbrBase, 'ice_fractured');
  assert.equal(enc.spireType, 'ice');
  assert.equal(enc.mist, 'cryo');

  const titan = getBiomeConfig({ n: '土卫六', ty: 'titan', atm: [5.3] }, { id: 'kraken_shore' });
  assert.equal(titan.tdMode, 4);
  assert.ok(titan.fogD >= 0.0004, 'Titan must have dense methane haze');
  assert.equal(titan.mist, 'titan');

  // Shader, geometry, and loader symbols
  for (const sym of [
    'bootPhase2', 'ensureBiome', 'SURF_ICE_SPIRE_GEO', 'uTdMode>4.5', 'tdTint(',
    'uSnowAlt', 'uTintMix', 'horizonEarthScale', 'bCfg.mist', 'hlM',
  ]) {
    assert.ok(html.includes(sym), `Missing Phase 2 symbol: ${sym}`);
  }
});

test('Phase 3: static quality, biome-aware decals, scan laser VFX, and surface polish work end-to-end', () => {
  const { defs } = loadNamedFromMain(['getQualityConfig', 'getBiomeConfig', 'getSurfaceDecalPalette']);
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('const BIOME_CONFIG='));
  const cfgStart = mainScript.indexOf('const BIOME_CONFIG=');
  const cfgEnd = mainScript.indexOf('function computeAtmoModel(', cfgStart);

  const ctx = {
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    X_MOB: true,
    Math, Object, Number, exports: null,
  };
  vm.runInNewContext(
    `${mainScript.slice(cfgStart, cfgEnd)}\n${defs}\nthis.exports = { getQualityConfig, getSurfaceDecalPalette };`,
    ctx
  );
  const { getQualityConfig, getSurfaceDecalPalette } = ctx.exports;

  // 画质现在完全由玩家选择，不再存在自动降档/回档
  assert.ok(!html.includes('PERF_GOV') && !html.includes('computeAdaptivePerfStep') && !html.includes('stepPerfGovernor'), 'Adaptive quality governor must be removed');
  const q2 = getQualityConfig(2, false, 3);
  const q0 = getQualityConfig(0, false, 3);
  assert.ok(q2.pixelRatio >= q0.pixelRatio && q2.shadows && q0.shadows === false);
  assert.ok(q2.pixelRatio <= 2.5, 'Mobile q2 pixel ratio respects mobile cap');
  assert.equal(q2.shadowSize, 1024, 'Mobile q2 shadow map stays capped at 1024');

  // Biome-aware surface decal palettes
  const icePal = getSurfaceDecalPalette({ n: '土卫二', ty: 'ice' }, { id: 'tiger_stripes' });
  const marsPal = getSurfaceDecalPalette({ n: '火星', ty: 'mars' }, { id: 'valles_canyon' });
  const moonPal = getSurfaceDecalPalette({ n: '月球', ty: 'moon' }, { id: 'mare_tranq' });
  const titanPal = getSurfaceDecalPalette({ n: '土卫六', ty: 'titan' }, { id: 'kraken_shore' });
  const earthPal = getSurfaceDecalPalette({ n: '地球', ty: 'earth' }, { id: 'earth_coast' });
  assert.notEqual(icePal.track, marsPal.track);
  assert.notEqual(marsPal.track, moonPal.track);
  assert.notEqual(titanPal.track, earthPal.track);
  assert.ok(titanPal.scan && icePal.leg0 && moonPal.scorch0);

  // Verify Phase 3 hooks & unified 2K LRU budget symbols in index.html
  for (const sym of [
    'SCAN_FX', 'stepScanFx', 'emitRoverSurfaceParticles', 'recenter', 'stampScanRing',
    'uSurfAlt', 'evictOldPbr', 'unifiedTarget:2048', '_lodBase', 'function loopFrame', 'function loop(now){try{loopFrame(now)}catch(e)',
    'preloadVabRender', 'updatePartLod', 'splitTerrainLand',
  ]) {
    assert.ok(html.includes(sym), `Missing Phase 3 symbol: ${sym}`);
  }
});

test('Phase 4 flagship WebGL 2 rendering, volumetric clouds, Rayleigh/Mie atmosphere, cascades, and XPOST pipeline work end-to-end', () => {
  const { defs } = loadNamedFromMain(['getQualityConfig', 'computePostConfig']);
  const ctx = {
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Math, exports: null,
  };
  vm.runInNewContext(`${defs}\nthis.exports = { getQualityConfig, computePostConfig };`, ctx);
  const { getQualityConfig, computePostConfig } = ctx.exports;

  // Flagship tier 3 preset enables 2048 shadows, 9-step volumetric clouds, and full post-processing
  const qUltra = getQualityConfig(3, false, 2);
  assert.equal(qUltra.shadowSize, 2048);
  assert.equal(qUltra.cloudSamples, 9);
  assert.equal(qUltra.postProcess, true);
  assert.equal(qUltra.bloom, true);
  assert.equal(qUltra.ssao, true);
  assert.equal(qUltra.ssr, true);
  assert.equal(qUltra.vramBudgetMB, 1920);

  // Software fallback disables heavy passes safely
  const qSoft = getQualityConfig(3, true, 2);
  assert.equal(qSoft.postProcess, false);
  assert.equal(qSoft.shadows, false);
  assert.equal(qSoft.pixelRatio, 1);

  // computePostConfig gates HDR, SSAO, Bloom, SSR, and FXAA accurately across quality and perf tiers
  const pFull = computePostConfig({ qLevel: 3, tier: 0, isSoft: false, isWebGL2: true, hasDepth: true });
  assert.deepEqual(
    { enabled: pFull.enabled, hdr: pFull.hdr, ssao: pFull.ssao, bloom: pFull.bloom, ssr: pFull.ssr, fxaa: pFull.fxaa },
    { enabled: true, hdr: true, ssao: true, bloom: true, ssr: true, fxaa: true }
  );

  const pTier1 = computePostConfig({ qLevel: 3, tier: 1, isSoft: false, isWebGL2: true, hasDepth: true });
  assert.equal(pTier1.ssr, false, 'Tier 1 sheds SSR first while preserving SSAO/Bloom/FXAA');
  assert.equal(pTier1.ssao, true);
  assert.equal(pTier1.bloom, true);

  const pTier2 = computePostConfig({ qLevel: 3, tier: 2, isSoft: false, isWebGL2: true, hasDepth: true });
  assert.equal(pTier2.ssao, false, 'Tier 2 sheds SSAO while keeping Bloom and FXAA');
  assert.equal(pTier2.bloom, true);

  const pTier3 = computePostConfig({ qLevel: 3, tier: 3, isSoft: false, isWebGL2: true, hasDepth: true });
  assert.equal(pTier3.enabled, false, 'Tier 3 bypasses post-processing under sustained overload');

  const pSoft = computePostConfig({ qLevel: 3, tier: 0, isSoft: true, isWebGL2: true, hasDepth: true });
  assert.equal(pSoft.enabled, false, 'Software WebGL bypasses post-processing cleanly');

  const pNoDepth = computePostConfig({ qLevel: 3, tier: 0, isSoft: false, isWebGL2: true, hasDepth: false });
  assert.equal(pNoDepth.ssao, false);
  assert.equal(pNoDepth.ssr, false);
  assert.equal(pNoDepth.bloom, true);

  // Verify real shader, cascade, volumetric cloud, atmosphere LUT, post-processing, and telemetry symbols
  for (const sym of [
    'tdCliff', 'X_DL', 'syncSunCascade',
    'atmoLutTr', 'uCloudSteps',
    'hgPhase', 'uVolSteps', 'cldDens',
    'XPOST', 'POST_SSAO_FS', 'POST_BRIGHT_FS', 'POST_BLUR_FS', 'POST_COMP_FS',
    'HalfFloatType', 'DepthTexture', 'estimateVramMB', 'thermalState', 'window.__dshDbg=dshDbg',
    'if(inited&&mSsao&&mBright&&mBlur&&mComp)return;',
    'if(!cfg.enabled||!mSsao||!mBright||!mBlur||!mComp||!quad)return false;',
  ]) {
    assert.ok(html.includes(sym), `Missing Phase 4 symbol: ${sym}`);
  }
  const idxPost = html.indexOf('const XPOST=');
  const idxRs = html.indexOf("addEventListener('resize',rs);rs();");
  assert.ok(idxPost > 0 && idxRs > idxPost, 'XPOST must initialize before initial rs()');
});

test('Procedural random landing terrain produces distinct per-landing heightfields while preserving preview showcase', () => {
  const { defs } = loadNamedFromMain([
    'latLonFromDir', 'earthCoastShoreX', 'earthCoastHeight', 'computeLandingSeed', 'Xhf',
  ]);
  const mainScript = extractScriptBlocks(html).find((s) => s.includes('const REAL_SITES='));
  assert.ok(mainScript, 'Expected main script containing REAL_SITES');
  const bStart = mainScript.indexOf('const REAL_SITES=');
  const bEnd = mainScript.indexOf('function computeLandingSeed(');
  assert.ok(bStart >= 0 && bEnd > bStart, 'Expected REAL_SITES block before computeLandingSeed');
  const ctx = {
    PI: Math.PI,
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Xh: (x, y) => {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return n - Math.floor(n);
    },
    Xn: (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const h = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
      return h(ix, iy) * (1 - ux) * (1 - uy) + h(ix + 1, iy) * ux * (1 - uy) + h(ix, iy + 1) * (1 - ux) * uy + h(ix + 1, iy + 1) * ux * uy;
    },
    Math, Number, Object, exports: null,
  };
  vm.runInNewContext(
    `${mainScript.slice(bStart, bEnd)}\n${defs}\nthis.exports = { REAL_SITES, earthCoastHeight, computeLandingSeed, Xhf };`,
    ctx
  );
  const { REAL_SITES, earthCoastHeight, computeLandingSeed, Xhf } = ctx.exports;

  // Preview mode remains deterministic (seed 0) unless overridden
  assert.equal(computeLandingSeed({ n: '月球' }, { isPreview: true }), 0);
  const s1 = computeLandingSeed({ n: '月球' }, { u: [1, 0, 0], site: REAL_SITES['月球'][0], nonce: 111 });
  const s2 = computeLandingSeed({ n: '月球' }, { u: [1, 0, 0], site: REAL_SITES['月球'][0], nonce: 222 });
  const s3 = computeLandingSeed({ n: '月球' }, { u: [0, 0, 1], site: REAL_SITES['月球'][0], nonce: 111 });
  assert.ok(s1 > 0 && s2 > 0 && s3 > 0);
  assert.notEqual(s1, s2, 'Different landing nonces must generate different seeds even at same coordinates');
  assert.notEqual(s1, s3, 'Different landing coordinates must generate different seeds');

  // Seeded Moon heightfields differ significantly across landing sites
  const moonA = Xhf('moon', 17, '月球', { site: REAL_SITES['月球'][0], seed: s1 });
  const moonB = Xhf('moon', 17, '月球', { site: REAL_SITES['月球'][0], seed: s2 });
  const pts = [[-360, -240], [180, 420], [-720, 610], [950, -540], [1200, 800], [-1100, -900]];
  let diffs = 0;
  for (const [x, z] of pts) {
    const ha = moonA.h(x, z), hb = moonB.h(x, z);
    assert.ok(Number.isFinite(ha) && Number.isFinite(hb));
    if (Math.abs(ha - hb) > 1.0) diffs++;
  }
  assert.ok(diffs >= 3, 'Different seeds must vary terrain height across mare_tranq landing zone');

  const tycho = REAL_SITES['月球'].find((s) => s.id === 'tycho_crater') || REAL_SITES['月球'][1];
  const tychoA = Xhf('moon', 17, '月球', { site: tycho, seed: s1 });
  const tychoB = Xhf('moon', 17, '月球', { site: tycho, seed: s2 });
  let tychoDiffs = 0;
  for (const [x, z] of pts) {
    const ha = tychoA.h(x, z), hb = tychoB.h(x, z);
    assert.ok(Number.isFinite(ha) && Number.isFinite(hb));
    if (Math.abs(ha - hb) > 5.0) tychoDiffs++;
  }
  assert.ok(tychoDiffs >= 4, 'Different seeds must vary terrain height across tycho_crater highlands');

  // Seeded Earth inland heightfield produces finite rolling terrain distinct from fixed Cape Canaveral coast
  const earthCoastSite = REAL_SITES['地球'].find((s) => s.id === 'earth_coast');
  const earthInland = Xhf('earth', 14, '地球', { site: earthCoastSite, seed: 4242, inland: true });
  const earthPrev = Xhf('earth', 14, '地球', { site: earthCoastSite, seed: 0, inland: false });
  let inlandDiffs = 0;
  for (const [x, z] of [[350, 0], [-420, 260], [640, -310], [-280, -480]]) {
    const hi = earthInland.h(x, z);
    const hp = earthPrev.h(x, z);
    assert.ok(Number.isFinite(hi) && Number.isFinite(hp));
    assert.equal(hp, earthCoastHeight(x, z));
    if (Math.abs(hi - hp) > 1.0) inlandDiffs++;
  }
  assert.ok(inlandDiffs >= 3, 'Inland Earth landing must differ from fixed Cape Canaveral coastline');

  // Verify unlocked high-refresh loop, Poly Haven HD textures, ocean waternormals, duplicate VAB gating, and main-menu return controls
  assert.ok(!html.includes('now-last>=6'), 'Loop must run unlocked without artificial 60fps gating for 90Hz/120Hz/144Hz displays');
  assert.ok(html.includes('dl.polyhaven.org/file/ph-assets/'), 'Online Poly Haven CDN PBR/HDRI textures must be configured');
  assert.ok(html.includes('waternormals.jpg'), 'Online ocean normal map must be configured');
  assert.ok(html.includes('showComplex=ea&&(isPv||!seed)&&!onSea'), 'Miniature VAB launch complex must not spawn on random flight landings');
  for (const sym of ['id="vmenu"', 'id="fmenu"', 'uiMenu', 'function returnToMainMenu()', '__introShow']) {
    assert.ok(html.includes(sym), `Missing main menu navigation symbol: ${sym}`);
  }
});

test('DPR cap, snow highlight clamp, planet ambient audio profiles, and deltaTime/pooling hooks work cleanly', () => {
  const { defs } = loadNamedFromMain(['getQualityConfig', 'Xcol', 'resolvePlanetAmbientProfile']);
  const ctx = {
    Math,
    Number,
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    Xn: (x, z) => 0.5 + 0.4 * Math.sin(x) * Math.cos(z),
    exports: null,
  };
  vm.runInNewContext(`${defs}\nthis.exports = { getQualityConfig, Xcol, resolvePlanetAmbientProfile };`, ctx);
  const { getQualityConfig, Xcol, resolvePlanetAmbientProfile } = ctx.exports;

  // High-DPR devices may reach 3x on the top tier for crisp models; lower tiers stay moderate and the adaptive governor can drop PR under load
  assert.ok(getQualityConfig(3, false, 3).pixelRatio > 2 && getQualityConfig(3, false, 3).pixelRatio <= 3);
  assert.ok(getQualityConfig(3, false, 4).pixelRatio <= 3);
  assert.ok(getQualityConfig(1, false, 3).pixelRatio >= 1.5);
  assert.ok(html.includes('Math.min(X_MOB?1.6:2,Math.max(1,devicePixelRatio'));

  // Snow / upper-elevation RGB values must avoid over-bright clipping
  for (const h of [50, 260, 560, 900]) {
    const rgb = Xcol(h, 400, -400);
    assert.ok(rgb.every((c) => Number.isFinite(c) && c <= 1.3), `Xcol(${h}) RGB exceeded clamp: ${rgb}`);
  }

  // Per-planet ambient audio profile routing across VAB, planets, biomes, and deep space
  const cases = [
    [{ mode: 'vab' }, 'vab_hangar'],
    [{ mode: 'pv', pvTab: 'surf', body: { n: '地球', ty: 'earth', atm: [1.225, 8500, 1e5] }, site: { id: 'earth_coast' }, alt: 10 }, 'earth_coast'],
    [{ mode: 'pv', pvTab: 'surf', body: { n: '地球', ty: 'earth', atm: [1.225, 8500, 1e5] }, site: { id: 'himalayas' }, alt: 10 }, 'alpine_wind'],
    [{ mode: 'pv', pvTab: 'surf', body: { n: '地球', ty: 'earth', atm: [1.225, 8500, 1e5] }, site: { id: 'sahara_erg' }, alt: 10 }, 'desert_wind'],
    [{ mode: 'fl', body: { n: '火星', ty: 'mars', atm: [0.02, 11100, 8e4] }, alt: 1200 }, 'mars_wind'],
    [{ mode: 'pv', pvTab: 'surf', body: { n: '金星', ty: 'venus', atm: [65, 15900, 1.5e5] }, alt: 10 }, 'venus_sulfuric'],
    [{ mode: 'pv', pvTab: 'surf', body: { n: '土卫六', ty: 'titan', atm: [5.3, 9000, 1e5] }, alt: 10 }, 'titan_methane'],
    [{ mode: 'pv', pvTab: 'surf', body: { n: '木卫一', ty: 'rock' }, alt: 10 }, 'io_volcanic'],
    [{ mode: 'pv', pvTab: 'surf', body: { n: '木卫二', ty: 'ice' }, alt: 10 }, 'ice_crystalline'],
    [{ mode: 'fl', body: { n: '月球', ty: 'moon' }, alt: 12000 }, 'vacuum_hum'],
    [{ mode: 'mp', body: { n: '地球', ty: 'earth', atm: [1.225, 8500, 1e5] } }, 'vacuum_hum'],
  ];
  const seen = new Set();
  for (const [input, expected] of cases) {
    const res = resolvePlanetAmbientProfile(input);
    assert.equal(res.profile, expected);
    assert.ok(Number.isFinite(res.vol) && res.vol >= 0 && res.vol <= 1);
    assert.ok(Number.isFinite(res.lpFreq) && res.lpFreq >= 100);
    seen.add(res.profile);
  }
  assert.equal(seen.size, 10, 'All 10 distinct ambient soundscape profiles must resolve');

  // Verify deltaTime animations, object pooling, preload, and redraw throttling hooks
  for (const sym of ['XDB_POOL', 'chutes(dt)', 'preloadBiome', '_ocDirty', '_trPts', 'lastT=0']) {
    assert.ok(html.includes(sym), `Missing optimization hook: ${sym}`);
  }
});

test('3-layer plume shock diamonds, CORS sprite fallbacks, GPU swaying pad grass, stratospheric sky, and 0.95 ACES exposure are wired cleanly', () => {
  const { defs } = loadNamedFromMain(['computePostConfig']);
  const ctx = {
    Math,
    cl: (x, a, b) => Math.min(b, Math.max(a, x)),
    exports: null,
  };
  vm.runInNewContext(`${defs}\nthis.exports = { computePostConfig };`, ctx);
  const { computePostConfig } = ctx.exports;

  // Exposure parity between hardware post-processing and software WebGL fallback
  const postCfg = computePostConfig({ qLevel: 3, tier: 0, isSoft: false });
  assert.equal(postCfg.exposure, 0.95);
  assert.ok(html.includes('RD.toneMapping=T.ACESFilmicToneMapping;RD.toneMappingExposure=0.95;'), 'Renderer must set ACESFilmicToneMapping with exposure 0.95');

  // CORS particle sprite catalog + procedural canvas fallbacks
  for (const sym of [
    'sprites:{',
    'spark1.png',
    'cloud.png',
    'mkProcSmokeSprite',
    'mkProcFlameSprite',
    'getParticleMaps',
  ]) {
    assert.ok(html.includes(sym), `Missing CORS sprite / procedural fallback symbol: ${sym}`);
  }

  // 3-layer rocket plume with Mach shock diamonds + flickering ground-bounce PointLight
  for (const sym of ['uLayer', 'machFreq', 'gndBounce', 'flk', 'plL.intensity']) {
    assert.ok(html.includes(sym), `Missing plume / dynamic light symbol: ${sym}`);
  }

  // padG PBR ground/concrete hooks, tower beacon sprites, and GPU-instanced swaying grass
  for (const sym of [
    'applyCmPbr',
    "XASSETS.onPBR('coast_grass'",
    "XASSETS.onPBR('beach_sand'",
    'beaconSprites',
    'padGrassNear',
    'padGrassFar',
    'GRASS_NEAR_GEO',
    'uStrat',
  ]) {
    assert.ok(html.includes(sym), `Missing padG grass / beacon / sky symbol: ${sym}`);
  }
});

test('separated debris collides with the rocket, other debris, and bounces on moderate terrain impacts', () => {
  const { defs } = loadNamedFromMain(['debrisClosestOnSeg', 'debrisRocketHit', 'debrisPairHit', 'stepDebrisBody', 'rkStep']);
  const PI = Math.PI;
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const nr = (a) => mul(a, 1 / (len(a) || 1));
  const ctx = { PI, len, sub, mul, dot, nr, Math, exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = { debrisRocketHit, debrisPairHit, stepDebrisBody };`, ctx);
  const { debrisRocketHit, debrisPairHit, stepDebrisBody } = ctx.exports;

  const st = { r: [100, 0, 0], v: [10, 0, 0], bot: 10, top: 10, rmax: 2, m: 50000 };
  const d = { r: [102.5, 2.5, 0], v: [8, -8, 0], m: 500, rad: .8, t: 2, gnd: 0, _rc: 0 };
  const hit = debrisRocketHit(d, st, [1, 0, 0], [0, 1, 0], 1 / 60);
  assert.equal(hit.hit, true, 'Debris must collide with the rocket capsule');
  assert.ok(hit.impact > 5, 'Relative closing speed must feed the impact');
  assert.ok(d.v[1] > -8, 'Debris must bounce off the rocket hull');
  assert.ok(st.v[1] < 0, 'Rocket must receive a small recoil');
  assert.ok(d._rc > 0, 'Rocket collision sets a cooldown');

  const a = { r: [0, 0, 0], v: [5, 0, 0], m: 100, rad: 1, t: 1, gnd: 0, _rc: 0 };
  const b = { r: [1.2, 0, 0], v: [-5, 0, 0], m: 100, rad: 1, t: 1, gnd: 0, _rc: 0 };
  const ph = debrisPairHit(a, b);
  assert.equal(ph.hit, true, 'Overlapping debris bodies must collide with each other');
  assert.ok(a.v[0] < 5 && b.v[0] > -5, 'Pair collision must exchange impulse');
  assert.ok(Math.abs(b.r[0] - a.r[0]) >= 1.99, 'Pairs must be separated out of penetration');

  const bd = { R: 6.371e5, mu: 3.986e12, rot: 86164, gas: false };
  const slow = { r: [6.371e5 + .55, 0, 0], v: [-5, 0, 0], m: 300, rad: .8, gnd: 0, t: 0, _bounces: 0 };
  const br = stepDebrisBody(slow, bd, .05, () => 1.2);
  assert.equal(br.hit, true);
  assert.equal(br.bounce, true, 'Moderate ground impacts must bounce rather than teleport to rest');
  assert.equal(slow.gnd, 0);
  assert.ok(slow.v[0] > -5, 'Bounce must reverse part of the radial impact velocity');
});

test('KSP-style free VAB placement, longer exhaust trail and debris collision wiring are present', () => {
  for (const sym of [
    'function selectVabAt', 'function pickVabIndex', 'function vabFreePointFor', 'function beginVabMove',
    'function rotateSubtreeBy', 'function toggleVabMove', "rel:'f'", '空白处松手 = 自由放置', '拖动所选组件（含子级）',
    'XTRL+=dt', 'kTrail=Math.min(.62,82/Math.max(1,vlen))', 'debrisRocketHit(d,S,dbNose,up,dbDt)',
    'debrisPairHit(a,b)', 'd._rc=Math.max(0,(d._rc||0)-dbDt)'
  ]) {
    assert.ok(html.includes(sym), 'Missing KSP/VAB/free-trail/debris symbol: ' + sym);
  }
  const model = fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js', import.meta.url), 'utf8');
  assert.ok(model.includes('type===2?27.0:25.0'), 'Main engine plume must be lengthened for a dramatic exhaust');
  assert.ok(model.includes("d.id === 'isF'"), 'Interstage shroud model must exist');
});

test('terrain auto-generates realistic local sites from NASA texture/DEM when far from named anchors', () => {
  const blocks = extractScriptBlocks(html);
  const mainScript = blocks.find((s) => s.includes('const D=['));
  const start = mainScript.indexOf('function latLonFromDir'), end = mainScript.indexOf('function Xhf(', start);
  assert.ok(start >= 0 && end > start, 'Terrain site selection block must exist');
  const ctx = { Math, cl: (x, a, b) => Math.min(b, Math.max(a, x)), exports: null };
  vm.runInNewContext(`${mainScript.slice(start, end)}\nthis.exports = { pickSurfaceSite, makeAutoSite };`, ctx);
  const { pickSurfaceSite } = ctx.exports;
  const dem = { w: 2, h: 1, data: new Uint8Array([130, 130, 130, 255, 200, 190, 180, 255]) };
  const moon = { n: '月球', ty: 'moon', R: 1737, _dem: dem };
  const dirOf = (la, lo) => { la *= Math.PI / 180; lo *= Math.PI / 180; return [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)]; };
  const near = pickSurfaceSite(moon, dirOf(0.67, 23.47));
  assert.equal(near.id, 'mare_tranq', 'Near a named anchor the real site recipe must be used');
  const far = pickSurfaceSite(moon, dirOf(0, 180));
  assert.equal(far.auto, true, 'Far side landing must auto-generate a local site');
  assert.ok(far.id.startsWith('auto_') && far.name.includes('自动地貌区'));
  assert.ok(far.amp > 40 && far.amp < 240 && far.pal.every((c) => c.every((v) => v >= 0.05 && v <= 1.05)));
  const mars = { n: '火星', ty: 'mars', R: 3390, _dem: dem };
  assert.equal(pickSurfaceSite(mars, dirOf(0, 0)).auto, true, 'Mars far from named sites must auto-generate too');
  const earth = { n: '地球', ty: 'earth', R: 6371, _dem: dem };
  assert.equal(pickSurfaceSite(earth, dirOf(0, 0)).auto, undefined, 'Earth keeps its curated real landing regions');
});

test('fairing now provides real drag reduction, aero shielding and early-jettison exposure damage', () => {
  const { defs } = loadNamedFromMain(['fairingDragMultiplier']);
  const ctx = { exports: null };
  vm.runInNewContext(`${defs}\nthis.exports = fairingDragMultiplier;`, ctx);
  const mul = ctx.exports;
  assert.equal(mul(true), 0.42, 'Smooth fairing OML must reduce drag area versus exposed payload');
  assert.equal(mul(false), 1, 'Exposed craft keeps the original drag coefficient');
  assert.ok(html.includes('fairingDragMultiplier(_fairOn)+Xcan()'), 'Drag physics must apply the fairing reduction');
  assert.ok(html.includes('S._fairDesign=S._hasFair?1:0') && html.includes('S._fairDmg'), 'Launch must remember the fairing design and damage state');
  assert.ok(html.includes('function XfairStress(dt)') && html.includes('XfairStress(dt);'), 'Per-frame fairing protection/exposure stress must run');
  assert.ok(html.includes('q>12000&&alt<50000'), 'Early jettison must only hurt in high dynamic pressure below 50 km');
  assert.ok(html.includes("['lg','sp','pc','rc','sci','pw','whl','rw']"), 'Exposed external payload parts must be at risk');
  assert.ok(html.includes('isEnclosedFn:Xenc'), 'Enclosed payload parts must be shielded from aero heating');
  assert.ok(html.includes("Xjet();return") && html.includes('_fAlt=_sbd&&_sbd.atm?Math.min(70000,_sbd.atm[2]*.7):2500'), 'Safe fairing jettison remains available above 70 km/vacuum');
});

test('rocket damage 2.0 wires part integrity, charring, persistent fire, shockwave, secondaries and damage HUD', () => {
  for (const sym of [
    'function applyPartDamage', 'function updateDmgVisual', 'function ensureDmgVisual', 'function Xtear',
    'function XshockAt', 'function XfireAt', 'function XblastAt', 'function XdmgFX', 'function updateDmgHud',
    'XSHOCK', 'XFIRE', 'XSEC', 'S.camShake', 'dmgHud', '部件受损', '载荷罩：',
    'applyPartDamage(p,.2+.42*sev,\'impact\')', "applyPartDamage(p,1,'fairing')",
    'XSEC.push', 'XfireAt(gp,1.8,7.5)', 'XshockAt(gp,2.2)',
    'const d=cl(p.dmg||0,0,1)', 'm.userData._dmgBase', 'try{updateDmgVisual(p)}catch(_){}'
  ]) {
    assert.ok(html.includes(sym), 'Missing damage-2.0 symbol: ' + sym);
  }
  assert.ok(html.includes('XdmgFX(dt,up);'), 'Damage FX must be called each flight frame');
  assert.ok(html.includes('+(S.camShake||0);'), 'Explosion camera shake must feed the flight camera');
  assert.ok(html.includes('sev}}') && html.includes("outcome:'partial',breakIds:crushable.slice(0,need).map(q=>q.i),survive:true,damageCount:need,sev"), 'Hard landing severity must drive survivor damage');
  assert.ok(html.includes('Xboom') && html.includes('XSEC.push({t:.32,pos:gp,power:1.15}'), 'Crash must queue secondary explosions');
});

test('compact UI: one More sheet, simple/expert modes, music auto default and pinch fix', () => {
  for (const sym of [
    'id="moreSheet"', 'id="moreCard"', 'id="moreBody"', 'id="vmore"', 'id="imore"', 'id="immExit"',
    'function moreOpen', 'function moreBuild', 'function setExpertUI', "localStorage.getItem('dsh.ui')",
    'body:not(.ui-expert) #vt>button:not(#un):not(#vmore)', 'body:not(.ui-expert) #st',
    'body:not(.ui-expert) #tr>button:not(#mp):not(#bk):not(#uib)',
    'body:not(.ui-expert) #tr>button:not(#mp):not(#bk):not(#uib):not(#rvb)',
    'id="intro"', '#intro #iq,#intro #imore{display:none!important}',
    '开始游戏', '载入存档', '星球预览', '退出游戏', 'id="loadSheet"', 'id="iset"',
    '☰ 更多', 'function moreMusicAuto', 'XBGM.setMovement(null)', 'function moreMusicNext', 'function moreMusicStateText',
    '🎵 音乐：自动', '手动', 'isManual()', 'function moreExpert', 'function moreImmersion',
    'mode===\'fl\'&&isFlightFreeZoom(czm)'
  ]) assert.ok(html.includes(sym), 'Missing compact-UI symbol: ' + sym);
  assert.ok(html.includes("b.textContent='☰ 更多'") && html.includes("pn.style.display='none'"), 'Flight 🎛 must become the single More button and hide the old panel');
  assert.ok(html.includes("XBGM.setMovement(null)}catch(_){};if(PV.on)"), 'Returning to the main menu must reset music to auto');
  assert.ok(html.includes('近地点 ${el.pe>0?fm(el.pe):\'—（亚轨道）\'}'), 'Suborbital periapsis must not show as a negative altitude');
  assert.ok(html.includes('#intro #iq,#intro #imore{display:none!important}'), 'Main menu must show the unified 6 buttons and keep legacy #iq/#imore hidden');
});

test('visual quality: 4K-first local PBR, denser ground detail, god rays and deeper SSR', () => {
  for (const sym of [
    "urls=[spec.base+'_'+c+'.webp',spec.base+'_'+c+'.jpg',cdnU].filter(Boolean)",
    'normalScale:new T.Vector2(1.18,1.18)',
    'const NR=XSOFT?48:(X_MOB?68:112),NA=XSOFT?64:(X_MOB?88:144)',
    'const N=XSOFT?300:(X_MOB?460:1100)',
    'const N2=XSOFT?52:(X_MOB?84:240)',
    'function godRayArgs', 'uSunPos', 'uGodCol', 'uGod', 'uGodSteps', 'for(int i=0;i<12;i++)',
    'ssrSteps:6', 'for(int i=1;i<=6;i++)',
    'const god=enabled&&(ov&&ov.god!==undefined?!!ov.god:q>=2)&&tier<2',
    "mode==='fl'?godRayArgs(cam,'fl'):null"
  ]) assert.ok(html.includes(sym), 'Missing visual-quality symbol: ' + sym);
  assert.ok(html.includes('ssao=enabled&&hasDepth&&(ov&&ov.ssao!==undefined?!!ov.ssao:(q>=2&&!mob))&&tier<2') && html.includes('ssr=enabled&&hasDepth&&(ov&&ov.ssr!==undefined?!!ov.ssr:(q>=3&&!mob))&&tier===0&&isW2'), 'Mobile must skip SSAO/SSR by default');
  assert.ok(html.includes('if(o.isMobile)return Math.min(cap,q<=1?1024:2048);'), 'Mobile surface PBR must be capped at 2K');
  assert.ok(html.includes("if(o.isMobile)lim=q<=1?(hero?1024:512):(hero?2048:1024);"), 'Mobile planet textures must be capped at 2K');
  assert.ok(html.includes('/2k/') && html.includes('_2k.'), 'Online CDN fallback should request 2K maps');
});

test('parachute overhaul: gores, connected risers, reefed inflation, multi-canopy, collapse and drag-aware ETA', () => {
  const model = fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js', import.meta.url), 'utf8');
  for (const sym of [
    'function chuteCanopyGeo', 'function makeParachute', 'SFS 风格伞衣', '16 片纵向伞幅',
    'T.LineSegments', 'anchors.push', 'gp.drogue.visible', 'gp.mesh.scale.set', 'cn.userData.anim',
    "d.id === 'pcQuad'", "d.id === 'pcL'", 'baseY - .02', 'gnd ? Math.max(1.2'
  ]) assert.ok(model.includes(sym), 'Missing parachute-overhaul symbol: ' + sym);
  for (const sym of [
    'p.chT=(p.chT||0)+h;p.dk=cl((p.chT-.28)/.82,0,1)', "c.userData.anim(p.dk||0,NOW,S.gnd)",
    'computeParachuteDragArea(FP)+.4*PI*S.rmax*S.rmax', "（含伞）", "['pcM','u',0]"
  ]) assert.ok(html.includes(sym), 'Missing chute wiring: ' + sym);
  assert.ok(!html.includes("['pcR','r',3,.785,2,.35]"), 'Preset should use the top main canopy, not the offset side pack');
});

test('SFS ribbed interstage, two independent fairing halves and clean separation impulses are wired', () => {
  const model = fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js', import.meta.url), 'utf8');
  assert.ok(model.includes("lathe(g, prof, shell, 0, 0, 0, 112, 'sfs-ribbed-interstage-shell')"), 'isF outer shell must be built from raw profile arrays; passing Vector2[] makes lathe read undefined and leaves an empty cage');
  for (const sym of [
    'function sfsRibbedShroud', 'function sfsFairingHalf', 'function makeSfsFairingModel',
    'sfs-ribbed-interstage-shell', 'sfs_f5_shell', 'fairingHalf = half', 'separableShell = true',
    'payload-fairing-left-shell-half', 'payload-fairing-right-shell-half', 'if (d.id === \'isF\') { sfsRibbedShroud(d, g); return; }',
    "if (d.id === 'f5') { makeSfsFairingModel(d, g); return; }"
  ]) assert.ok(model.includes(sym), 'Missing SFS model symbol: ' + sym);
  assert.ok(html.includes("t:'🛡 抛离整流罩'"), 'Missing fairing jettison label');
  for (const sym of [
    'halves.length!==2', 'outW,7.4+Math.random()*2.8', 'locOff=new T.Vector3(p.x+side*r*.52',
    '两瓣独立飞离', 'DB.push({id:nextDetachedId(),persistent:true,parts:[{id:p.d.id,fairingHalf:side', 'd.fair?3.5:1.7', 'rl>.2?cx/rl*2.4:0,-6.2',
    "t:'🛡 抛离整流罩'", "nm:'SFS 带肋级间段 3.7 m'", "nm:'SFS 载荷整流罩 5.2 m（两瓣蚌壳）'"
  ]) assert.ok(html.includes(sym), 'Missing SFS separation wiring: ' + sym);
});

test('COD-style graphics pipeline: 8K Earth/Moon + 4K planets, custom config, post overrides, VRAM bar and VAB/Pad landmarks', () => {
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const tbLine = html.split('\n').find(l => l.startsWith('function computeTexBudget('));
  assert.ok(tbLine, 'computeTexBudget must exist');
  const computeTexBudget = new Function('cl', 'return ' + tbLine)(cl);
  assert.equal(computeTexBudget({ key: 'earth', qLevel: 3, isMobile: false, isSoft: false, memGB: 16, maxTex: 8192, texTier: '8k', allow8k: true }), 8192);
  assert.equal(computeTexBudget({ key: 'earthClouds', qLevel: 3, isMobile: false, isSoft: false, memGB: 16, maxTex: 8192, texTier: '8k', allow8k: true }), 8192);
  assert.equal(computeTexBudget({ key: 'moon', qLevel: 3, isMobile: false, isSoft: false, memGB: 16, maxTex: 8192, texTier: '8k', allow8k: true }), 8192);
  assert.equal(computeTexBudget({ key: 'mars', qLevel: 3, isMobile: false, isSoft: false, memGB: 16, maxTex: 8192, texTier: '8k', allow8k: true }), 4096);
  assert.equal(computeTexBudget({ key: 'venus', qLevel: 3, isMobile: false, isSoft: false, memGB: 16, maxTex: 8192, texTier: '8k', allow8k: true }), 4096);
  assert.equal(computeTexBudget({ key: 'jup', qLevel: 3, isMobile: false, isSoft: false, memGB: 16, maxTex: 8192, texTier: '8k', allow8k: true }), 4096);
  assert.equal(computeTexBudget({ key: 'earth', qLevel: 3, isMobile: false, isSoft: false, memGB: 16, maxTex: 4096, texTier: '8k', allow8k: true }), 4096);
  assert.ok(computeTexBudget({ key: 'earth', qLevel: 3, isMobile: false, isSoft: true, memGB: 16, maxTex: 8192, texTier: '8k', allow8k: true }) <= 2048);
  assert.ok(computeTexBudget({ key: 'earth', qLevel: 3, isMobile: false, isSoft: false, memGB: 4, maxTex: 8192, texTier: '8k', allow8k: true }) <= 2048);
  assert.ok(computeTexBudget({ key: 'earth', qLevel: 3, isMobile: true, isSoft: false, memGB: 6, maxTex: 8192, texTier: '8k', allow8k: true }) <= 2048);

  const postMatch = html.match(/function computePostConfig\([\s\S]*?\n\}/);
  assert.ok(postMatch, 'computePostConfig must exist');
  const computePostConfig = new Function('cl', 'return ' + postMatch[0])(cl);
  const ov = computePostConfig({ qLevel: 3, tier: 0, isMobile: false, isSoft: false, isWebGL2: true, hasDepth: true, overrides: { bloom: false, ssao: false, ssr: false, god: false, fxaa: false } });
  assert.equal(ov.bloom, false);
  assert.equal(ov.ssao, false);
  assert.equal(ov.ssr, false);
  assert.equal(ov.god, false);
  assert.equal(ov.fxaa, false);
  const off = computePostConfig({ qLevel: 3, tier: 0, isMobile: false, isSoft: false, isWebGL2: true, hasDepth: true, overrides: { enabled: false } });
  assert.equal(off.enabled, false);

  const qcLine = html.split('\n').find(l => l.startsWith('function getQualityConfig('));
  assert.ok(qcLine, 'getQualityConfig must exist');
  const getQualityConfig = new Function('cl', 'window', 'return ' + qcLine)(cl, { devicePixelRatio: 2 });
  const customCfg = getQualityConfig(3, false, 2, {
    preset: 4, resScale: 75, shadowQ: 1, cloudQ: 1, fxQ: 1, treeQ: 2, lodDist: 85,
    texTier: '8k', aniso: 16, drsMode: 60, postFX: true, bloom: true, ssao: false, ssr: false, godRays: false, fxaa: true, perfHud: true
  });
  assert.equal(customCfg.preset, 4);
  assert.equal(customCfg.label, '自定义');
  assert.equal(customCfg.texTier, '8k');
  assert.equal(customCfg.aniso, 16);
  assert.equal(customCfg.drsMode, 60);
  assert.equal(customCfg.ssao, false);
  assert.equal(customCfg.ssr, false);
  assert.equal(customCfg.godRays, false);
  assert.equal(customCfg.bloom, true);
  assert.equal(customCfg.fxaa, true);
  assert.equal(customCfg.vramBudgetMB, 2400);

  for (const sym of [
    'id="gfxM"', 'id="perfHud"', 'GFX_PRESETS', 'streamPlanetTexTier', 'estimateVramBreakdown',
    '_applyDrs', 'LOX · O₂', 'LH2 · H₂', 'BAY 01 · NOMINAL', 'gfxVramBar', 'gfxStreamNote'
  ]) assert.ok(html.includes(sym), 'Missing COD graphics / VAB / Pad symbol: ' + sym);
});

test('Coriolis force and Eotvos effect physics math and UI wiring', () => {
  const corMatch = html.match(/function computeCoriolisState\(b,r,v,scale\)\{[\s\S]*?\n\}/);
  assert.ok(corMatch, 'computeCoriolisState must exist in index.html');
  const cl = (x, a, b) => Math.max(a, Math.min(b, x));
  const computeCoriolisState = new Function('PI', 'cl', 'return ' + corMatch[0])(Math.PI, cl);

  const earth = { R: 6.371e5, rot: 86164 };
  const venus = { R: 6.052e5, rot: -20997360 };
  const wE = 2 * Math.PI / earth.rot;

  // Northern hemisphere (45°N, lon 0°) moving North -> deflects East (a_z < 0, side === '右偏')
  const lat45 = Math.PI / 4;
  const rN = [earth.R * Math.cos(lat45), earth.R * Math.sin(lat45), 0];
  const vSurfN = [wE * rN[2], 0, -wE * rN[0]];
  const vMoveN = [vSurfN[0] - 500 * Math.sin(lat45), vSurfN[1] + 500 * Math.cos(lat45), vSurfN[2]];
  const cN = computeCoriolisState(earth, rN, vMoveN, 1);
  assert.equal(cN.active, true);
  assert.ok(cN.aCor[2] < 0, '45°N moving North must accelerate East (-Z)');
  assert.equal(cN.side, '右偏');
  assert.ok(cN.hemi.includes('北半球'));

  // Southern hemisphere (45°S, lon 0°) moving North -> deflects West (a_z > 0, side === '左偏')
  const rS = [earth.R * Math.cos(lat45), -earth.R * Math.sin(lat45), 0];
  const vSurfS = [wE * rS[2], 0, -wE * rS[0]];
  const vMoveS = [vSurfS[0] + 500 * Math.sin(lat45), vSurfS[1] + 500 * Math.cos(lat45), vSurfS[2]];
  const cS = computeCoriolisState(earth, rS, vMoveS, 1);
  assert.ok(cS.aCor[2] > 0, '45°S moving North must accelerate West (+Z)');
  assert.equal(cS.side, '左偏');
  assert.ok(cS.hemi.includes('南半球'));

  // Equator moving East (-Z) -> upward Eötvös (> 0); moving West (+Z) -> downward (< 0)
  const rEq = [earth.R, 0, 0];
  const vSurfEq = [0, 0, -wE * earth.R];
  const cEqE = computeCoriolisState(earth, rEq, [0, 0, vSurfEq[2] - 800], 1);
  const cEqW = computeCoriolisState(earth, rEq, [0, 0, vSurfEq[2] + 800], 1);
  assert.ok(cEqE.eotvos > 0, 'Moving East on equator must give positive upward Eötvös');
  assert.ok(cEqW.eotvos < 0, 'Moving West on equator must give negative downward Eötvös');
  assert.ok(cEqE.hemi.includes('赤道'));

  // Teaching multiplier scales acceleration linearly without affecting rotBoost
  const cN10 = computeCoriolisState(earth, rN, vMoveN, 10);
  assert.ok(Math.abs(cN10.mag - cN.mag * 10) < 1e-9, '10x teaching mode must scale Coriolis 10x');
  assert.ok(Math.abs(cN10.rotBoost - cN.rotBoost) < 1e-9, 'rotBoost stays physical surface rotation speed');

  // Retrograde body (Venus) flips Northern hemisphere rule to 左偏
  const rV = [venus.R * Math.cos(lat45), venus.R * Math.sin(lat45), 0];
  const wV = 2 * Math.PI / venus.rot;
  const vV = [wV * rV[2] - 500 * Math.sin(lat45), 500 * Math.cos(lat45), -wV * rV[0]];
  const cV = computeCoriolisState(venus, rV, vV, 1);
  assert.equal(cV.retrograde, true);
  assert.equal(cV.side, '左偏');
  assert.ok(cV.hemi.includes('左偏'));

  // scale === 0 disables Coriolis
  const cOff = computeCoriolisState(earth, rN, vMoveN, 0);
  assert.equal(cOff.active, false);
  assert.equal(cOff.mag, 0);

  // Wiring checks
  for (const sym of [
    'COR_CFG', 'computeCoriolisState', 'setCorMode', 'toggleCorVec',
    'refreshSiteCorUI', 'id="corBar"', '物理与教学', 'intro-actions', 'intro-sub-row',
    'computeCoriolisState(b,S.r,S.v,COR_CFG.mode)'
  ]) assert.ok(html.includes(sym), 'Missing Coriolis / UI symbol: ' + sym);
});



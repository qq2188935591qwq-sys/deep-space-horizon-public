
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('three'));
  else root.RocketModel = factory(root.THREE);
})(typeof self !== 'undefined' ? self : this, function (THREE) {
'use strict';
const T = THREE, PI = Math.PI;
const cl = (v, a, b) => v < a ? a : v > b ? b : v;

/* ---------- 程序化贴图（不依赖游戏资源） ---------- */
const TEX = {};
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function foilTex() {
  if (TEX.foil) return TEX.foil;
  return TEX.foil = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#c9ced8'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      x.fillStyle = 'rgba(' + (Math.random() < .5 ? '255,255,255' : '70,78,92') + ',' + (Math.random() * .22) + ')';
      x.fillRect(Math.random() * w, Math.random() * h, Math.random() * 10 + 1, Math.random() * 2 + 1);
    }
  });
}
function spTex() {
  if (TEX.sp) return TEX.sp;
  return TEX.sp = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#17346b'; x.fillRect(0, 0, w, h);
    for (let yy = 4; yy < h; yy += 16) for (let xx = 4; xx < w; xx += 16) {
      x.fillStyle = 'rgba(70,130,210,.55)'; x.fillRect(xx, yy, 12, 12);
      x.strokeStyle = 'rgba(180,210,255,.28)'; x.lineWidth = 1; x.strokeRect(xx + .5, yy + .5, 11, 11);
    }
    x.strokeStyle = 'rgba(220,230,245,.35)'; x.lineWidth = 2;
    for (let i = 0; i <= w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
  });
}
function tkTex(c1, c2) {
  const key = c1 + '|' + c2; if (TEX[key]) return TEX[key];
  return TEX[key] = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = c1; x.fillRect(0, 0, w, h);
    if (c2) {
      x.fillStyle = c2;
      for (let yy = 0; yy < h; yy += 48) x.fillRect(0, yy, w, 10);
    }
    for (let i = 0; i < 500; i++) {
      x.fillStyle = 'rgba(0,0,0,' + (Math.random() * .05) + ')';
      x.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    }
  });
}
function tkBump() {
  if (TEX.bump) return TEX.bump;
  return TEX.bump = canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      const g = 80 + Math.random() * 100 | 0;
      x.fillStyle = 'rgb(' + g + ',' + g + ',' + g + ')';
      x.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    }
  });
}
function chuteTex() {
  if (TEX.chute) return TEX.chute;
  return TEX.chute = canvasTex(1024, 512, (x, w, h) => {
    // SFS 风格伞衣：16 片纵向伞幅（橙白相间），从伞顶到伞裙；加缝线、布纹和裙边
    const n = 16, bw = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = i * bw;
      const orange = i % 2 === 0;
      const g = x.createLinearGradient(x0, 0, x0 + bw, 0);
      if (orange) { g.addColorStop(0, '#d94d18'); g.addColorStop(.32, '#ff7a32'); g.addColorStop(.62, '#ff8a3f'); g.addColorStop(1, '#c84412'); }
      else { g.addColorStop(0, '#cfc8b8'); g.addColorStop(.34, '#fbf6e8'); g.addColorStop(.65, '#f3ecdb'); g.addColorStop(1, '#c9c1b0'); }
      x.fillStyle = g; x.fillRect(x0, 0, bw + .6, h);
      x.fillStyle = orange ? 'rgba(90,28,8,.22)' : 'rgba(95,84,62,.18)';
      x.fillRect(x0, 0, 2.2, h);
      x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(x0 + bw * .28, 0, bw * .16, h);
      x.fillStyle = 'rgba(40,30,20,.16)'; x.fillRect(x0 + bw * .78, 0, 2.0, h);
    }
    // 横向缝合线与布面褶皱
    for (const yy of [h * .16, h * .31, h * .46, h * .61]) {
      x.strokeStyle = 'rgba(62,48,32,.22)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(0, yy); x.lineTo(w, yy); x.stroke();
      x.strokeStyle = 'rgba(255,250,235,.28)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(0, yy + 2); x.lineTo(w, yy + 2); x.stroke();
    }
    for (let i = 0; i < 900; i++) {
      const xx = Math.random() * w, yy = Math.random() * h, len = 6 + Math.random() * 34;
      x.strokeStyle = Math.random() < .5 ? 'rgba(255,255,255,.07)' : 'rgba(40,28,16,.09)';
      x.lineWidth = 1 + Math.random() * 1.2;
      x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + (Math.random() - .5) * 4, yy + len); x.stroke();
    }
    // 裙边（加深）
    const sg = x.createLinearGradient(0, h * .86, 0, h);
    sg.addColorStop(0, 'rgba(30,22,14,0)'); sg.addColorStop(1, 'rgba(30,22,14,.42)');
    x.fillStyle = sg; x.fillRect(0, h * .86, w, h * .14);
    x.fillStyle = 'rgba(238,232,220,.75)'; x.fillRect(0, h * .865, w, 3);
  });
}
function chuteCanopyGeo() {
  if (TEX.chuteCanopyGeo) return TEX.chuteCanopyGeo;
  const geo = new T.SphereGeometry(1, 48, 20, 0, PI * 2, 0, PI / 2);
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
    const rr = Math.hypot(x, z);
    if (rr > 1e-4) {
      const a = Math.atan2(z, x), rim = Math.pow(1 - y, 5);
      const sc = 1 + .075 * Math.cos(12 * a) * rim;
      x *= sc; z *= sc;
    }
    pa.setX(i, x); pa.setZ(i, z);
  }
  pa.needsUpdate = true; geo.computeVertexNormals();
  return TEX.chuteCanopyGeo = geo;
}
function glowTex() {
  if (TEX.glow) return TEX.glow;
  return TEX.glow = canvasTex(128, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(.35, 'rgba(255,210,150,.65)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
}

function nozzleMetalTex(baseHex = '#6c727c', isWhite = false) {
  const key = 'nz_' + baseHex + '_' + (isWhite ? 1 : 0);
  if (TEX[key]) return TEX[key];
  return TEX[key] = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = isWhite ? '#e6e8ec' : baseHex;
    x.fillRect(0, 0, w, h);
    const channels = 128;
    const cw = w / channels;
    for (let i = 0; i < channels; i++) {
      x.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,18,24,0.18)';
      x.fillRect(i * cw, 0, cw * 0.6, h);
    }
    const weldY = [0.22, 0.45, 0.68, 0.88];
    weldY.forEach((wy, idx) => {
      const cy = wy * h, bandH = idx === 0 ? 38 : 24;
      const g = x.createLinearGradient(0, cy - bandH, 0, cy + bandH);
      g.addColorStop(0.0, 'rgba(180,140,60,0)');
      g.addColorStop(0.25, 'rgba(195,145,55,0.28)');
      g.addColorStop(0.45, 'rgba(135,65,130,0.34)');
      g.addColorStop(0.50, 'rgba(40,45,55,0.65)');
      g.addColorStop(0.55, 'rgba(55,95,165,0.36)');
      g.addColorStop(0.75, 'rgba(180,135,65,0.22)');
      g.addColorStop(1.0, 'rgba(180,140,60,0)');
      x.fillStyle = g;
      x.fillRect(0, cy - bandH, w, bandH * 2);
    });
    for (let i = 0; i < 1600; i++) {
      x.fillStyle = Math.random() < 0.5 ? 'rgba(255,245,230,0.05)' : 'rgba(20,24,32,0.08)';
      x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 2 + Math.random() * 14);
    }
  });
}
function nozzleBumpTex() {
  if (TEX.nzBump) return TEX.nzBump;
  return TEX.nzBump = canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
    const channels = 128, cw = w / channels;
    for (let i = 0; i < channels; i++) {
      const g = x.createLinearGradient(i * cw, 0, (i + 1) * cw, 0);
      g.addColorStop(0, '#484848'); g.addColorStop(0.5, '#d8d8d8'); g.addColorStop(1, '#484848');
      x.fillStyle = g; x.fillRect(i * cw, 0, cw, h);
    }
    [0.22, 0.45, 0.68, 0.88].forEach(wy => {
      x.fillStyle = '#efefef'; x.fillRect(0, wy * h - 2, w, 4);
    });
  });
}

const PLUME_VS = `
varying vec2 vUv;
varying vec3 vLocal;
void main(){vUv=uv;vLocal=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const PLUME_FS = `
uniform float uOpacity; uniform float uTm; uniform float uThr; uniform float uSl;
uniform float uVac; uniform float uKind; uniform float uRad; uniform float uLayer;
varying vec2 vUv; varying vec3 vLocal;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
void main(){
 float y=clamp(vUv.y,0.0,1.0);
 float n=noise(vec2(vUv.x*17.0+uTm*2.8,vUv.y*10.0-uTm*5.2));
 float wave=sin(vUv.y*34.0-uTm*13.0)*.055+(n-.5)*.22;
 float edgeCoord=abs(vUv.x-.5)*2.0;
 float edge=pow(max(0.0,1.0-edgeCoord+wave),1.35);
 float taper=mix(1.0,.012,y);
 float turbulence=.42+.58*n;
 float flicker=.76+.24*sin(uTm*31.0+vUv.y*61.0+uLayer*1.7);
 float core=pow(edge,uLayer<.5?1.0:2.4);
 float tail=pow(1.0-y,.34);
 float atmosphericFade=mix(1.0,.72,clamp(uSl,0.0,1.0));
 float alpha=edge*taper*tail*turbulence*flicker*uOpacity*uThr*atmosphericFade;
 vec3 hot=vec3(1.0,1.0,.94); vec3 orange=vec3(1.0,.30,.035);
 vec3 color=mix(orange,hot,clamp(core*2.6,0.0,1.0));
 if(uKind>2.5) color=mix(vec3(.16,.42,.92),vec3(.50,.83,1.0),core);
 if(uKind>3.5) color=mix(vec3(.38,.60,1.0),vec3(.88,.96,1.0),core);
 if(uKind<1.5 && uVac>.5) color=mix(color,vec3(1.0,.72,.34),.22);
 if(uKind>1.5 && uKind<2.5) color=mix(color,vec3(1.0,.72,.22),.24);
 gl_FragColor=vec4(color,alpha);
}`;
const PLUME_GEO = new T.ConeGeometry(1, 1, 48, 12, true);
function isSolidProp(d) { return d && (d.k === 'sb' || !!d.solid); }
function plumeProfile(d) { return (d && (d.prof || d.plume)) || (d && d.k === 'sb' ? 'solid' : 'liq-sl'); }

/* ---------- 以下代码从游戏 index.html 抽出：零件目录 + 建模 ---------- */
const D=[
{id:'pod',nm:'指令舱',k:'pod',r:.7,h:1.2,m:1200,c:'#e9edf2',n:'tb'},
{id:'crewDrag',nm:'乘员穿梭舱',k:'pod',r:.95,h:1.9,m:2200,c:'#f0f3f7',n:'tb'},
{id:'probe',nm:'深空卫星核',k:'pod',r:.45,h:.55,m:180,c:'#d4a23a',n:'tb'},
{id:'roverPod',nm:'探测巡视器仓',k:'pod',r:.85,h:1.3,m:760,c:'#dfb44a',n:'tb'},
{id:'cargoBay',nm:'载荷货舱 M',k:'pod',r:1.25,h:3.6,m:1450,c:'#e6ebf0',n:'tb'},
{id:'telescope',nm:'空间望远镜舱',k:'pod',r:1.1,h:3.0,m:1950,c:'#dce2ea',n:'tb'},
{id:'lab',nm:'空间站实验舱',k:'pod',r:1.25,h:3.4,m:3200,c:'#eef1f5',n:'tb'},
{id:'dockNode',nm:'对接节点舱',k:'pod',r:.9,h:1.5,m:850,c:'#e5e9ef',n:'tb'},
{id:'habRing',nm:'离心居住环',k:'pod',r:1.9,h:2.8,m:5200,c:'#edf1f6',n:'tb'},
{id:'nos',nm:'鼻锥',k:'nos',r:.7,h:1.1,m:80,c:'#d8453a',n:'b'}, {id:'nosOrb',nm:'尖锥整流罩 S',k:'nos',r:.7,h:1.9,m:110,c:'#f2f4f7',n:'b'}, {id:'nosL',nm:'大型鼻锥 L',k:'nos',r:1.25,h:2.0,m:190,c:'#e6ecf2',n:'b'},
{id:'hS',nm:'隔热罩 S',k:'hs',r:.7,h:.2,m:240,c:'#8a6a3c',n:'tb'}, {id:'hM',nm:'隔热罩 M',k:'hs',r:.9,h:.24,m:380,c:'#8a6a3c',n:'tb'}, {id:'hL',nm:'隔热罩 L',k:'hs',r:1.25,h:.3,m:650,c:'#8a6a3c',n:'tb'}, {id:'hX',nm:'隔热罩 XL',k:'hs',r:1.9,h:.38,m:1350,c:'#8a6a3c',n:'tb'}, {id:'hsX2',nm:'重型星舰隔热盾',k:'hs',r:2.25,h:.45,m:1850,c:'#4e3c28',n:'tb'},
{id:'tT',nm:'燃料罐 XS',k:'tk',r:.35,h:.8,c:'#f2f2f2',n:'tb'},
{id:'tS',nm:'燃料罐 S',k:'tk',r:.7,h:1.4,c:'#f2f2f2',n:'tb'},
{id:'tM',nm:'燃料罐 M',k:'tk',r:.9,h:2.5,c:'#f2f2f2',n:'tb'},
{id:'tM2',nm:'加长罐 M+',k:'tk',r:.9,h:5.0,c:'#f4f5f7',n:'tb'},
{id:'tkHex',nm:'六角深空箱 M',k:'tk',r:.9,h:2.8,m:360,f:10800,c:'#d8b254',n:'tb',fx:1},
{id:'tkXenon',nm:'高压氙气储罐',k:'tk',r:.7,h:1.5,m:260,f:4800,c:'#487aa8',n:'tb',fx:1},
{id:'tL',nm:'燃料罐 L',k:'tk',r:1.25,h:4,c:'#f0efe9',n:'tb'},
{id:'tL2',nm:'加长罐 L+',k:'tk',r:1.25,h:7.5,c:'#f2f1eb',n:'tb'},
{id:'tkCryoL',nm:'深冷液氢箱 L',k:'tk',r:1.25,h:4.6,m:440,f:19500,c:'#d97b34',n:'tb',fx:1},
{id:'tX',nm:'燃料罐 XL',k:'tk',r:1.9,h:6,c:'#ede9df',n:'tb'},
{id:'tX2',nm:'超重箱 XXL',k:'tk',r:1.9,h:11.0,c:'#ece8de',n:'tb'},
{id:'tkCryoXL',nm:'深冷重芯级 XL',k:'tk',r:1.9,h:8.8,m:1850,f:96000,c:'#d6722c',n:'tb',fx:1},
{id:'tkSteel',nm:'不锈钢星舰箱',k:'tk',r:1.9,h:7.2,m:2200,f:82000,c:'#c6cdd6',n:'tb',st:1,fx:1},
{id:'tkSph',nm:'球形深空箱',k:'tk',r:1.15,h:2.3,m:420,f:14500,c:'#d49a35',n:'tb',fx:1},
{id:'rT',nm:'侧挂燃料罐',k:'tk',r:.4,h:3,c:'#f2f2f2',n:'r'},
{id:'rTL',nm:'重型侧挂箱',k:'tk',r:.6,h:6.0,c:'#eef0f4',n:'r'},
{id:'tkDrop',nm:'保形副油箱 R',k:'tk',r:.48,h:4.2,m:240,f:4900,c:'#ebeef2',n:'r',fx:1},
{id:'dc',nm:'分离器 M',k:'dc',r:.9,h:.25,m:60,c:'#f0c020',n:'tb'},
{id:'dL',nm:'分离器 L',k:'dc',r:1.25,h:.3,m:110,c:'#f0c020',n:'tb'},
{id:'dcQuad',nm:'重型桁架级间 L',k:'dc',r:1.25,h:.85,m:150,c:'#525a66',n:'tb'},
{id:'dX',nm:'分离器 XL',k:'dc',r:1.9,h:.4,m:220,c:'#f0c020',n:'tb'},
{id:'dcXL2',nm:'超重热分离环',k:'dc',r:1.9,h:1.05,m:340,c:'#5a626e',n:'tb'},
{id:'eT',nm:'微型引擎',k:'en',r:.35,h:.6,m:85,e:[1.8e4,180,310],c:'#59616d',n:'tb'},
{id:'ePuff',nm:'轨道微调推 S',k:'en',r:.7,h:.75,m:140,e:[4.2e4,175,345],c:'#58606c',n:'tb',nb:4},
{id:'eIon',nm:'霍尔离子推',k:'en',r:.45,h:.75,m:220,e:[3.6e4,120,1450],c:'#3f72a8',n:'tb',prof:'ion'},
{id:'eVasimr',nm:'VASIMR 磁等离子推',k:'en',r:.9,h:1.4,m:680,e:[1.25e5,160,2100],c:'#2d689c',n:'tb',prof:'ion'},
{id:'eV',nm:'真空引擎',k:'en',r:.5,h:1.1,m:280,e:[8.5e4,205,365],c:'#59616d',n:'tb'},
{id:'eD',nm:'着陆发动机',k:'en',r:.55,h:1.2,m:240,e:[9.2e4,220,325],c:'#59616d',n:'tb'},
{id:'eA',nm:'旋转引擎',k:'en',r:.7,h:1.3,m:820,e:[2.4e5,260,330],c:'#4d5460',n:'tb'},
{id:'eNuc',nm:'核热引擎',k:'en',r:.85,h:2.2,m:2100,e:[2.8e5,320,820],c:'#4d6678',n:'tb',prof:'nuc'},
{id:'eNucQuad',nm:'四联核热推簇',k:'en',r:1.25,h:2.5,m:4200,e:[8.4e5,340,880],c:'#4b687c',n:'tb',prof:'nuc',nb:4},
{id:'eAer',nm:'气塞引擎',k:'en',r:.95,h:1.35,m:1150,e:[5.8e5,330,360],c:'#424a56',n:'tb'},
{id:'eAeroL',nm:'重型线性气塞簇',k:'en',r:1.25,h:1.7,m:2400,e:[1.75e6,342,378],c:'#3d4450',n:'tb',prof:'liq-vac'},
{id:'eM',nm:'助推引擎',k:'en',r:.9,h:1.5,m:1350,e:[5.2e5,280,322],c:'#4d5460',n:'tb'},
{id:'eL',nm:'主引擎',k:'en',r:1.25,h:2.1,m:3100,e:[2.05e6,295,332],c:'#454b55',n:'tb'},
{id:'eRS25',nm:'RS-25 氢氧主引擎',k:'en',r:1.25,h:2.3,m:3500,e:[2.28e6,366,452],c:'#505866',n:'tb',prof:'liq-vac'},
{id:'eX',nm:'重型引擎簇',k:'en',r:1.9,h:2.6,m:7600,e:[6.0e6,300,338],c:'#3d424b',n:'tb'},
{id:'eRaptor',nm:'猛禽全流量簇',k:'en',r:1.9,h:2.7,m:6800,e:[7.4e6,330,365],c:'#3a414d',n:'tb',nb:3},
{id:'rd',nm:'侧向耦合器',k:'rd',r:.15,h:.5,m:45,c:'#f0c020',n:'r'},
{id:'rdL',nm:'重型液压分离架',k:'rd',r:.2,h:1.1,m:85,c:'#f0b020',n:'r'},
{id:'sb',nm:'固体助推',k:'sb',r:.4,h:5,m:420,f:6200,e:[3.6e5,220,262],c:'#e8e8e8',n:'r',fuel:'solid'},
{id:'sB',nm:'大型固体助推',k:'sb',r:.6,h:8,m:850,f:15500,e:[8.8e5,225,268],c:'#e8e8e8',n:'r',fuel:'solid'},
{id:'sbFive',nm:'五段式重型固推',k:'sb',r:.72,h:10.5,m:1250,f:26000,e:[1.55e6,238,274],c:'#f1f2ee',n:'r',fuel:'solid'},
{id:'sXL',nm:'超重固体 SRB',k:'sb',r:.85,h:11.5,m:1500,f:34000,e:[2.1e6,232,272],c:'#ecebe6',n:'r',fuel:'solid'},
{id:'srM',nm:'固体芯级 M',k:'sb',r:.9,h:3.6,m:700,f:14500,e:[7.2e5,235,275],c:'#eceae4',n:'tb',fuel:'solid'},
{id:'srL',nm:'固体芯级 L',k:'sb',r:1.25,h:5.4,m:1650,f:36000,e:[1.95e6,240,282],c:'#eceae4',n:'tb',fuel:'solid'},
{id:'srXL_c',nm:'巨型固体芯级 XL',k:'sb',r:1.9,h:7.5,m:3400,f:84000,e:[4.6e6,245,286],c:'#ecebe6',n:'tb',fuel:'solid'},
{id:'lg',nm:'着陆支架',k:'lg',r:.15,h:1.3,m:55,c:'#9aa1ab',n:'r'},
{id:'lgL',nm:'重型着陆支架',k:'lg',r:.2,h:2.2,m:160,c:'#9aa1ab',n:'r'},
{id:'lgHeavy',nm:'折叠重型着陆腿',k:'lg',r:.25,h:2.6,m:240,c:'#363c46',n:'r'},
{id:'rvWheel',nm:'独立转向驱动轮',k:'whl',r:.26,h:.68,m:48,c:'#2c323b',n:'r',wDrop:.38,wRad:.28},
{id:'rvBogie',nm:'六轮摇臂悬架',k:'whl',r:.32,h:.90,m:135,c:'#323842',n:'r',wDrop:.46,wRad:.28},
{id:'rvWheelL',nm:'重型探测大轮',k:'whl',r:.38,h:1.05,m:98,c:'#363c46',n:'r',wDrop:.54,wRad:.40},
{id:'sp',nm:'太阳能板',k:'sp',r:.06,h:1.2,m:25,c:'#1f3a7a',n:'r'},
{id:'spL',nm:'大型太阳翼',k:'sp',r:.08,h:2.2,m:70,c:'#1b3678',n:'r'},
{id:'spMega',nm:'巨型展开太阳翼',k:'sp',r:.1,h:2.8,m:150,c:'#17326e',n:'r'},
{id:'radPanel',nm:'热控散热翼',k:'sp',r:.08,h:1.8,m:55,c:'#dde3ec',n:'r'},
{id:'dishDeep',nm:'深空高增益天线',k:'sp',r:.22,h:1.2,m:65,c:'#e6ebf2',n:'r'},
{id:'rc',nm:'RCS 喷口',k:'rc',r:.12,h:.3,m:15,c:'#b8bec8',n:'r'},
{id:'gridFin',nm:'钛合金格栅舵',k:'rc',r:.22,h:.9,m:65,c:'#7d8590',n:'r'},
{id:'rw',nm:'反作用轮',k:'rw',r:.9,h:.3,m:110,c:'#8f98a6',n:'tb'},
{id:'sasBox',nm:'航电飞行控制环',k:'rw',r:.9,h:.4,m:140,c:'#3a4b63',n:'tb'},
{id:'rwL',nm:'大型反作用轮',k:'rw',r:1.25,h:.36,m:220,c:'#7b8594',n:'tb'},
{id:'rwX',nm:'重型动量轮组',k:'rw',r:1.9,h:.42,m:420,c:'#707a88',n:'tb'},
{id:'pc',nm:'降落伞',k:'pc',r:.35,h:.5,m:110,a:1600,vm:440,ha:12000,c:'#d9d9d9',n:'b'},
{id:'pcD',nm:'减速伞',k:'pc',r:.3,h:.4,m:55,a:420,vm:880,ha:22000,c:'#f2f2f2',n:'b'},
{id:'pcM',nm:'主降落伞',k:'pc',r:.45,h:.6,m:200,a:2400,vm:460,ha:12000,c:'#e8e0d0',n:'b'},
{id:'pcL',nm:'大型货运伞',k:'pc',r:.7,h:.9,m:480,a:5200,vm:420,ha:13000,c:'#e8e0d0',n:'b'},
{id:'pcR',nm:'侧挂降落伞',k:'pc',r:.3,h:.5,m:85,a:1100,vm:520,ha:15000,c:'#d9d9d9',n:'r'},
{id:'pcQuad',nm:'四联重型伞包',k:'pc',r:.42,h:.75,m:320,a:6400,vm:480,ha:14000,c:'#e87a30',n:'r'},
{id:'fM',nm:'整流罩 M',k:'nos',r:.9,h:3.2,m:160,c:'#f2f2f2',n:'b'},
{id:'fL',nm:'整流罩 L',k:'nos',r:1.25,h:5,m:280,c:'#f2f2f2',n:'b'},
{id:'fX',nm:'巨型整流罩 XL',k:'nos',r:1.9,h:6.5,m:540,c:'#eef0f4',n:'b'},
{id:'f5',nm:'F9 载荷整流罩 5.2 m（SFS）',k:'nos',r:2.6,h:13.1,m:1900,c:'#f2f4f8',n:'b'},
{id:'isF',nm:'F9 级间罩 3.7 m（SFS）',k:'nos',r:1.86,h:4.7,m:520,c:'#2b3038',n:'b'},
{id:'lm',nm:'登陆舱',k:'pod',r:1,h:1.8,m:1650,c:'#d9c27a',n:'tb'},
{id:'nsC',nm:'新谢泼德 乘员舱',k:'pod',r:1.3,h:2.6,m:3200,c:'#f2f2f2',n:'tb',hid:1,fx:1},{id:'nsT',nm:'新谢泼德 箱体',k:'tk',r:1.88,h:15,m:9500,f:42000,c:'#f2f2f2',n:'tb',hid:1,fx:1},{id:'be3',nm:'BE-3',k:'en',r:1,h:2,m:1000,e:[8.5e5,380,455],c:'#4a4f58',n:'tb',hid:1,fx:1}];
const RP=(id,nm,k,r,h,m,f,e,c,n,x)=>Object.assign({id,nm,k,r,h,m,f,e,c,n,hid:1,fx:1},x||{});
D.push(RP('elP','Electron 载荷','pod',.6,2.4,250,0,0,'#f2f2f2','tb'),RP('elT2','Electron 二级箱','tk',.6,3.6,220,3800,0,'#1b1d22','tb',{s:'#fff'}),RP('rutV','卢瑟福真空','en',.35,.7,40,0,[2.58e4,200,343],'#4a4f58','tb'),RP('dcE','Electron 级间','dc',.6,.5,60,0,0,'#2a2d33','tb'),RP('elT1','Electron 一级箱','tk',.6,11.2,850,14500,0,'#1b1d22','tb',{s:'#fff'}),RP('rut9','卢瑟福×9','en',.6,1.1,315,0,[3.0e5,311,343],'#4a4f58','tb',{nb:9}),
RP('drg','载人龙飞船','pod',2,5.5,8500,0,0,'#f2f2f2','tb'),RP('f9T2','F9 二级箱','tk',1.83,12.4,3600,135000,0,'#f4f4f4','tb',{s:'#111'}),RP('mvac','梅林真空','en',1.1,2.8,500,0,[9.34e5,200,348],'#4a4f58','tb'),RP('dcF','F9 级间段','dc',1.83,1.2,1400,0,0,'#d9dce2','tb'),RP('f9T1','F9 一级箱','tk',1.83,38,19500,485000,0,'#f4f4f4','tb',{s:'#111'}),RP('m9','梅林×9','en',1.83,2.3,4500,0,[9.0e6,282,311],'#4a4f58','tb',{nb:9}),
RP('soyP','联盟号飞船','pod',1.1,3.6,6500,0,0,'#d8d6cc','tb'),RP('soyT3','联盟三级箱','tk',1.3,6.7,2100,34000,0,'#d9d6c9','tb',{s:'#2a3a5a'}),RP('rd110','RD-0110','en',1.1,1.8,450,0,[2.98e5,200,326],'#4a4f58','tb',{nb:4}),RP('dcS','联盟级间','dc',1.3,1,900,0,0,'#cfcabb','tb'),RP('soyC','联盟芯级箱','tk',1.5,27,4200,125000,0,'#c9c6b8','tb',{s:'#8a2a1a'}),RP('rd108','RD-108A','en',1.5,2,1300,0,[1.15e6,255,320],'#4a4f58','tb',{nb:4}),RP('soyB','联盟捆绑助推','sb',.95,19.6,3400,52000,[1.12e6,263,310],'#c9c6b8','r',{fuel:'liquid'}),
RP('les','逃逸塔','nos',.55,10,3200,0,0,'#f2f2f2','b'),RP('cm','阿波罗指令舱','pod',1.95,3.2,5400,0,0,'#d8d8d8','tb'),RP('sm','阿波罗服务舱','tk',1.95,7.5,4200,28000,0,'#d8d8d8','tb',{s:'#555'}),RP('aj10','AJ10 发动机','en',.6,3,300,0,[9.1e4,200,324],'#4a4f58','tb'),RP('sla','登月舱适配器','dc',3.3,5,1600,0,0,'#e8e8e8','tb'),RP('s4b','S-IVB 三级箱','tk',3.3,17.8,8500,145000,0,'#f2f2f2','tb',{s:'#111'}),RP('j2','J-2','en',1.2,3.4,1500,0,[1.033e6,300,421],'#4a4f58','tb'),RP('is2','S-II 级间','dc',5,3,3600,0,0,'#e8e8e8','tb'),RP('s2','S-II 二级箱','tk',5.05,24.9,26000,540000,0,'#f2f2f2','tb',{s:'#111'}),RP('j25','J-2×5','en',5,3.4,7500,0,[5.17e6,300,421],'#4a4f58','tb',{nb:5}),RP('is1','S-IC 级间','dc',5.05,3,3600,0,0,'#e8e8e8','tb'),RP('s1','S-IC 一级箱','tk',5.05,33,82000,2450000,0,'#f2f2f2','tb',{s:'#111'}),RP('f1','F-1×5','en',5.05,5.5,40000,0,[4.75e7,263,304],'#4a4f58','tb',{nb:5}),
RP('ssShip','星舰飞船 Starship','pod',2.25,18,22000,0,0,'#c6ccd4','tb'),RP('ssTank','星舰储箱','tk',2.25,22,18000,580000,0,'#c4cad2','tb',{s:'#1b2028',st:1}),RP('rapV','猛禽×6（真空/海平面）','en',2.2,3.2,6500,0,[1.15e7,330,382],'#3e4550','tb',{nb:6}),RP('dcSH','热分离环','dc',2.25,1.4,2400,0,0,'#6d7480','tb'),RP('shT','超重助推 Super Heavy','tk',2.25,42,46000,1950000,0,'#c4cad2','tb',{s:'#1b2028',st:1}),RP('rap33','猛禽×33','en',2.25,3.4,26000,0,[4.8e7,327,350],'#353b45','tb',{nb:9}),
RP('czF','长征五号整流罩','nos',2.5,12.2,1600,0,0,'#f2f4f8','b'),RP('czP','深空探月载荷','pod',2.5,3.2,4200,0,0,'#e8ecf2','tb'),RP('czT2','长五芯二级氢氧箱','tk',2.5,11,3600,68000,0,'#f3f4f6','tb',{s:'#1e4ca1'}),RP('yf75','YF-75D×2','en',1.8,2.6,1100,0,[1.8e6,310,442],'#4a5260','tb',{nb:2}),RP('dcCZ','长五级间段','dc',2.5,1.6,1400,0,0,'#dfe4ec','tb'),RP('czT1','长五芯一级箱','tk',2.5,24,9500,260000,0,'#f3f4f6','tb',{s:'#c8281e'}),RP('yf77','YF-77×2','en',2.4,2.8,2800,0,[4.2e6,330,430],'#424854','tb',{nb:2}),RP('czB','3.35m 液体助推','sb',1.35,21,3800,140000,[2.65e6,305,335],'#f2f3f5','r',{fuel:'liquid'}));
D.push(
{id:'adS',nm:'变径连接环 S',k:'st',r:.9,h:.55,m:35,c:'#66707c',n:'tb',topR:.7,bottomR:.9},
{id:'adM',nm:'变径连接环 M',k:'st',r:1.25,h:.7,m:55,c:'#66707c',n:'tb',topR:.9,bottomR:1.25},
{id:'adL',nm:'变径连接环 L',k:'st',r:1.9,h:.9,m:95,c:'#66707c',n:'tb',topR:1.25,bottomR:1.9},
{id:'adXL',nm:'变径连接环 XL',k:'st',r:2.5,h:1.05,m:150,c:'#66707c',n:'tb',topR:1.9,bottomR:2.5},
{id:'espa',nm:'多星分配器 ESPA',k:'st',r:1.25,h:.55,m:210,c:'#3f4753',n:'tb',topR:.9,bottomR:1.25},
{id:'truss',nm:'开放桁架段 M',k:'st',r:1.25,h:3.2,m:140,c:'#5b6470',n:'tb'},
{id:'dockActive',nm:'主动对接口',k:'st',r:.9,h:.62,m:85,c:'#aeb7c2',n:'tb'},
{id:'dockPassive',nm:'被动对接口',k:'st',r:.9,h:.36,m:55,c:'#aeb7c2',n:'tb'},
{id:'pafS',nm:'载荷适配器 PAF S',k:'dc',r:.9,h:.5,m:45,c:'#7b8490',n:'tb',topR:.45,bottomR:.7},
{id:'pafM',nm:'载荷适配器 PAF M',k:'dc',r:1.25,h:.65,m:80,c:'#7b8490',n:'tb',topR:.9,bottomR:1.25},
{id:'pafL',nm:'载荷适配器 PAF L',k:'dc',r:1.9,h:.85,m:140,c:'#7b8490',n:'tb',topR:1.2,bottomR:1.9},
{id:'rtg',nm:'放射性同位素电源',k:'pw',r:.32,h:1,m:48,c:'#3a3f47',n:'r',mountR:0.02},
{id:'battery',nm:'锂离子电池组',k:'pw',r:.26,h:.75,m:32,c:'#59616b',n:'r',mountR:0.02},
{id:'magBoom',nm:'磁强计探杆',k:'sci',r:.22,h:.6,m:26,c:'#c9ced6',n:'r',mountR:0.02},
{id:'specCam',nm:'多光谱相机舱',k:'sci',r:.75,h:1.6,m:380,c:'#d7dde5',n:'tb',topR:.45,bottomR:.9},
{id:'drillArm',nm:'钻探取样臂',k:'sci',r:.28,h:1,m:68,c:'#c8cdd4',n:'r',mountR:0.03},
{id:'airlock',nm:'气闸舱',k:'pod',r:1.25,h:3.2,m:2600,c:'#eef1f5',n:'tb'},
{id:'beamHab',nm:'充气式居住舱',k:'pod',r:1.25,h:3.4,m:1900,c:'#e8e6dc',n:'tb'},
{id:'airbag',nm:'着陆缓冲气囊',k:'lg',r:.55,h:1.35,m:85,c:'#e8a13a',n:'r',mountR:0.03},
{id:'inflatableDecel',nm:'充气式减速罩',k:'hs',r:1.25,h:1.15,m:390,c:'#a8502c',n:'tb'},
{id:'sepMotor',nm:'分离小火箭',k:'rc',r:.16,h:.42,m:12,c:'#7c8590',n:'r',mountR:0.02},
{id:'ullageMotor',nm:'沉底小火箭',k:'rc',r:.14,h:.5,m:15,c:'#7c8590',n:'r',mountR:0.02},
{id:'coldGas',nm:'冷气推进组',k:'rc',r:.2,h:.55,m:18,c:'#96a0ac',n:'r',mountR:0.02},
{id:'star48',nm:'STAR 48 固体末级',k:'en',r:.7,h:2.4,m:220,f:1800,e:[6.6e4,250,286],c:'#8d949e',n:'tb',solid:1,prof:'solid',fuel:'solid'});
const DM={};D.forEach(d=>{DM[d.id]=d;if(d.k==='tk'&&!d.fx){const v=PI*d.r*d.r*d.h;d.f=v*1350;d.m=v*65}});
function brushed(){const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#c4c9d2';x.fillRect(0,0,256,256);for(let i=0;i<2400;i++){x.fillStyle='rgba('+(Math.random()<.5?'255,255,255':'42,48,62')+','+Math.random()*.16+')';x.fillRect(Math.random()*256,Math.random()*256,Math.random()*96+12,1)}for(let y=32;y<256;y+=64){x.fillStyle='rgba(30,34,44,.22)';x.fillRect(0,y,256,1);x.fillStyle='rgba(255,255,255,.16)';x.fillRect(0,y+1,256,1)}x.fillStyle='rgba(32,36,48,.68)';x.fillRect(0,0,256,3);x.fillRect(0,253,256,3);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t}
const BM=brushed(),mat=(c,m,r,map)=>new T.MeshStandardMaterial({color:c,metalness:m,roughness:r,map:map||null}),XMC={},XM=(k,c,m,r,map,ex)=>{if(XMC[k])return XMC[k];const o=new T.MeshStandardMaterial(Object.assign({color:c,metalness:m,roughness:r,map:map||null},ex||{}));o.userData._keep=1;return XMC[k]=o};
const XGC={},XG=(k,fn)=>{if(XGC[k])return XGC[k];const g=fn();g.userData._keep=1;return XGC[k]=g};
function mergeGeoList(list){if(!list.length)return null;if(list.length===1)return list[0];const ni=list.map(g=>g.index?g.toNonIndexed():g);let tot=0;for(let i=0;i<ni.length;i++)tot+=ni[i].attributes.position.count;const pos=new Float32Array(tot*3),nrm=new Float32Array(tot*3),uv=new Float32Array(tot*2);let off=0;for(let i=0;i<ni.length;i++){const g=ni[i],p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,c=p.count;pos.set(p.array,off*3);if(n)nrm.set(n.array,off*3);if(u)uv.set(u.array,off*2);off+=c;if(g!==list[i])g.dispose();else if(!(g.userData&&g.userData._keep))g.dispose()}const out=new T.BufferGeometry();out.setAttribute('position',new T.BufferAttribute(pos,3));out.setAttribute('normal',new T.BufferAttribute(nrm,3));out.setAttribute('uv',new T.BufferAttribute(uv,2));return out}

/* ---------- REALISTIC PROCEDURAL MODEL CORE v2 ----------
 * Keeps the public part catalogue/API, but replaces the old primitive-only
 * renderer with engineering-oriented shells, domes, welds, flanges, plumbing,
 * engine bells, avionics, thermal protection and deployable hardware.
 */
const REAL_TEX = {};
function realTexture(key, size, painter) {
  if (REAL_TEX[key]) return REAL_TEX[key];
  return REAL_TEX[key] = canvasTex(size, size, painter);
}
function paintTexture(hex, pattern) {
  const key = 'paint_' + hex + '_' + (pattern || 'fine');
  return realTexture(key, 1024, (ctx, w, h) => {
    ctx.fillStyle = hex; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(255,255,255,.10)');
    g.addColorStop(.48, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,.13)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const a = Math.random() * .055;
      ctx.fillStyle = Math.random() > .5 ? `rgba(255,255,255,${a})` : `rgba(12,18,28,${a})`;
      const x = Math.random() * w, y = Math.random() * h;
      ctx.fillRect(x, y, pattern === 'steel' ? 18 + Math.random() * 90 : 1 + Math.random() * 5, 1);
    }
    for (let y = 64; y < h; y += 256) {
      ctx.fillStyle = 'rgba(15,20,28,.08)'; ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(0, y + 2, w, 1);
    }
  });
}
function tileTexture() {
  return realTexture('thermal_tile_1024', 1024, (ctx, w, h) => {
    ctx.fillStyle = '#17191d'; ctx.fillRect(0, 0, w, h);
    const s = 32;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
      const v = 18 + Math.random() * 18;
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
      ctx.strokeStyle = 'rgba(120,130,145,.30)'; ctx.lineWidth = 1;
      ctx.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3);
      ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(x + 3, y + 3, s - 6, 1);
    }
  });
}
function solarTexture() {
  return realTexture('solar_pv_1024', 1024, (ctx, w, h) => {
    ctx.fillStyle = '#071b42'; ctx.fillRect(0, 0, w, h);
    const cols = 8, rows = 16, cw = w / cols, ch = h / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const px = x * cw, py = y * ch;
      const grad = ctx.createLinearGradient(px, py, px + cw, py + ch);
      grad.addColorStop(0, '#204c91'); grad.addColorStop(.5, '#102e67'); grad.addColorStop(1, '#071b42');
      ctx.fillStyle = grad; ctx.fillRect(px + 2, py + 2, cw - 4, ch - 4);
      ctx.strokeStyle = 'rgba(130,185,255,.62)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 2, py + 2, cw - 4, ch - 4);
      ctx.strokeStyle = 'rgba(210,230,255,.18)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px + cw / 2, py + 3); ctx.lineTo(px + cw / 2, py + ch - 3); ctx.stroke();
    }
  });
}
const RM = (key, color, metalness = .42, roughness = .34, map = null, extra = null) =>
  XM('real_' + key, color, metalness, roughness, map, Object.assign({ envMapIntensity: 1.15 }, extra || {}));
const R = {
  steel: () => RM('stainless', '#aeb7c2', .82, .27, paintTexture('#aeb7c2', 'steel'), { bumpMap: tkBump(), bumpScale: .012 }),
  aluminum: () => RM('aluminium', '#aeb6c1', .78, .30, BM),
  white: () => RM('white_coating', '#e9edf2', .28, .32, paintTexture('#e9edf2')),
  grey: () => RM('spacecraft_grey', '#c8ced7', .42, .38, paintTexture('#c8ced7')),
  dark: () => RM('graphite', '#242a33', .38, .46, paintTexture('#242a33')),
  black: () => RM('carbon_black', '#10151d', .18, .74, paintTexture('#10151d')),
  gold: () => RM('gold_alloy', '#b78a42', .84, .28, BM),
  copper: () => RM('copper_alloy', '#a85f3d', .88, .26, BM),
  insulation: () => RM('multi_layer_insulation', '#cbd0d8', .22, .68, foilTex(), { bumpMap: tkBump(), bumpScale: .025 }),
  tile: () => RM('thermal_tile', '#34383e', .08, .92, tileTexture(), { bumpMap: tkBump(), bumpScale: .035 }),
  blue: () => RM('pv_cell', '#123a78', .72, .23, solarTexture(), { emissive: '#07152c', emissiveIntensity: .12 }),
  glass: () => {
    const key = 'real_glass';
    if (XMC[key]) return XMC[key];
    const m = new T.MeshPhysicalMaterial({ color: '#142c48', metalness: .32, roughness: .12, clearcoat: .9, clearcoatRoughness: .08, transparent: false });
    m.userData._keep = 1; XMC[key] = m; return m;
  },
  emissive: () => RM('instrument_glow', '#7ac9ff', .25, .2, null, { emissive: '#268bd4', emissiveIntensity: 1.25 })
};
function makePartMesh(parent, geo, material, x = 0, y = 0, z = 0, cast = true) {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true;
  parent.add(m); return m;
}
function cylGeo(rt, rb, h, radial = 64, heightSeg = 6, open = false) {
  return new T.CylinderGeometry(rt, rb, h, radial, heightSeg, open);
}
function addCylinder(parent, rt, rb, h, material, x = 0, y = 0, z = 0, radial = 64, open = false) {
  return makePartMesh(parent, cylGeo(rt, rb, h, radial, Math.max(1, Math.ceil(h * 3)), open), material, x, y, z);
}
function addBox(parent, w, h, d, material, x = 0, y = 0, z = 0) {
  return makePartMesh(parent, new T.BoxGeometry(w, h, d), material, x, y, z);
}
function addSphere(parent, rx, ry, rz, material, x = 0, y = 0, z = 0, ws = 32, hs = 20) {
  const m = makePartMesh(parent, new T.SphereGeometry(1, ws, hs), material, x, y, z);
  m.scale.set(rx, ry, rz); return m;
}
function addRing(parent, radius, tube, y, material, segs = 96) {
  const m = makePartMesh(parent, new T.TorusGeometry(Math.max(.001, radius), Math.max(.002, tube), 10, segs), material, 0, y, 0);
  m.rotation.x = PI / 2; return m;
}
function addTube(parent, points, radius, material, segments = 36, radial = 8) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(p[0], p[1], p[2])));
  return makePartMesh(parent, new T.TubeGeometry(curve, segments, radius, radial, false), material);
}
function addStrut(parent, a, b, radius, material, radial = 10) {
  const va = new T.Vector3(a[0], a[1], a[2]), vb = new T.Vector3(b[0], b[1], b[2]);
  const delta = new T.Vector3().subVectors(vb, va), len = delta.length();
  const geo = new T.CylinderGeometry(radius, radius, len, radial, 1, false);
  const m = makePartMesh(parent, geo, material, (va.x + vb.x) * .5, (va.y + vb.y) * .5, (va.z + vb.z) * .5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()); return m;
}
function addBoltRing(parent, radius, y, count, size, material) {
  const geo = new T.CylinderGeometry(size, size, Math.max(.012, size * .42), 8, 1, false);
  const mesh = new T.InstancedMesh(geo, material, count);
  const dummy = new T.Object3D(), up = new T.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const a = i * PI * 2 / count, nx = Math.cos(a), nz = Math.sin(a);
    dummy.position.set(nx * (radius + size * .20), y, nz * (radius + size * .20));
    dummy.quaternion.setFromUnitVectors(up, new T.Vector3(nx, 0, nz));
    dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function addLongSeams(parent, radius, height, count, material, thickness = .012) {
  const geo = new T.CylinderGeometry(thickness, thickness, height, 6, 1, false);
  const mesh = new T.InstancedMesh(geo, material, count), dummy = new T.Object3D();
  for (let i = 0; i < count; i++) {
    const a = i * PI * 2 / count;
    dummy.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    dummy.rotation.set(0, -a, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; parent.add(mesh); return mesh;
}
function addRadialPanels(parent, radius, y, count, w, h, material) {
  const geo = new T.BoxGeometry(w, h, .018), mesh = new T.InstancedMesh(geo, material, count), dummy = new T.Object3D();
  for (let i = 0; i < count; i++) {
    const a = i * PI * 2 / count;
    dummy.position.set(Math.cos(a) * (radius + .012), y, Math.sin(a) * (radius + .012));
    dummy.rotation.set(0, -a, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; parent.add(mesh); return mesh;
}
function addWheelHubBolts(parent, width, radius, count, size, material) {
  const geo = new T.CylinderGeometry(size, size, Math.max(.012, size * .42), 8, 1, false);
  const mesh = new T.InstancedMesh(geo, material, count * 2), dummy = new T.Object3D();
  const up = new T.Vector3(0, 1, 0); let index = 0;
  for (const side of [-1, 1]) for (let i = 0; i < count; i++) {
    const a = i * PI * 2 / count;
    dummy.position.set(side * (width * .58), Math.cos(a) * radius, Math.sin(a) * radius);
    dummy.quaternion.setFromUnitVectors(up, new T.Vector3(side, 0, 0));
    dummy.updateMatrix(); mesh.setMatrixAt(index++, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; parent.add(mesh); return mesh;
}
function lathe(parent, profile, material, x = 0, y = 0, z = 0, segments = 96, name = '') {
  const geo = new T.LatheGeometry(profile.map(p => new T.Vector2(p[0], p[1])), segments);
  const m = makePartMesh(parent, geo, material, x, y, z); if (name) m.name = name; return m;
}
function tankProfile(radius, height, domeRatio = .085) {
  const cap = Math.min(radius * .48, height * domeRatio);
  const land = Math.min(.035, cap * .22);
  const p = [[.006, -height / 2], [radius * .62, -height / 2], [radius * .84, -height / 2 + cap * .10],
    [radius * .96, -height / 2 + cap * .34], [radius, -height / 2 + cap],
    [radius, height / 2 - cap], [radius * .96, height / 2 - cap * .34],
    [radius * .84, height / 2 - cap * .10], [radius * .62, height / 2], [.006, height / 2]];
  // Keep a distinct short cylindrical barrel; the compact ellipsoidal heads no longer consume the tank length.
  p.splice(5, 0, [radius, height / 2 - cap - land]);
  return p;
}
function addTankDetails(g, d, material, radius, height) {
  const dark = R.dark(), steel = R.aluminum(), bright = R.white();
  const endBand = Math.min(.12, height * .045), yLo = -height / 2 + Math.min(radius * .68, height * .16), yHi = -yLo;
  addRing(g, radius * 1.004, .022, -height / 2 + endBand, steel);
  addRing(g, radius * 1.004, .022, height / 2 - endBand, steel);
  addRing(g, radius * 1.006, .012, -height / 2 + endBand * 1.8, dark);
  addRing(g, radius * 1.006, .012, height / 2 - endBand * 1.8, dark);
  const weldCount = Math.max(2, Math.min(14, Math.floor(height / 1.15)));
  for (let i = 1; i < weldCount; i++) {
    const y = -height / 2 + (height * i / weldCount);
    if (Math.abs(y) < height / 2 - endBand * 1.3) addRing(g, radius * 1.001, .006, y, dark, 80);
  }
  if (height > 2.6) {
    const bands = Math.min(7, Math.max(2, Math.floor(height / 2.7)));
    for (let i = 1; i <= bands; i++) {
      const y = yLo + (yHi - yLo) * i / (bands + 1);
      addBoltRing(g, radius * 1.006, y, Math.max(20, Math.round(radius * 42)), .014 * Math.max(.7, radius), steel);
    }
    addLongSeams(g, radius * 1.002, height * .68, d.st ? 16 : 8, d.st ? steel : bright, .009 * Math.max(.7, radius));
  }
  // Top service fittings and pressurisation plumbing.
  const portY = height / 2 - Math.min(radius * .18, height * .08);
  addCylinder(g, radius * .12, radius * .14, Math.max(.07, radius * .10), steel, radius * .54, portY, 0, 24);
  addRing(g, radius * .13, .018, portY + radius * .055, dark, 40).position.x = radius * .54;
  addCylinder(g, radius * .045, radius * .05, radius * .24, dark, -radius * .48, height * .12, radius * .80, 12);
  addRing(g, radius * .052, .012, height * .12, steel, 24).position.x = -radius * .48;
  // Small access plate, attachment shoes and lifting lugs.
  const plate = addBox(g, radius * .34, radius * .22, .045, steel, radius * .78, 0, 0);
  plate.rotation.y = PI / 2;
  const label = addBox(g, radius * .22, radius * .085, .012, dark, radius * .81, radius * .035, 0);
  label.rotation.y = PI / 2;
  for (const s of [-1, 1]) {
    const lug = addBox(g, radius * .18, radius * .08, radius * .06, steel, s * radius * .72, height * .39, 0);
    lug.rotation.z = s * -.18;
  }
  if (height > 4) {
    // Two protected propellant feed lines running down the outside skin.
    for (const side of [-1, 1]) {
      const a = side * .72;
      addTube(g, [
        [Math.cos(a) * radius * 1.025, height * .40, Math.sin(a) * radius * 1.025],
        [Math.cos(a) * radius * 1.045, height * .22, Math.sin(a) * radius * 1.045],
        [Math.cos(a) * radius * 1.045, -height * .18, Math.sin(a) * radius * 1.045],
        [Math.cos(a) * radius * 1.02, -height * .42, Math.sin(a) * radius * 1.02]
      ], Math.max(.018, radius * .018), steel, 42, 8);
      for (const yy of [-height * .3, 0, height * .3]) addRadialPanels(g, radius * 1.018, yy, 1, radius * .10, radius * .12, dark);
    }
  }
}
function addThermalTiles(parent, radius, yMin, yMax, rows, cols, size, material) {
  const count = rows * cols, geo = new T.BoxGeometry(size * .88, size, .018);
  const mesh = new T.InstancedMesh(geo, material, count), dummy = new T.Object3D(); let n = 0;
  for (let row = 0; row < rows; row++) {
    const y = yMin + (yMax - yMin) * (row + .5) / rows;
    for (let col = 0; col < cols; col++) {
      const a = (col + (row % 2) * .5) * PI * 2 / cols;
      dummy.position.set(Math.cos(a) * (radius + .018), y, Math.sin(a) * (radius + .018));
      dummy.rotation.set(0, -a, 0); dummy.updateMatrix(); mesh.setMatrixAt(n++, dummy.matrix);
    }
  }
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function makePlume(parent, y, scale, profile) {
  const type = profile === 'ion' ? 3 : profile === 'nuc' ? 4 : profile === 'solid' ? 2 : profile === 'liq-vac' ? 1 : 0;
  const shared = { uTm:{value:0}, uThr:{value:0}, uSl:{value:1}, uVac:{value:0}, uKind:{value:type} };
  const plume = new T.Group(); plume.name = 'pl'; plume.userData.effectType = 'engine-plume';
  const length = scale * (type===3?12.5:type===4?20.0:type===1?32.0:type===2?27.0:25.0);
  const cone=PLUME_GEO.clone(); cone.rotateX(Math.PI);
  const addLayer=(name,radius,len,opacity,layerIndex)=>{
    const mat=new T.ShaderMaterial({uniforms:{uTm:shared.uTm,uThr:shared.uThr,uSl:shared.uSl,uVac:shared.uVac,uKind:shared.uKind,uRad:{value:radius},uOpacity:{value:opacity},uLayer:{value:layerIndex}},vertexShader:PLUME_VS,fragmentShader:PLUME_FS,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
    const mesh=new T.Mesh(cone,mat); mesh.name=name; mesh.scale.set(scale*radius,len,scale*radius); mesh.position.y=-len*.5; mesh.frustumCulled=false; plume.add(mesh); return mesh;
  };
  addLayer('plume-outer',type===3?.48:1.85,length,type===3?.48:.52,0);
  addLayer('plume-mid',type===3?.30:1.18,length*.90,.72,1);
  addLayer('plume-core',type===3?.15:.62,length*.68,1.0,2);
  const glow=new T.Sprite(new T.SpriteMaterial({map:glowTex(),color:type===3?0x64bfff:0xffa04a,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:0}));
  glow.name='plume-nozzle-glow'; glow.scale.set(scale*4.2,scale*4.2,1); glow.position.y=-scale*.25; plume.add(glow);
  plume.position.y=y; plume.visible=true; plume.userData={L:length,u:shared,prof:profile||'liq-sl',baseK:scale,glow}; parent.add(plume); return plume;
}
function makeGroundEffect(parent, scale) {
  const group=new T.Group(); group.name='engine-ground-effect'; group.visible=false;
  const ring=new T.Mesh(new T.RingGeometry(scale*.45,scale*1.2,64),new T.MeshBasicMaterial({color:0xffc58b,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
  ring.rotation.x=-Math.PI/2; ring.position.y=.012; group.add(ring);
  const inner=new T.Mesh(new T.CircleGeometry(scale*.72,48),new T.MeshBasicMaterial({color:0xffa96b,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
  inner.rotation.x=-Math.PI/2; inner.position.y=.008; group.add(inner);
  const dust=[];
  for(let i=0;i<12;i++){const sprite=new T.Sprite(new T.SpriteMaterial({map:glowTex(),color:i%3===0?0xd8c4a7:0x9d8a78,transparent:true,opacity:0,depthWrite:false}));sprite.scale.set(scale*.55,scale*.55,1);const a=i*PI*2/12;sprite.position.set(Math.cos(a)*scale*.9,.05+(i%4)*.025,Math.sin(a)*scale*.9);group.add(sprite);dust.push(sprite);}
  parent.add(group); group.userData={ring,inner,dust,scale}; return group;
}
function makeTank(d, g) {
  const h = d.h, r = d.r, isSteel = !!d.st || d.id === 'tkSteel' || d.id === 'ssTank' || d.id === 'shT';
  const isCryo = !!(d.id && (d.id.indexOf('Cryo') >= 0));
  const main = isSteel ? R.steel() : isCryo ? RM('cryo_paint_' + d.id, d.c || '#d77b36', .34, .58, paintTexture(d.c || '#d77b36')) : RM('tank_paint_' + d.id, d.c || '#e8ebef', .32, .38, paintTexture(d.c || '#e8ebef'));
  if (d.id === 'tkSph') {
    addSphere(g, r * .98, h * .46, r * .98, RM('spherical_pressure_vessel', d.c || '#d49a35', .68, .27, BM), 0, 0, 0, 96, 64);
    addRing(g, r * .985, .045, 0, R.dark(), 96);
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6;
      addStrut(g, [Math.cos(a) * r * .90, -h * .30, Math.sin(a) * r * .90], [Math.cos(a) * r * .90, h * .30, Math.sin(a) * r * .90], .026, R.aluminum());
    }
    for (const sy of [-1, 1]) {
      addCylinder(g, r * .16, r * .18, .18, R.aluminum(), 0, sy * h * .43, 0, 32);
      addRing(g, r * .17, .025, sy * h * .43, R.dark(), 40);
    }
    addBoltRing(g, r * .985, 0, 64, .014, R.aluminum());
    // Spherical tanks still expose real axial ports; blend the small necks into the vessel rather than leaving flat, unusable poles.
    const topPort = portRadius(d, 'top'), bottomPort = portRadius(d, 'bottom');
    const neckH = Math.max(.08, h * .075), shoulderR = r * .38;
    addCylinder(g, topPort, shoulderR, neckH, R.aluminum(), 0, h * .46, 0, 64, true).name = 'spherical-tank-top-port';
    addCylinder(g, shoulderR, bottomPort, neckH, R.aluminum(), 0, -h * .46, 0, 64, true).name = 'spherical-tank-bottom-port';
    addRing(g, topPort * .99, .022, h * .5, R.dark(), 64);
    addRing(g, bottomPort * .99, .022, -h * .5, R.dark(), 64);
    return;
  }
  lathe(g, tankProfile(r, h, isSteel ? .085 : .075), main, 0, 0, 0, 128, 'pressure-vessel-shell');
  // Tapered structural necks blend the barrel into non-standard mating diameters.
  const portBlend = Math.min(.22, Math.max(.07, h * .055));
  const topPort = portRadius(d, 'top'), bottomPort = portRadius(d, 'bottom');
  if (Math.abs(topPort - r) > Math.max(.04, r * .025)) {
    const neck = addCylinder(g, topPort, r, portBlend, main, 0, h * .5 - portBlend * .5, 0, 96, true);
    neck.name = 'tank-top-interface-transition';
  }
  if (Math.abs(bottomPort - r) > Math.max(.04, r * .025)) {
    const neck = addCylinder(g, r, bottomPort, portBlend, main, 0, -h * .5 + portBlend * .5, 0, 96, true);
    neck.name = 'tank-bottom-interface-transition';
  }
  addTankDetails(g, d, main, r, h);
  // End interfaces are deliberately kept inside the pressure-vessel silhouette.
  // No oversized external collars: adjacent modules can meet without visible steps.
  addRing(g, r * .965, .018 * Math.max(.7, r), -h * .475, R.dark());
  addRing(g, r * .965, .018 * Math.max(.7, r), h * .475, R.dark());
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6, x = Math.cos(a), z = Math.sin(a);
    addStrut(g, [x * r * .78, -h * .405, z * r * .78], [x * r * .90, -h * .34, z * r * .90], .018 * Math.max(.8, r), R.aluminum(), 8);
  }
  if (isCryo) {
    // Cryogenic insulation stand-offs, sensor pockets and protected pipework.
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4;
      addCylinder(g, .035, .035, h * .62, R.white(), Math.cos(a) * r * 1.025, 0, Math.sin(a) * r * 1.025, 8);
    }
    for (const yy of [-h * .32, -h * .08, h * .16, h * .37]) addRing(g, r * 1.018, .026, yy, R.dark(), 96);
  }
  if (d.id === 'tkHex') {
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3;
      addStrut(g, [Math.cos(a) * r * .92, -h * .43, Math.sin(a) * r * .92], [Math.cos(a) * r * .92, h * .43, Math.sin(a) * r * .92], .035, R.aluminum());
    }
    addRing(g, r * .96, .045, 0, R.dark(), 6);
  }
  if (d.id === 'tkXenon') {
    for (let yy = -h * .25; yy <= h * .26; yy += h * .25) addRing(g, r * .96, .04, yy, R.aluminum());
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4;
      addStrut(g, [Math.cos(a) * r * .82, -h * .38, Math.sin(a) * r * .82], [Math.cos(a) * r * .82, h * .38, Math.sin(a) * r * .82], .028, R.aluminum());
    }
  }
  if (d.id === 'tkDrop' || d.n === 'r') {
    // External tank hardpoints and conformal fairing supports.
    for (const yy of [-h * .38, 0, h * .38]) {
      const shoe = addBox(g, r * .42, r * .17, r * .18, R.dark(), r * .90, yy, 0); shoe.rotation.z = -.12;
    }
  }
}
function capsuleProfile(d) {
  const h = d.h, r = d.r;
  if (d.id === 'cm') return [[.01, -h * .5], [r * .98, -h * .5], [r, -h * .34], [r * .88, -h * .12], [r * .66, h * .22], [r * .46, h * .39], [.01, h * .5]];
  if (d.id === 'drg' || d.id === 'crewDrag') return [[.01, -h * .5], [r * .94, -h * .5], [r, -h * .34], [r * .98, -h * .12], [r * .90, h * .08], [r * .62, h * .35], [r * .38, h * .47], [.01, h * .5]];
  return [[.01, -h * .5], [r * .95, -h * .5], [r, -h * .37], [r * .97, -h * .12], [r * .86, h * .10], [r * .66, h * .30], [r * .40, h * .46], [.01, h * .5]];
}
function addWindow(g, x, y, z, radius, rotationY = 0) {
  const frame = makePartMesh(g, new T.TorusGeometry(radius * 1.16, radius * .12, 10, 32), R.aluminum(), x, y, z);
  frame.rotation.y = rotationY;
  const glass = addSphere(g, radius, radius * .82, radius * .16, R.glass(), x, y, z + Math.cos(rotationY) * radius * .03, 24, 16);
  glass.rotation.y = rotationY;
  addSphere(g, radius * .23, radius * .14, radius * .035, RM('glass_glint', '#b6dcf4', .25, .16, null, { emissive: '#467da8', emissiveIntensity: .22 }), x - radius * .24, y + radius * .22, z + radius * .14, 16, 10).rotation.y = rotationY;
}
function makePod(d, g) {
  if (d.id === 'airlock') { makeAirlock(d, g); return; }
  if (d.id === 'beamHab') { makeBeamHab(d, g); return; }
  const h = d.h, r = d.r, isSteel = d.id === 'ssShip';
  const shell = isSteel ? R.steel() : d.id === 'lm' ? RM('lander_gold', '#d4bd7b', .55, .38, BM) : RM('capsule_shell_' + d.id, d.c || '#e9edf2', .32, .36, paintTexture(d.c || '#e9edf2'));
  if (d.id === 'ssShip') {
    const profile = [[.015, -h * .5], [r * .96, -h * .5], [r, -h * .44], [r, h * .12], [r * .96, h * .22], [r * .80, h * .34], [r * .52, h * .44], [.02, h * .5]];
    lathe(g, profile, shell, 0, 0, 0, 144, 'stainless-steel-starship-hull');
    addRing(g, r * 1.005, .035, -h * .46, R.dark());
    addRing(g, r * 1.005, .024, h * .13, R.aluminum());
    addLongSeams(g, r * 1.003, h * .60, 24, R.aluminum(), .009);
    addThermalTiles(g, r * 1.012, -h * .48, h * .12, 26, 96, .20, R.tile());
    // Four aerodynamic flaps with hinge beams and actuator struts.
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2 + PI / 4, nx = Math.cos(a), nz = Math.sin(a);
      const flap = addBox(g, r * .70, h * .18, .16, R.dark(), nx * r * 1.03, h * .23, nz * r * 1.03);
      flap.rotation.y = -a; flap.rotation.z = nx * .16;
      addStrut(g, [nx * r * .88, h * .16, nz * r * .88], [nx * r * 1.22, h * .27, nz * r * 1.22], .055, R.aluminum());
      addRing(g, r * 1.01, .018, h * .22, R.dark());
    }
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4;
      addBox(g, .08, h * .78, .045, R.aluminum(), Math.cos(a) * r * .997, -h * .03, Math.sin(a) * r * .997).rotation.y = -a;
    }
    return;
  }
  if (d.id === 'habRing') {
    addCylinder(g, r * .42, r * .42, h, shell, 0, 0, 0, 64);
    const tor = makePartMesh(g, new T.TorusGeometry(r * 1.08, h * .12, 24, 128), shell, 0, 0, 0); tor.rotation.x = PI / 2;
    const tr2 = makePartMesh(g, new T.TorusGeometry(r * 1.08, .045, 12, 128), R.dark(), 0, 0, 0); tr2.rotation.x = PI / 2;
    for (let i = 0; i < 16; i++) {
      const a = i * PI / 8;
      addStrut(g, [Math.cos(a) * r * .42, -h * .48, Math.sin(a) * r * .42], [Math.cos(a) * r * 1.03, 0, Math.sin(a) * r * 1.03], .045, R.aluminum());
      addBox(g, .12, .09, .28, R.emissive(), Math.cos(a) * r * 1.1, 0, Math.sin(a) * r * 1.1).rotation.y = -a;
    }
    return;
  }
  lathe(g, capsuleProfile(d), shell, 0, 0, 0, 128, 'crew-spacecraft-pressure-shell');
  // Base heat shield, ablative band and structural skirt.
  addCylinder(g, r * .98, r * 1.02, Math.max(.06, h * .075), d.id === 'cm' || d.id === 'lm' ? R.black() : RM('heatshield_' + d.id, '#3b332c', .12, .92), 0, -h * .445, 0, 80);
  addRing(g, r * 1.01, .035, -h * .405, R.aluminum());
  addRing(g, r * .94, .022, h * .34, R.aluminum());
  addBoltRing(g, r * .99, -h * .40, Math.max(24, Math.round(r * 44)), .018 * Math.max(.75, r), R.aluminum());
  if (h > 1.0) addThermalTiles(g, r * .985, -h * .46, -h * .23, 8, 56, .11 * Math.max(.8, r), R.tile());
  // Circumferential pressure-vessel seams and external harness lines.
  for (const yy of [-h * .30, -h * .05, h * .20, h * .37]) addRing(g, r * (yy > h * .25 ? .72 : .99), .012, yy, R.aluminum(), 88);
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4, x = Math.cos(a), z = Math.sin(a);
    addTube(g, [[x * r * .99, -h * .32, z * r * .99], [x * r * 1.02, -h * .10, z * r * 1.02], [x * r * .92, h * .18, z * r * .92]], .018, R.aluminum(), 24, 6);
    addCylinder(g, .055, .055, .16, R.dark(), x * r * 1.0, h * .18, z * r * 1.0, 12);
  }
  // Forward docking interface.
  addCylinder(g, r * .31, r * .34, h * .10, R.dark(), 0, h * .49, 0, 48);
  addRing(g, r * .30, .035, h * .54, R.aluminum(), 64);
  addCylinder(g, r * .18, r * .18, h * .06, R.aluminum(), 0, h * .57, 0, 40);
  if (d.id === 'drg' || d.id === 'crewDrag') {
    // Crew Dragon-like forward glazing and trunk/service attachments.
    [[-.34,.22],[.34,.22],[-.56,.02],[.56,.02]].forEach(p => addWindow(g, p[0] * r, p[1] * h, r * .91, r * .105, p[0] < 0 ? -.12 : .12));
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4;
      addCylinder(g, r * .06, r * .08, h * .12, R.dark(), Math.cos(a) * r * .83, -h * .18, Math.sin(a) * r * .83, 12);
      addSphere(g, r * .04, r * .04, r * .04, R.copper(), Math.cos(a) * r * .92, -h * .18, Math.sin(a) * r * .92, 12, 8);
    }
    // Trunk service panels.
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2;
      const p = addBox(g, r * .58, h * .16, .035, R.dark(), Math.cos(a) * r * .83, -h * .28, Math.sin(a) * r * .83);
      p.rotation.y = -a;
      for (let j = 0; j < 5; j++) addBox(g, r * .08, h * .10, .012, R.blue(), Math.cos(a) * r * .84, -h * .28, Math.sin(a) * r * .84 + (j - 2) * r * .11).rotation.y = -a;
    }
  } else if (d.id === 'cm') {
    addWindow(g, -r * .36, h * .18, r * .82, r * .12, -.2);
    addWindow(g, r * .36, h * .18, r * .82, r * .12, .2);
    addWindow(g, 0, h * .32, r * .66, r * .095, 0);
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6;
      addBox(g, .055, h * .22, .035, R.aluminum(), Math.cos(a) * r * .98, -h * .05, Math.sin(a) * r * .98).rotation.y = -a;
    }
  } else if (d.id === 'soyP') {
    addCylinder(g, r * .72, r * .90, h * .28, R.white(), 0, h * .34, 0, 64);
    addRing(g, r * .74, .035, h * .48, R.aluminum());
    addWindow(g, 0, h * .08, r * .92, r * .11, 0);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; addCylinder(g, r * .07, r * .07, h * .16, R.dark(), Math.cos(a) * r * .92, -h * .23, Math.sin(a) * r * .92, 12); }
  } else if (d.id === 'lm') {
    for (const s of [-1, 1]) for (const q of [-1, 1]) {
      addWindow(g, s * r * .25, h * .18, q * r * .72, r * .10, q > 0 ? 0 : PI);
      addStrut(g, [s * r * .54, -h * .08, q * r * .54], [s * r * .95, -h * .52, q * r * .95], .055, R.gold());
      addCylinder(g, r * .23, r * .32, .10, R.dark(), s * r * .95, -h * .52, q * r * .95, 24);
    }
  } else if (d.id === 'probe') {
    addSphere(g, r * .44, h * .22, r * .44, R.gold(), 0, 0, 0, 36, 24);
    for (const s of [-1, 1]) {
      const panel = addBox(g, r * 2.8, .035, r * .70, R.blue(), s * r * 1.7, 0, 0);
      panel.rotation.y = 0;
      addStrut(g, [s * r * .25, 0, 0], [s * r * 1.6, 0, 0], .028, R.aluminum());
    }
    addCylinder(g, r * .08, r * .08, h * .8, R.aluminum(), 0, 0, -r * .8, 16);
  } else if (d.id === 'telescope') {
    addCylinder(g, r * .98, r * .92, h * .75, R.grey(), 0, -h * .04, 0, 96);
    addCylinder(g, r * .78, r * .78, h * .12, R.dark(), 0, h * .40, 0, 80);
    addRing(g, r * .78, .06, h * .45, R.aluminum());
    addCylinder(g, r * .62, r * .62, h * .05, R.glass(), 0, h * .48, 0, 64);
    for (const side of [-1, 1]) {
      const panel = addBox(g, r * 1.35, .045, r * .74, R.blue(), side * r * 1.32, h * .08, 0);
      panel.rotation.y = side * .08;
      for (let j = 0; j < 5; j++) addBox(g, r * .02, .06, r * .70, R.aluminum(), side * r * (0.78 + j * .25), h * .08, 0);
    }
  } else if (d.id === 'lab' || d.id === 'dockNode' || d.id === 'cargoBay' || d.id === 'roverPod') {
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4;
      addBox(g, r * .22, h * .34, .035, i % 2 ? R.dark() : R.grey(), Math.cos(a) * r * .97, 0, Math.sin(a) * r * .97).rotation.y = -a;
    }
    for (const yy of [-h * .42, h * .42]) addRing(g, r * .99, .045, yy, R.dark());
    if (d.id === 'roverPod') {
      addBox(g, r * 1.7, .06, r * 1.4, R.blue(), 0, h * .18, 0);
      addCylinder(g, .055, .055, h * .55, R.aluminum(), 0, h * .2, r * .72, 10);
    }
    if (d.id === 'cargoBay') {
      addRing(g, r * .98, .07, h * .32, R.aluminum());
      for (let i = 0; i < 4; i++) { const a = i * PI / 2; addStrut(g, [Math.cos(a) * r * .88, -h * .38, Math.sin(a) * r * .88], [Math.cos(a) * r * .88, h * .38, Math.sin(a) * r * .88], .045, R.aluminum()); }
    }
  } else {
    addWindow(g, -r * .27, h * .12, r * .83, r * .085, -.1);
    addWindow(g, r * .27, h * .12, r * .83, r * .085, .1);
  }
}
/* ---------- SFS 风格带肋级间段 / 整流罩（两片独立蚌壳 + 带肋罩基） ---------- */
function sfsRibbedShroud(d, g) {
  // 带肋锥形级间段 / 整流罩基座：白色壳体 + 纵向肋条 + 底部齿环 + 顶/底法兰 + 箭头标
  const r = d.r, h = d.h;
  const shell = RM('sfs_ribbed_shell_' + d.id, '#e6e9ee', .30, .46, paintTexture('#e6e9ee', 'fine'));
  const rib = RM('sfs_ribbed_rib', '#cbd0d8', .40, .44, paintTexture('#cbd0d8', 'fine'));
  const ribD = RM('sfs_ribbed_groove', '#7c838e', .46, .42);
  const dark = R.dark(), alu = R.aluminum(), steel = R.steel(), gold = R.gold();
  const prof = [[r * .90, -h * .50], [r * 1.035, -h * .46], [r * 1.035, -h * .20], [r * .995, h * .14], [r * .95, h * .36], [r * .90, h * .47], [r * .82, h * .50]];
  const pts = prof.map(p => new T.Vector2(p[0], p[1]));
  const sh = lathe(g, pts, shell, 0, 0, 0, 112, 'sfs-ribbed-interstage-shell'); sh.material.side = T.DoubleSide;
  const rAt = (y) => { for (let i = 1; i < prof.length; i++) { const a = prof[i - 1], b = prof[i]; if (y >= a[1] && y <= b[1]) return a[0] + (b[0] - a[0]) * (y - a[1]) / Math.max(1e-6, b[1] - a[1]); } return r; };
  // 底部锯齿环 + 齿块
  const nT = 32;
  for (let i = 0; i < nT; i++) {
    const a = i / nT * PI * 2, ca = Math.cos(a), sa = Math.sin(a), y = -h * .485, rr = r * 1.01;
    const tooth = addBox(g, r * .105, h * .062, r * .06, i % 2 ? steel : rib, ca * rr, y, sa * rr); tooth.rotation.y = -a; tooth.rotation.z = .22;
    if (i % 2 === 0) { const gv = addBox(g, r * .026, h * .10, r * .035, dark, ca * r * 1.045, y + h * .04, sa * r * 1.045); gv.rotation.y = -a; }
  }
  // 纵向肋条（32 根）+ 阴影槽
  const nR = 32;
  for (let i = 0; i < nR; i++) {
    const a = i / nR * PI * 2, ca = Math.cos(a), sa = Math.sin(a), y0 = -h * .40, y1 = h * .36, ym = (y0 + y1) * .5, hh = y1 - y0;
    const rr = rAt(ym) * 1.025;
    const rb = addBox(g, r * .060, hh, r * .072, rib, ca * rr, ym, sa * rr); rb.rotation.y = -a;
    const gv = addBox(g, r * .022, hh * .94, r * .030, ribD, ca * (rr + r * .040), ym, sa * (rr + r * .040)); gv.rotation.y = -a;
  }
  // 法兰、箍带、螺栓
  addRing(g, r * 1.045, Math.max(.036, r * .030), -h * .445, alu);
  addRing(g, r * 1.010, Math.max(.030, r * .024), -h * .385, dark);
  addRing(g, r * .962, Math.max(.034, r * .028), h * .365, alu);
  addRing(g, r * .912, Math.max(.028, r * .022), h * .465, dark);
  addBoltCircle(g, 0, -h * .405, 0, r * 1.05, 48, Math.max(.013, r * .011), steel, 0, 1, 0);
  addBoltCircle(g, 0, h * .40, 0, r * .98, 40, Math.max(.011, r * .009), steel, 0, 1, 0);
  addCylinder(g, r * .84, r * .87, h * .055, steel, 0, h * .455, 0, 64, true);
  addCylinder(g, r * .80, r * .84, h * .04, dark, 0, h * .495, 0, 48, true);
  addCylinder(g, r * .86, r * .90, h * .05, dark, 0, -h * .47, 0, 48, true);
  // 前后箭头标（SFS 风格方向标记）
  for (const side of [-1, 1]) {
    const y = h * .15, zz = side * rAt(y) * 1.048;
    const pn = addBox(g, r * .38, h * .17, .024, dark, 0, y, zz);
    const a1 = addBox(g, r * .095, h * .045, .030, alu, -r * .085, y + h * .022, zz + side * .008); a1.rotation.z = -.72;
    const a2 = addBox(g, r * .095, h * .045, .030, alu, r * .085, y + h * .022, zz + side * .008); a2.rotation.z = .72;
    const a3 = addBox(g, r * .045, h * .075, .030, alu, 0, y - h * .018, zz + side * .008);
  }
  // 侧向检修口与小管线
  for (const a of [PI * .65, PI * 1.35, PI * 1.72]) {
    const ca = Math.cos(a), sa = Math.sin(a), y = -h * .04, rr = rAt(y) * 1.045;
    addBox(g, r * .24, h * .13, .020, R.grey(), ca * rr, y, sa * rr).rotation.y = PI / 2 - a;
    addBox(g, r * .18, h * .085, .024, dark, ca * rr * 1.006, y, sa * rr * 1.006).rotation.y = PI / 2 - a;
  }
  for (const a of [PI * .28, PI * .78]) {
    const ca = Math.cos(a), sa = Math.sin(a), seg = [];
    for (let j = 0; j <= 8; j++) { const y = -h * .30 + j * h * .56 / 8; seg.push([ca * rAt(y) * 1.052, y, sa * rAt(y) * 1.052]); }
    addTube(g, seg, Math.max(.014, r * .013), steel, 40, 7);
  }
  // 底部热防护环
  addRing(g, r * .78, Math.max(.022, r * .016), -h * .495, gold);
}
function sfsFairingHalf(d, half) {
  // half=+1：x≥0 一瓣；half=-1：x≤0 一瓣。每瓣自带半个带肋罩基、分离缝、锁扣，无共用骨架。
  const r = d.r, h = d.h;
  const hg = new T.Group();
  hg.name = half > 0 ? 'payload-fairing-left-shell-half' : 'payload-fairing-right-shell-half';
  hg.userData.fairingHalf = half; hg.userData.separableShell = true;
  const shell = RM('sfs_f5_shell', d.c || '#eef1f5', .26, .43, paintTexture(d.c || '#eef1f5', 'fine'));
  const rib = RM('sfs_f5_rib', '#cfd4dc', .40, .45, paintTexture('#cfd4dc', 'fine'));
  const dark = R.dark(), alu = R.aluminum(), steel = R.steel(), grey = R.grey();
  const prof = [[.008, -h * .5], [r * .925, -h * .5], [r * .995, -h * .455], [r, -h * .30], [r, -h * .08], [r * .965, h * .08], [r * .86, h * .23], [r * .68, h * .36], [r * .40, h * .455], [.008, h * .5]];
  const rAt = (y) => { for (let i = 1; i < prof.length; i++) { const a = prof[i - 1], b = prof[i]; if (y >= a[1] && y <= b[1]) return a[0] + (b[0] - a[0]) * (y - a[1]) / Math.max(1e-6, b[1] - a[1]); } return r; };
  const phi0 = half > 0 ? 0 : PI;
  const geo = new T.LatheGeometry(prof.map(p => new T.Vector2(p[0], p[1])), 72, phi0, PI);
  const sh = makePartMesh(hg, geo, shell, 0, 0, 0); sh.material.side = T.DoubleSide;
  // 带肋罩基：底部 1.05 m 白色肋环 + 齿环 + 半环箍带
  const baseTop = -h * .5 + h * .085;
  const nRib = 11;
  for (let i = 0; i < nRib; i++) {
    const a = (i + .5) / nRib * PI + (half > 0 ? 0 : PI);
    const ca = Math.cos(a), sa = Math.sin(a), y = -h * .5 + h * .044, rr = r * .945;
    const rb = addBox(hg, Math.max(.08, r * .052), h * .072, Math.max(.04, r * .036), rib, ca * rr, y, sa * rr); rb.rotation.y = -a;
    const gr = addBox(hg, Math.max(.026, r * .018), h * .064, Math.max(.02, r * .018), dark, ca * (rr + r * .030), y, sa * (rr + r * .030)); gr.rotation.y = -a;
  }
  // 半环箍带（上/下）
  for (const [y0, y1, r0, r1, mt] of [
    [-h * .5, -h * .5 + h * .014, r * .935, r * .995, alu],
    [-h * .5 + h * .072, -h * .5 + h * .09, r * 1.000, r * .955, alu],
  ]) {
    const gb = new T.LatheGeometry([new T.Vector2(r0, y0), new T.Vector2(r1, y1)], 48, phi0, PI);
    const m = makePartMesh(hg, gb, mt, 0, 0, 0); m.material.side = T.DoubleSide;
  }
  // 齿环
  for (let i = 0; i < 14; i++) {
    const a = (i + .5) / 14 * PI + (half > 0 ? 0 : PI);
    const tooth = addBox(hg, Math.max(.06, r * .05), h * .030, Math.max(.035, r * .028), dark, Math.cos(a) * r * .965, -h * .5 - .01, Math.sin(a) * r * .965); tooth.rotation.y = -a;
  }
  // 分离缝：每瓣两侧边缘（z=±r）细管 + 暗槽
  for (const zs of [-1, 1]) {
    const pts = prof.filter(p => p[1] >= -h * .455).map(p => [0, p[1], zs * p[0] * 1.003]);
    addTube(hg, pts, Math.max(.011, r * .010), alu, 56, 7);
    const ptsD = prof.filter(p => p[1] >= -h * .44).map(p => [0, p[1], zs * p[0] * .994]);
    addTube(hg, ptsD, Math.max(.007, r * .007), dark, 48, 6);
  }
  // 壳体环向加强带（半弧）
  for (const y of [-h * .32, -h * .10, h * .08]) {
    const rr = rAt(y), hh = Math.max(.06, h * .012);
    const gb = new T.LatheGeometry([new T.Vector2(rr * .998, y - hh * .5), new T.Vector2(rr * 1.006, y + hh * .5)], 48, phi0, PI);
    const m = makePartMesh(hg, gb, y === h * .08 ? dark : alu, 0, 0, 0); m.material.side = T.DoubleSide;
  }
  // 顶部小帽环（半弧）
  {
    const y = h * .455, rr = rAt(y);
    const gb = new T.LatheGeometry([new T.Vector2(rr * 1.02, y), new T.Vector2(rr * .72, y + h * .012)], 40, phi0, PI);
    const m = makePartMesh(hg, gb, alu, 0, 0, 0); m.material.side = T.DoubleSide;
  }
  // 锁扣/铰链（两瓣各一半）
  for (const y of [-h * .44, -h * .30]) {
    const rr = rAt(y) * 1.006;
    for (const zs of [-1, 1]) {
      const a = zs > 0 ? 0 : PI;
      addBox(hg, Math.max(.09, r * .075), Math.max(.05, h * .010), Math.max(.045, r * .035), dark, 0, y, zs * rr);
      addBox(hg, Math.max(.06, r * .05), Math.max(.028, h * .006), Math.max(.052, r * .040), steel, 0, y, zs * rr * 1.004);
    }
  }
  // 箭头/编号小标
  {
    const y = -h * .24, zz = rAt(y) * 1.004, xx = r * .32 * half;
    addBox(hg, Math.max(.20, r * .16), Math.max(.10, h * .018), .018, grey, xx, y, zz).rotation.y = -xx * .22;
    addBox(hg, Math.max(.07, r * .06), Math.max(.035, h * .007), .022, dark, xx, y, zz * 1.006).rotation.y = -xx * .22;
  }
  return hg;
}
function makeSfsFairingModel(d, g) {
  g.add(sfsFairingHalf(d, 1));
  g.add(sfsFairingHalf(d, -1));
}
function makeNoseOrFairing(d, g) {
  const r = d.r, h = d.h, isFairing = d.id === 'fM' || d.id === 'fL' || d.id === 'fX' || d.id === 'f5' || d.id === 'czF';
  if (d.id === 'isF') { sfsRibbedShroud(d, g); return; }
  if (d.id === 'f5') { makeSfsFairingModel(d, g); return; }
  if (d.id === 'les') {
    const frame = R.white(), dark = R.dark();
    // Launch escape system: three lattice towers, abort-motor cluster and nose cap.
    for (let i = 0; i < 3; i++) {
      const a = i * PI * 2 / 3, x = Math.cos(a), z = Math.sin(a);
      addStrut(g, [x * r * .55, -h * .48, z * r * .55], [x * r * .55, h * .36, z * .55], .055, frame);
      addStrut(g, [x * r * .55, -h * .28, z * r * .55], [Math.cos(a + .18) * r * .55, h * .02, Math.sin(a + .18) * r * .55], .026, dark);
      addStrut(g, [x * r * .55, h * .02, z * r * .55], [Math.cos(a - .18) * r * .55, h * .30, Math.sin(a - .18) * r * .55], .026, dark);
    }
    addCylinder(g, r * .54, r * .70, h * .18, dark, 0, -h * .40, 0, 48);
    addCylinder(g, r * .34, r * .45, h * .42, frame, 0, h * .18, 0, 40);
    lathe(g, [[.01, h * .50], [r * .20, h * .48], [r * .46, h * .39], [r * .55, h * .28], [r * .52, h * .22], [.01, h * .22]], frame, 0, 0, 0, 64, 'escape-tower-nose');
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; addCylinder(g, r * .10, r * .12, h * .20, dark, Math.cos(a) * r * .32, -h * .35, Math.sin(a) * r * .32, 20); }
    addRing(g, r * .56, .035, -h * .28, R.aluminum());
    return;
  }
  if (d.id === 'isF') {
    // SFS-style two-half cylindrical interstage shroud that wraps the engine bay between stages.
    const mat = RM('shroud_shell_isF', d.c || '#2b3038', .36, .46, paintTexture(d.c || '#2b3038'));
    const prof = [[r * .965, -h * .5], [r, -h * .48], [r, -h * .30], [r, -h * .06], [r, h * .08], [r, h * .32], [r * .985, h * .46], [r * .955, h * .5]];
    const points = prof.map(p => new T.Vector2(p[0], p[1]));
    for (let half = 0; half < 2; half++) {
      const geo = new T.LatheGeometry(points, 96, half * PI, PI);
      const panel = makePartMesh(g, geo, mat, 0, 0, 0);
      panel.name = half === 0 ? 'interstage-shroud-left-half' : 'interstage-shroud-right-half';
      panel.material.side = T.DoubleSide;
      panel.userData.separableShell = true;
    }
    for (const angle of [0, PI]) {
      const pts = prof.map(p => [Math.cos(angle) * p[0] * 1.004, p[1], Math.sin(angle) * p[0] * 1.004]);
      addTube(g, pts, Math.max(.014, r * .014), R.steel(), 64, 8);
      const ptsD = prof.map(p => [Math.cos(angle) * p[0] * .992, p[1], Math.sin(angle) * p[0] * .992]);
      addTube(g, ptsD, Math.max(.008, r * .008), R.dark(), 64, 6);
      for (let k = 0; k < 5; k++) {
        const y = -h * .40 + k * h * .20;
        addBox(g, Math.max(.06, r * .07), Math.max(.05, h * .024), Math.max(.035, r * .04), R.dark(), Math.cos(angle) * r * 1.01, y, Math.sin(angle) * r * 1.01);
      }
    }
    addRing(g, r * 1.004, Math.max(.03, r * .028), -h * .48, R.aluminum());
    addRing(g, r * 1.004, Math.max(.03, r * .028), h * .47, R.aluminum());
    addRing(g, r * 1.008, Math.max(.018, r * .016), -h * .40, R.dark());
    addRing(g, r * 1.008, Math.max(.018, r * .016), h * .39, R.dark());
    addBoltCircle(g, 0, -h * .46, 0, r * 1.01, 40, Math.max(.012, r * .01), R.steel(), 0, 1, 0);
    { const a = PI * .92, ca = Math.cos(a), sa = Math.sin(a), seg = [];
      for (let j = 0; j <= 8; j++) { const y = -h * .42 + j * (h * .82 / 8); seg.push([ca * r * 1.014, y, sa * r * 1.014]); }
      addTube(g, seg, Math.max(.014, r * .024), R.steel(), 48, 8);
      for (const y of [-h * .32, -h * .1, h * .12, h * .32]) addBox(g, Math.max(.07, r * .09), Math.max(.03, h * .02), Math.max(.04, r * .05), R.dark(), ca * r * 1.024, y, sa * r * 1.024); }
    { const a = -.55, ca = Math.cos(a), sa = Math.sin(a), y = h * .08;
      addBox(g, Math.max(.28, r * .42), Math.max(.18, h * .10), Math.max(.02, r * .03), R.dark(), ca * r * 1.01, y, sa * r * 1.01).rotation.y = PI / 2 - a;
      addBox(g, Math.max(.22, r * .32), Math.max(.13, h * .07), Math.max(.014, r * .022), R.steel(), ca * r * 1.018, y, sa * r * 1.018).rotation.y = PI / 2 - a; }
    for (const y of [-h * .30, 0, h * .30]) addRing(g, r * .965, Math.max(.012, r * .012), y, R.dark());
    return;
  }
  const mat = d.id === 'nos' ? RM('nose_red', d.c || '#c84539', .28, .36, paintTexture(d.c || '#c84539')) : RM('fairing_shell_' + d.id, d.c || '#f2f4f7', .30, .42, paintTexture(d.c || '#f2f4f7'));
  const profile = [[.006, -h / 2], [r * .94, -h / 2], [r, -h * .46], [r, -h * .25],
    [r * .985, -h * .08], [r * .91, h * .10], [r * .76, h * .27],
    [r * .54, h * .40], [r * .28, h * .48], [.006, h * .5]];
  if (isFairing) {
    // Two longitudinal shell halves with a real split seam; the fairing remains a single modular part in the editor.
    const points = profile.map(p => new T.Vector2(p[0], p[1]));
    for (let half = 0; half < 2; half++) {
      const geo = new T.LatheGeometry(points, 96, half * PI, PI);
      const panel = makePartMesh(g, geo, mat, 0, 0, 0);
      panel.name = half === 0 ? 'payload-fairing-left-shell-half' : 'payload-fairing-right-shell-half';
      panel.material.side = T.DoubleSide;
      panel.userData.separableShell = true;
    }
    // Longitudinal seam rails, clamp shoes and a reinforced payload adapter ring.
    for (const angle of [0, PI]) {
      const pts = profile.filter(p => p[1] >= -h * .47).map(p => [Math.cos(angle) * p[0] * 1.003, p[1], Math.sin(angle) * p[0] * 1.003]);
      addTube(g, pts, Math.max(.012, r * .012), R.aluminum(), 64, 8);
      for (let k = 0; k < 5; k++) {
        const y = -h * .40 + k * h * .17, rr = y < 0 ? r : r * (1 - (y / h) * .7);
        addBox(g, Math.max(.035, r * .045), Math.max(.045, h * .018), Math.max(.025, r * .025), R.dark(), Math.cos(angle) * rr, y, Math.sin(angle) * rr);
      }
    }
    addRing(g, r * .955, Math.max(.025, r * .025), -h * .47, R.aluminum());
    addRing(g, r * .90, Math.max(.018, r * .014), -h * .42, R.dark());
    addRing(g, r * .28, Math.max(.012, r * .009), h * .475, R.aluminum());
    // SFS 式外表面：深色分离缝、线缆槽、检修口、吊装耳与底环螺栓（白罩也能读出结构层次）
    const rAtF = y => { for (let i = 1; i < profile.length; i++) { const a = profile[i - 1], b = profile[i]; if (y >= a[1] && y <= b[1]) return a[0] + (b[0] - a[0]) * (y - a[1]) / Math.max(1e-6, b[1] - a[1]); } return r; };
    for (const angle of [0, PI]) {
      const ptsD = profile.filter(p => p[1] >= -h * .47).map(p => [Math.cos(angle) * p[0] * .992, p[1], Math.sin(angle) * p[0] * .992]);
      addTube(g, ptsD, Math.max(.008, r * .008), R.dark(), 64, 6);
    }
    {
      const a = PI * 1.13, ca = Math.cos(a), sa = Math.sin(a), seg = [];
      for (let j = 0; j <= 10; j++) { const y = -h * .43 + j * (h * .62 / 10); const rr = rAtF(y) * 1.012; seg.push([ca * rr, y, sa * rr]); }
      addTube(g, seg, Math.max(.014, r * .022), R.dark(), 48, 8);
      for (const y of [-h * .36, -h * .22, -h * .08, h * .06, h * .17]) {
        const rr = rAtF(y) * 1.022;
        addBox(g, Math.max(.06, r * .07), Math.max(.028, h * .010), Math.max(.035, r * .035), R.steel(), ca * rr, y, sa * rr).rotation.y = Math.PI / 2 - a;
      }
    }
    {
      const a = .62, ca = Math.cos(a), sa = Math.sin(a), y = -h * .23, rr = rAtF(y) * .996, w = Math.max(.22, r * .32), hh = Math.max(.16, h * .055);
      addBox(g, w, hh, Math.max(.018, r * .02), R.dark(), ca * rr, y, sa * rr).rotation.y = Math.PI / 2 - a;
      addBox(g, w * .78, hh * .72, Math.max(.012, r * .014), R.steel(), ca * rr * 1.006, y, sa * rr * 1.006).rotation.y = Math.PI / 2 - a;
      addBox(g, w * .38, hh * .18, Math.max(.006, r * .008), R.dark(), ca * rr * 1.014, y + hh * .12, sa * rr * 1.014).rotation.y = Math.PI / 2 - a;
    }
    for (const a of [PI * .38, PI * .62]) {
      const ca = Math.cos(a), sa = Math.sin(a), y = -h * .37, rr = rAtF(y) * 1.014;
      addBox(g, Math.max(.09, r * .12), Math.max(.035, h * .011), Math.max(.045, r * .045), R.steel(), ca * rr, y, sa * rr).rotation.y = Math.PI / 2 - a;
      addRingAxis(g, Math.max(.025, r * .032), Math.max(.008, r * .008), 0, 0, 0, R.dark(), 'x', 18).position.set(ca * rr, y, sa * rr);
    }
    addBoltCircle(g, 0, -h * .452, 0, r * .978, 44, Math.max(.010, r * .008), R.dark(), 0, 1, 0);
    addRing(g, rAtF(h * .06) * 1.004, Math.max(.014, r * .016), h * .06, R.steel());
    addRing(g, rAtF(h * .07) * 1.002, Math.max(.006, r * .007), h * .07, R.dark());
    // Internal circumferential stiffeners and acoustic liner ribs.
    for (const y of [-h * .30, -h * .05, h * .18]) {
      const rr = y < 0 ? r : r * (1 - Math.max(0, y / h) * .65);
      addRing(g, rr * .965, Math.max(.012, r * .012), y, R.grey());
    }
  } else {
    lathe(g, profile, mat, 0, 0, 0, 128, 'aerodynamic-ogive');
    addRing(g, r * 1.005, .035, -h * .46, R.aluminum());
    addRing(g, r * .99, .018, -h * .38, R.dark());
  }
}
function makeHeatShield(d, g) {
  if (d.id === 'inflatableDecel') { makeInflatableDecel(d, g); return; }
  const r = d.r, h = d.h, dark = d.id === 'hsX2' ? '#282321' : '#6b5135';
  const body = RM('ablative_' + d.id, dark, .10, .94, tileTexture(), { bumpMap: tkBump(), bumpScale: .055 });
  const geo = new T.CylinderGeometry(r, r * .94, h, 96, 3, false);
  makePartMesh(g, geo, body);
  const dome = addSphere(g, r * .99, h * .25, r * .99, body, 0, -h * .48, 0, 64, 20); dome.scale.y = .20;
  addRing(g, r * 1.005, .035, h * .42, R.dark());
  addRing(g, r * .98, .025, -h * .40, R.aluminum());
  // Dense square thermal-protection tiles on the exposed circular face.
  const tileSize = r / 8.2, tileGeo = new T.BoxGeometry(tileSize * .92, .028, tileSize * .92), placements = [];
  for (let x = -r * .90; x <= r * .90; x += tileSize) for (let z = -r * .90; z <= r * .90; z += tileSize) {
    if (x * x + z * z < (r * .89) * (r * .89)) placements.push([x, z]);
  }
  const tiles = new T.InstancedMesh(tileGeo, body, placements.length), dummy = new T.Object3D();
  placements.forEach((p, i) => { dummy.position.set(p[0], h * .505, p[1]); dummy.updateMatrix(); tiles.setMatrixAt(i, dummy.matrix); });
  tiles.instanceMatrix.needsUpdate = true; tiles.castShadow = true; g.add(tiles);
  addBoltRing(g, r * .99, h * .35, d.id === 'hsX2' ? 96 : 72, .012 * r, R.aluminum());
}
function makeInterstage(d, g) {
  if (d.id === 'pafS' || d.id === 'pafM' || d.id === 'pafL') { makePaf(d, g); return; }
  const r = d.r, h = d.h, shell = RM('interstage_' + d.id, d.c || '#aeb6c1', .38, .50, BM);
  // Aerodynamic stage skirt: wider lower shoulder, tapered closed shell, and flush upper adapter.
  const lowerR = Number.isFinite(d.lowerR) && d.lowerR > 0 ? d.lowerR : r * 1.075, upperR = Number.isFinite(d.upperR) && d.upperR > 0 ? d.upperR : r * .995;
  const profile = [[r * .94, -h * .5], [lowerR, -h * .44], [lowerR, -h * .16],
    [r * 1.035, h * .28], [upperR, h * .46], [r * .94, h * .5]];
  const sh = lathe(g, profile, shell, 0, 0, 0, 128, 'tapered-interstage-aeroshell');
  sh.material.side = T.DoubleSide;
  addRing(g, lowerR * 1.008, .042, -h * .43, R.dark());
  addRing(g, upperR * 1.008, .032, h * .43, R.aluminum());
  addBoltRing(g, lowerR * 1.006, -h * .40, 48, .014, R.aluminum());
  addBoltRing(g, upperR * 1.004, h * .40, 48, .014, R.aluminum());
  const n = d.id === 'dcXL2' ? 16 : d.id === 'dcQuad' ? 12 : 8;
  for (let i = 0; i < n; i++) {
    const a = i * PI * 2 / n, x = Math.cos(a), z = Math.sin(a);
    // Internal axial load posts and diagonal braces remain behind the aerodynamic skin.
    addStrut(g, [x * r * .88, -h * .34, z * r * .88], [x * r * .88, h * .34, z * r * .88], .018 * Math.max(.8, r), R.aluminum());
    if (d.id === 'dcQuad' || d.id === 'dcXL2') {
      const b = a + PI * 2 / n;
      addStrut(g, [x * r * .88, -h * .30, z * r * .88], [Math.cos(b) * r * .88, h * .30, Math.sin(b) * r * .88], .014 * Math.max(.8, r), R.gold());
    }
  }
  // Separation plane and clamp-band details are visible only at the two mating edges.
  addRing(g, r * .90, .035, -h * .08, R.dark());
  g.userData.interstage = { lowerRadius: lowerR, upperRadius: upperR, height: h, tapered: true };
}
function enginePositions(d) {
  const n = d.id === 'rap33' ? 33 : (d.nb || 1), r = d.r;
  if (n === 1) return [[0, 0]];
  if (n === 2) return [[-r * .25, 0], [r * .25, 0]];
  if (n === 4) return [[-r * .32, -r * .32], [r * .32, -r * .32], [-r * .32, r * .32], [r * .32, r * .32]];
  if (n === 5) return [[0, 0], [-r * .48, 0], [r * .48, 0], [0, -r * .48], [0, r * .48]];
  if (n === 9) return [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos(i * PI / 4) * r * .58, Math.sin(i * PI / 4) * r * .58])];
  if (n === 33) {
    const out = [];
    for (let i = 0; i < 20; i++) out.push([Math.cos(i * PI * 2 / 20) * r * .76, Math.sin(i * PI * 2 / 20) * r * .76]);
    for (let i = 0; i < 10; i++) out.push([Math.cos((i + .5) * PI * 2 / 10) * r * .43, Math.sin((i + .5) * PI * 2 / 10) * r * .43]);
    for (let i = 0; i < 3; i++) out.push([Math.cos(i * PI * 2 / 3) * r * .14, Math.sin(i * PI * 2 / 3) * r * .14]);
    return out;
  }
  const out = []; for (let i = 0; i < n; i++) out.push([Math.cos(i * PI * 2 / n) * r * .60, Math.sin(i * PI * 2 / n) * r * .60]); return out;
}
function engineNozzleExpansion(d) {
  const key = d && d.id || '';
  return key === 'eVac' || key === 'rap33' ? 1.16 : key === 'be3' ? 1.10 : key === 'eRS25' ? 1.04 : key === 'eMerlin' ? .94 : key === 'eAer' || key === 'eAeroL' ? .88 : 1;
}
function engineNozzleRadius(d, positions) {
  const r = d.r, n = positions.length, expansion = engineNozzleExpansion(d);
  const nominal = n === 1 ? r * .82 : r * (d.id === 'rap33' ? .105 : n > 5 ? .25 : n === 3 ? .31 : .34);
  if (n < 2) return nominal;
  let nearest = Infinity;
  for (let i = 0; i < positions.length; i++) for (let j = i + 1; j < positions.length; j++) {
    const dx = positions[i][0] - positions[j][0], dz = positions[i][1] - positions[j][1];
    nearest = Math.min(nearest, Math.hypot(dx, dz));
  }
  // Keep a visible clearance between adjacent nozzle bells instead of allowing their geometry to intersect.
  return Math.min(nominal, nearest * .46 / expansion);
}
function engineNozzleProfile(d, rr, len) {
  const key = d.id || '';
  const expansion = engineNozzleExpansion(d);
  const throat = key === 'eRS25' ? .29 : key === 'be3' ? .32 : key === 'eMerlin' ? .34 : .31;
  const exit = rr * expansion;
  return [
    [rr * throat, len * .50], [rr * throat, len * .34], [rr * throat * .91, len * .20],
    [rr * throat * 1.18, len * .06], [rr * .53, -len * .12],
    [exit * .76, -len * .31], [exit, -len * .50],
    [exit * .94, -len * .50], [exit * .70, -len * .30],
    [rr * .49, -len * .10], [rr * throat * 1.12, len * .08],
    [rr * throat * .88, len * .20], [rr * throat * .94, len * .34],
    [rr * throat, len * .50]
  ];
}
function makeEngine(d, g) {
  if (d.id === 'star48') { makeStar48(d, g); return; }
  const r = d.r, h = d.h, positions = enginePositions(d), nb = positions.length;
  const nozzleRadius = engineNozzleRadius(d, positions);
  const isIon = d.prof === 'ion', isNuclear = d.prof === 'nuc', isAero = d.id === 'eAer' || d.id === 'eAeroL';
  const dark = R.dark(), steel = R.aluminum(), copper = R.copper(), gold = R.gold();
  const caseMat = RM('engine_case_' + d.id, d.c || '#525b68', .68, .34, BM);
  addCylinder(g, r * .94, r * .86, h * .22, caseMat, 0, h * .36, 0, 64);
  addRing(g, r * .88, .045, h * .25, steel);
  addRing(g, r * .94, .035, h * .44, dark);
  addCylinder(g, r * .72, r * .76, h * .14, dark, 0, h * .17, 0, 48);
  // Turbopump housings, valves, instrument boxes and manifold ring.
  for (let i = 0; i < Math.max(2, Math.min(6, nb)); i++) {
    const a = i * PI * 2 / Math.max(2, Math.min(6, nb)), x = Math.cos(a), z = Math.sin(a);
    const pump = addSphere(g, r * .16, h * .09, r * .14, steel, x * r * .60, h * .20, z * r * .60, 20, 14);
    pump.rotation.y = -a;
    addCylinder(g, r * .06, r * .07, h * .22, dark, x * r * .70, h * .27, z * r * .70, 12);
    addTube(g, [[x * r * .62, h * .29, z * r * .62], [x * r * .83, h * .18, z * r * .83], [x * r * .86, -h * .03, z * r * .86]], r * .025, copper, 24, 8);
  }
  addRing(g, r * .78, .055, h * .08, copper);
  addBoltRing(g, r * .91, h * .43, 32, .018, steel);
  const nozzles = [], gimbals = [], plumes = [];
  positions.forEach((p, idx) => {
    const pivot = new T.Group(); pivot.position.set(p[0], -h * .16, p[1]); pivot.name = 'engine-gimbal-' + idx; g.add(pivot); gimbals.push(pivot);
    const rr = nozzleRadius;
    const len = h * (isIon ? .34 : isNuclear ? .70 : .62);
    if (isIon) {
      addCylinder(pivot, rr * .92, rr * .72, len * .48, RM('ion_ceramic', '#263c54', .58, .30), 0, len * .08, 0, 48);
      for (let k = 0; k < 5; k++) addRing(pivot, rr * (.78 + k * .035), .026, len * (.20 - k * .075), k % 2 ? copper : R.emissive(), 48);
      addCylinder(pivot, rr * .46, rr * .5, .045, R.emissive(), 0, -len * .22, 0, 40);
      addRing(pivot, rr * .95, .035, -len * .20, steel);
    } else {
      const chamberLen = len * .24;
      addCylinder(pivot, rr * .34, rr * .42, chamberLen, caseMat, 0, len * .34, 0, 40);
      addRing(pivot, rr * .44, .035, len * .23, steel);
      const nozzleProfile = engineNozzleProfile(d, rr, len);
      const nozzleMat = RM('nozzle_' + d.id, d.id === 'eRS25' || d.id === 'be3' ? '#d9dce2' : '#777f89', .88, .27, nozzleMetalTex(d.id === 'eRS25' || d.id === 'be3' ? '#d9dce2' : '#777f89'), { bumpMap: nozzleBumpTex(), bumpScale: .035, side: T.DoubleSide });
      const bell = lathe(pivot, nozzleProfile, nozzleMat, 0, -len * .12, 0, 96, 'regeneratively-cooled-nozzle');
      nozzles.push(nozzleMat);
      // Cooling-channel corrugations and structural reinforcement rings.
      const ringLevels = [-.47, -.39, -.30, -.21, -.12, -.03, .08, .19, .30, .40];
      ringLevels.forEach((v, k) => {
        const y = -len * .12 + len * v;
        const t = (v + .5), rad = rr * (.98 - .66 * t);
        addRing(pivot, Math.max(rr * .31, rad), k % 3 === 0 ? .025 : .012, y, k % 3 === 0 ? steel : dark, 64);
      });
      addRing(pivot, rr * .99, .045, -len * .62, steel);
      addRing(pivot, rr * .37, .04, len * .30, copper, 48);
      // External injector lines and gimbal actuator pair.
      for (const side of [-1, 1]) {
        addTube(pivot, [[side * rr * .40, len * .35, 0], [side * rr * .62, len * .18, rr * .14], [side * rr * .75, -len * .08, rr * .42], [side * rr * .72, -len * .35, rr * .62]], rr * .035, copper, 28, 8);
        addStrut(pivot, [side * rr * .62, len * .24, -rr * .48], [side * rr * .88, -len * .20, -rr * .48], rr * .045, steel, 10);
      }
      if (isNuclear) {
        addCylinder(pivot, rr * .26, rr * .42, len * .16, R.gold(), 0, len * .42, 0, 36);
        for (let f = 0; f < 8; f++) { const a = f * PI / 4; addStrut(pivot, [Math.cos(a) * rr * .48, len * .35, Math.sin(a) * rr * .48], [Math.cos(a) * rr * .82, len * .02, Math.sin(a) * rr * .82], .022, steel); }
      }
      if (isAero) {
        addRing(pivot, rr * 1.08, .06, -len * .50, gold);
        for (let f = 0; f < 12; f++) { const a = f * PI / 6; addStrut(pivot, [Math.cos(a) * rr * .72, -len * .48, Math.sin(a) * rr * .72], [Math.cos(a) * rr * 1.02, -len * .43, Math.sin(a) * rr * 1.02], .018, copper); }
      }
    }
    // Every physical nozzle gets its own exhaust column, aligned to the bell exit and gimbal pivot.
    const plume = makePlume(pivot, -len * .62, rr * 1.42, plumeProfile(d));
    plume.name = 'engine-plume-' + idx;
    plumes.push(plume);
  });
  g.userData.nz = nozzles; g.userData.gimbals = gimbals; g.userData.plumes = plumes;
  // Cluster thrust frame and oxidiser/fuel feed manifolds.
  addRing(g, r * .88, .075, -h * .10, steel, 96);
  for (let i = 0; i < Math.min(12, nb * 2); i++) {
    const a = i * PI * 2 / Math.min(12, nb * 2), x = Math.cos(a), z = Math.sin(a);
    addStrut(g, [x * r * .75, h * .13, z * r * .75], [x * r * .88, -h * .18, z * r * .88], .035, dark);
  }
  // One economical cluster-wide impact field avoids spawning dozens of particle systems on mobile.
  const groundEffect = makeGroundEffect(g, Math.max(r * 2.35, .55));
  groundEffect.position.set(0, -h * .5, 0);
  g.userData.groundEffects = [groundEffect];
}
function makeSolidBooster(d, g) {
  const r = d.r, h = d.h, liquid = d.fuel === 'liquid';
  const shell = RM('booster_' + d.id, d.c || '#e9e9e5', liquid ? .3 : .4, liquid ? .38 : .48, paintTexture(d.c || '#e9e9e5'));
  if (liquid) {
    // Liquid strap-on stages (e.g. Soyuz / Long March): propellant tank, feedlines and multi-nozzle engine base.
    lathe(g, tankProfile(r, h * .84, .12), shell, 0, h * .015, 0, 112, 'liquid-booster-propellant-tank');
    lathe(g, [[.01, h * .50], [r * .28, h * .49], [r * .64, h * .45], [r * .92, h * .36], [r, h * .24], [r * .96, h * .13], [.01, h * .13]], shell, 0, 0, 0, 72, 'booster-aerodynamic-head');
    addRing(g, r * 1.015, .04, -h * .40, R.aluminum());
    addRing(g, r * 1.015, .04, h * .39, R.aluminum());
    addBoltRing(g, r * 1.01, -h * .39, 48, .014, R.aluminum());
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2 + PI / 4, x = Math.cos(a), z = Math.sin(a);
      addTube(g, [[x * r * .94, h * .34, z * r * .94], [x * r * 1.02, h * .08, z * r * 1.02], [x * r * 1.02, -h * .22, z * r * 1.02], [x * r * .86, -h * .39, z * r * .86]], r * .025, R.aluminum(), 36, 8);
    }
    const nozzleCount = d.id === 'soyB' ? 4 : 2;
    for (let i = 0; i < nozzleCount; i++) {
      const a = i * PI * 2 / nozzleCount, x = Math.cos(a) * r * .40, z = Math.sin(a) * r * .40, nr = r * .22, nh = h * .16;
      lathe(g, [[nr * .3, -h * .53], [nr * .35, -h * .49], [nr * .55, -h * .45], [nr * .85, -h * .40], [nr, -h * .38], [nr * .95, -h * .38], [nr * .4, -h * .48]], R.dark(), x, 0, z, 48, 'liquid-booster-engine-bell');
      addRing(g, nr * .98, .025, -h * .38, R.copper(), 40).position.set(x, -h * .38, z);
    }
    addRing(g, r * .86, .06, -h * .35, R.dark());
    const plume = makePlume(g, -h * .54, r * 1.0, 'liq-sl');
    g.userData.plumes = [plume]; g.userData.groundEffects = [makeGroundEffect(g, Math.max(r * 2.0, .5))];
    return;
  }
  lathe(g, tankProfile(r, h * .83, .11), shell, 0, -h * .04, 0, 96, 'booster-motor-case');
  const segCount = d.id === 'sbFive' || d.id === 'srXL_c' ? 5 : 3;
  for (let i = 1; i < segCount; i++) {
    const y = -h * .04 - h * .415 + h * .83 * i / segCount;
    addRing(g, r * 1.008, .035, y, R.dark()); addBoltRing(g, r * 1.01, y, 48, .012, R.aluminum());
  }
  if (d.n === 'r') {
    // Ogive nose cap on strap-on booster.
    lathe(g, [[.01, h * .38], [r * .50, h * .38], [r * .86, h * .30], [r, h * .18], [r * .94, h * .08], [.01, h * .04]], shell, 0, 0, 0, 80, 'booster-ogive-nose');
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; addStrut(g, [Math.cos(a) * r * .95, -h * .40, Math.sin(a) * r * .95], [Math.cos(a) * r * 1.08, h * .34, Math.sin(a) * r * 1.08], .022, R.aluminum()); }
  } else {
    addRing(g, r * 1.04, .04, h * .40, R.aluminum());
    addCylinder(g, r * .72, r * .86, h * .10, R.dark(), 0, -h * .46, 0, 64);
  }
  // Nozzle throat, convergent section and exit cone.
  const nr = r * .72, nh = h * .20;
  lathe(g, [[nr * .23, -h * .52], [nr * .28, -h * .48], [nr * .42, -h * .43], [nr * .68, -h * .38], [nr, -h * .34], [nr * .96, -h * .34], [nr * .64, -h * .39], [nr * .40, -h * .45], [nr * .24, -h * .49]], R.dark(), 0, 0, 0, 72, 'solid-motor-nozzle');
  addRing(g, nr * .98, .055, -h * .34, R.aluminum());
  addRing(g, nr * .35, .035, -h * .50, R.copper());
  const plume = makePlume(g, -h * .54, r * 1.15, plumeProfile(d));
  g.userData.plumes = [plume]; g.userData.groundEffects = [makeGroundEffect(g, Math.max(r * 2.0, .5))];
}
function makeLandingGear(d, g) {
  if (d.id === 'airbag') { makeAirbag(d, g); return; }
  const r = d.r, h = d.h, heavy = d.id === 'lgHeavy', legMat = R.aluminum(), dark = R.dark();
  addBox(g, r * 2.4, h * .18, r * 1.8, dark, 0, h * .35, 0);
  for (const side of [-1, 1]) {
    const x0 = side * r * .30, x1 = side * (heavy ? r * 2.6 : r * 2.1), y1 = -h * .43;
    addStrut(g, [x0, h * .30, 0], [x1, y1, 0], heavy ? .09 : .055, legMat);
    addStrut(g, [x0 * .6, h * .08, 0], [x1, y1 + h * .10, 0], heavy ? .06 : .035, dark);
    addStrut(g, [x0, h * .22, 0], [x1 * .72, y1 + h * .17, 0], .028, R.gold());
    addCylinder(g, heavy ? .095 : .065, heavy ? .095 : .065, h * .25, R.dark(), (x0 + x1) * .5, h * .06, 0, 12).rotation.z = side * .35;
    const foot = addCylinder(g, heavy ? r * .68 : r * .54, heavy ? r * .74 : r * .60, .12, dark, x1, y1, 0, 32);
    foot.rotation.z = PI / 2;
    addRing(g, r * (heavy ? .70 : .54), .025, y1, legMat, 32).position.x = x1;
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; addCylinder(g, .022, .022, .07, legMat, x1 + Math.cos(a) * r * .42, y1 - .01, Math.sin(a) * r * .42, 8); }
  }
}
function makeSolar(d, g) {
  const r = d.r, pivot = new T.Group(); pivot.position.set(.06, 0, 0); g.add(pivot);
  const dark = R.dark(), aluminium = R.aluminum(), pv = R.blue();
  if (d.id === 'dishDeep') {
    addCylinder(pivot, .16, .20, .22, dark, -r * .8, 0, 0, 24).rotation.z = PI / 2;
    addStrut(pivot, [-r * .65, 0, 0], [r * 1.35, 0, 0], .055, aluminium);
    const dish = lathe(pivot, [[.015, 0], [.26, .035], [.52, .15], [.78, .32], [.94, .43]], R.white(), r * 1.30, 0, 0, 72, 'high-gain-parabolic-reflector');
    dish.rotation.z = -PI / 2;
    addCylinder(pivot, .07, .07, .48, R.gold(), r * 1.0, 0, 0, 16).rotation.z = PI / 2;
    g.userData.spKind = 'dish'; g.userData.spHinge = pivot; return;
  }
  if (d.id === 'radPanel') {
    addCylinder(g, .14, .16, .20, dark, -r * 1.2, 0, 0, 20).rotation.z = PI / 2;
    const panel = addBox(pivot, 1.95, .055, 1.05, RM('radiator_panel', '#e0e5eb', .48, .30, BM), .98, 0, 0);
    panel.rotation.y = .03;
    for (let x = .12; x < 1.95; x += .16) addBox(pivot, .035, .075, .99, aluminium, x, 0, 0);
    for (const z of [-.48, .48]) addStrut(pivot, [.08, 0, z], [1.90, 0, z], .035, dark);
    g.userData.spKind = 'wing'; g.userData.spHinge = pivot; return;
  }
  const mega = d.id === 'spMega', width = mega ? 5.6 : d.id === 'spL' ? 4.2 : 2.4, depth = mega ? 2.3 : d.id === 'spL' ? 1.8 : 1.1;
  addCylinder(g, .10, .13, .18, dark, -r * 1.35, 0, 0, 18).rotation.z = PI / 2;
  const wings = mega ? [-1, 1] : [0];
  wings.forEach((side, ix) => {
    const zOff = mega ? side * depth * .62 : 0, centerX = width * .5;
    addBox(pivot, width + .10, .06, depth + .08, dark, centerX, 0, zOff);
    addBox(pivot, width, .028, depth, pv, centerX, .042, zOff, false);
    const cols = Math.max(4, Math.round(width / .22)), rows = Math.max(3, Math.round(depth / .20));
    const cellGeo = new T.BoxGeometry(width / cols - .018, .016, depth / rows - .016), count = cols * rows;
    const cells = new T.InstancedMesh(cellGeo, pv, count), dummy = new T.Object3D(); let n = 0;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      dummy.position.set((col + .5) * width / cols, .064, zOff + (row - rows / 2 + .5) * depth / rows);
      dummy.updateMatrix(); cells.setMatrixAt(n++, dummy.matrix);
    }
    cells.instanceMatrix.needsUpdate = true; cells.castShadow = true; pivot.add(cells);
    for (const z of [zOff - depth * .5, zOff + depth * .5]) addBox(pivot, width + .1, .06, .055, aluminium, centerX, .02, z);
    for (let c = 0; c <= cols; c += Math.max(1, Math.floor(cols / 4))) addBox(pivot, .035, .065, depth, aluminium, c * width / cols, .02, zOff);
    if (mega) addStrut(pivot, [0, 0, zOff], [width, 0, zOff], .04, aluminium);
  });
  addCylinder(g, .045, .045, width + .3, aluminium, width * .5, 0, 0, 10).rotation.z = PI / 2;
  g.userData.spKind = 'wing'; g.userData.spHinge = pivot;
}
function makeWheel(d, g) {
  const r = d.wRad || (d.id === 'rvWheelL' ? .40 : .28), width = d.id === 'rvWheelL' ? .30 : d.id === 'rvBogie' ? .21 : .21;
  const tire = RM('rover_tire', '#171a20', .08, .94), rim = RM('rover_rim', '#aeb7c2', .82, .30), dark = R.dark(), steel = R.aluminum();
  const steers = [], wheels = [];
  addBox(g, .32, .18, .34, dark, -.18, .02, 0);
  const count = d.id === 'rvBogie' ? 3 : 1;
  for (let i = 0; i < count; i++) {
    const z = d.id === 'rvBogie' ? (i - 1) * .84 : 0;
    const steer = new T.Group(); steer.position.set(.10, -.16, z); g.add(steer);
    addStrut(steer, [-.16, .08, 0], [.18, -.05, 0], .045, steel);
    const wheel = new T.Group(); steer.add(wheel);
    const tireGeo = new T.CylinderGeometry(r, r, width, 48, 2, false); tireGeo.rotateZ(PI / 2);
    const tireMesh = makePartMesh(wheel, tireGeo, tire);
    const rimGeo = new T.CylinderGeometry(r * .62, r * .62, width * 1.04, 40, 1, false); rimGeo.rotateZ(PI / 2);
    makePartMesh(wheel, rimGeo, rim);
    const hubGeo = new T.CylinderGeometry(r * .26, r * .26, width * 1.18, 24, 1, false); hubGeo.rotateZ(PI / 2);
    makePartMesh(wheel, hubGeo, dark);
    // Deep chevron tread blocks and hub bolts.
    const treadCount = d.id === 'rvWheelL' ? 32 : 24, treadGeo = new T.BoxGeometry(width * .88, .045, .075);
    const treads = new T.InstancedMesh(treadGeo, dark, treadCount), dummy = new T.Object3D();
    for (let k = 0; k < treadCount; k++) {
      const a = k * PI * 2 / treadCount;
      dummy.position.set(0, Math.cos(a) * (r + .012), Math.sin(a) * (r + .012));
      dummy.rotation.x = -a; dummy.rotation.z = (k % 2 ? .12 : -.12); dummy.updateMatrix(); treads.setMatrixAt(k, dummy.matrix);
    }
    treads.instanceMatrix.needsUpdate = true; wheel.add(treads);
    addWheelHubBolts(wheel, width, r * .48, 8, .018, steel);
    steers.push({ g: steer, x: steer.position.x, z: steer.position.z, baseYaw: 0 }); wheels.push(wheel);
  }
  g.userData.steers = steers; g.userData.wheels = wheels;
}
function makeReactionControl(d, g) {
  if (d.id === 'sepMotor') { makeSepMotor(d, g); return; }
  if (d.id === 'ullageMotor') { makeUllageMotor(d, g); return; }
  if (d.id === 'coldGas') { makeColdGas(d, g); return; }
  const r = d.r, h = d.h;
  if (d.id === 'gridFin') {
    addBox(g, r * 1.5, h * .3, r * 1.3, R.dark());
    const fin = addBox(g, r * 3.8, h * .12, r * 3.0, RM('grid_fin_titanium', '#838d98', .88, .3, BM), r * 1.65, 0, 0);
    fin.rotation.y = .06;
    for (let x = .25; x < r * 3.3; x += .13) addBox(g, .018, h * .15, r * 2.7, R.aluminum(), x, 0, 0);
    for (let z = -r * 1.25; z <= r * 1.26; z += .13) addBox(g, r * 3.5, h * .15, .018, R.aluminum(), r * 1.65, 0, z);
    addCylinder(g, .08, .08, r * 1.2, R.gold(), .10, 0, 0, 12).rotation.z = PI / 2;
  } else {
    addBox(g, r * 2.1, h * .55, r * 1.5, R.dark());
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const nozzle = addCylinder(g, .08, .13, .25, R.aluminum(), sx * r * .74, 0, sz * r * .58, 16);
      nozzle.rotation.z = sx * .55; nozzle.rotation.x = sz * .55;
      addRing(g, .11, .018, 0, R.dark(), 20).position.set(sx * r * .74, 0, sz * r * .58);
    }
    for (const y of [-h * .35, h * .35]) addRing(g, r * 1.05, .025, y, R.aluminum());
  }
}
function makeReactionWheel(d, g) {
  const r = d.r, h = d.h;
  addCylinder(g, r * .92, r * .92, h * .72, d.id === 'sasBox' ? RM('avionics_blue', '#31475f', .55, .38, BM) : R.aluminum(), 0, 0, 0, 64);
  for (const y of [-h * .42, h * .42]) { addRing(g, r * .97, .035, y, R.dark()); addBoltRing(g, r * .96, y, 36, .016, R.aluminum()); }
  if (d.id === 'sasBox') {
    for (let i = 0; i < 8; i++) { const a = i * PI / 4; addBox(g, .12, .18, .09, R.dark(), Math.cos(a) * r * .98, 0, Math.sin(a) * r * .98).rotation.y = -a; addSphere(g, .045, .045, .045, R.emissive(), Math.cos(a) * r * 1.05, .05, Math.sin(a) * r * 1.05, 12, 8); }
  } else {
    const count = d.id === 'rwX' ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const wheel = addRing(g, r * (.50 + i * .12), .07, (i - (count - 1) / 2) * h * .26, R.gold(), 80);
      wheel.rotation.set(PI / 2 + i * .12, i * .45, 0);
    }
    for (let i = 0; i < 12; i++) { const a = i * PI / 6; addStrut(g, [Math.cos(a) * r * .36, -h * .34, Math.sin(a) * r * .36], [Math.cos(a) * r * .36, h * .34, Math.sin(a) * r * .36], .025, R.aluminum()); }
  }
}
function makeParachute(d, g) {
  const r = d.r, h = d.h;
  addCylinder(g, r, r * .90, h * .68, R.white(), 0, 0, 0, 40);
  addRing(g, r * .96, .035, -h * .32, R.dark());
  addRing(g, r * .96, .035, h * .32, R.aluminum());
  const box = addBox(g, r * 1.5, h * .26, r * 1.35, d.id === 'pcQuad' ? R.gold() : R.dark(), 0, h * .25, 0);
  box.rotation.y = PI / 4;
  const cn = new T.Group(); cn.name = 'cn'; cn.visible = false;
  const area = d.a || 1600;
  const CR = cl(1.45 + Math.sqrt(area / 1600) * .62, 1.5, 3.05);
  const H = cl(CR * 2.05, 3.6, 6.6);
  const mat = new T.MeshStandardMaterial({ map: chuteTex(), side: T.DoubleSide, roughness: .84, metalness: 0 });
  const canGeo = chuteCanopyGeo();
  // SFS 式多伞：pcQuad 四伞；pcL 双伞；其余单伞
  let specs;
  if (d.id === 'pcQuad') specs = [[-CR * .78, -CR * .78], [CR * .78, -CR * .78], [-CR * .78, CR * .78], [CR * .78, CR * .78]].map(q => ({ x: q[0], z: q[1], R: CR * .72 }));
  else if (d.id === 'pcL') specs = [[-CR * .62, 0], [CR * .62, 0]].map(q => ({ x: q[0], z: q[1], R: CR * .78 }));
  else specs = [{ x: 0, z: 0, R: CR }];
  const groups = [], anchors = [], segs = [];
  for (let si = 0; si < specs.length; si++) {
    const sp = specs[si], can = new T.Group();
    can.position.set(sp.x, H, sp.z); cn.add(can);
    const mesh = new T.Mesh(canGeo, mat); mesh.scale.set(sp.R, sp.R * .78, sp.R); mesh.castShadow = false; mesh.receiveShadow = false; can.add(mesh);
    const drogue = new T.Mesh(canGeo, mat); drogue.visible = false; drogue.scale.set(sp.R * .32, sp.R * .26, sp.R * .32); can.add(drogue);
    const ax = sp.x * .16, az = sp.z * .16, ay = h * .34;
    const dirs = [], N = 18;
    for (let k = 0; k < N; k++) { const a = (k / N) * PI * 2 + (si * .21); dirs.push([Math.cos(a), Math.sin(a)]); segs.push(0, 0, 0, 0, 0, 0); }
    groups.push({ x: sp.x, z: sp.z, R: sp.R, can, mesh, drogue, idx: si });
    anchors.push([ax, ay, az, dirs]);
  }
  const arr = new Float32Array(segs), lg = new T.BufferGeometry();
  lg.setAttribute('position', new T.BufferAttribute(arr, 3));
  const lines = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0xf6f1e4, transparent: true, opacity: .92, depthWrite: false }));
  lines.frustumCulled = false; cn.add(lines);
  let baseH = H;
  cn.userData.anim = function (dk, now, gnd) {
    const k = cl(dk || 0, 0, 1), e = k * k * (3 - 2 * k);
    const infl = .20 + .80 * e;
    const swayX = Math.sin(now * .0017) * .16 * e, swayZ = Math.cos(now * .0013) * .13 * e;
    let li = 0;
    for (const gp of groups) {
      const anchor = anchors[gp.idx];
      const baseY = gnd ? Math.max(1.2, H * (.24 + .12 * e)) : H + Math.sin(now * .0021 + gp.idx) * .07 * e;
      gp.can.position.set(gp.x + swayX, baseY, gp.z + swayZ);
      const sc = infl * (gnd ? .78 : 1);
      gp.can.scale.set(sc, (gnd ? .42 : (.58 + .42 * e)), sc);
      gp.mesh.scale.set(gp.R, gp.R * .78, gp.R);
      gp.drogue.visible = !gnd && e < .92;
      if (gp.drogue.visible) {
        gp.drogue.position.set(0, gp.R * .82 + gp.R * (1.0 - .5 * e), 0);
        gp.drogue.scale.setScalar(gp.R * (.22 + .26 * Math.min(1, k * 3.2)));
      }
      const rr = gp.R * sc * .985;
      for (const dir of anchor[3]) {
        arr[li++] = gp.x + swayX + dir[0] * rr; arr[li++] = baseY - .02; arr[li++] = gp.z + swayZ + dir[1] * rr;
        arr[li++] = anchor[0]; arr[li++] = anchor[1]; arr[li++] = anchor[2];
      }
    }
    lg.attributes.position.needsUpdate = true;
    lines.material.opacity = .92 * (.35 + .65 * e);
  };
  g.add(cn);
}
function makeDecoupler(d, g) {
  const r = d.r, h = d.h, gold = R.gold(), steel = R.aluminum(), dark = R.dark();
  // Thin load-bearing sleeve; the two mating collars remain distinct and inspectable.
  const sleeve = addCylinder(g, r * .985, r * .985, h * .58, gold, 0, 0, 0, 96, true);
  sleeve.material.side = T.DoubleSide;
  for (const side of [-1, 1]) {
    const y = side * h * .34;
    addCylinder(g, r * 1.015, r * .965, h * .105, side < 0 ? steel : gold, 0, y, 0, 96, true).material.side = T.DoubleSide;
    addRing(g, r * 1.005, .032, side * h * .395, dark);
    addRing(g, r * .965, .022, side * h * .275, steel);
    addBoltRing(g, r * .99, side * h * .34, 32, Math.max(.009, r * .009), steel);
  }
  // Discrete separation fittings and pusher cartridges, not a continuous decorative cage.
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4, x = Math.cos(a), z = Math.sin(a);
    addBox(g, Math.max(.035, r * .075), h * .22, Math.max(.045, r * .09), dark, x * r * .91, 0, z * r * .91).rotation.y = -a;
    addCylinder(g, Math.max(.018, r * .025), Math.max(.018, r * .025), h * .12, steel, x * r * .91, -h * .18, z * r * .91, 12);
  }
  addRing(g, r * .91, .025, 0, dark);
}
/* =====================================================================
 * 新增高精度部件（结构 / 载荷适配器 / 电源 / 科学 / 舱段 / 回收 / 末级）
 * 只新增私有辅助与 builder，不改动既有材质/几何 helper 的签名。
 * ===================================================================== */
/* ---------- 私有贴图与材质 ---------- */
function clothTex(key, base, thread, stitch) {
  if (TEX[key]) return TEX[key];
  return TEX[key] = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 8) {
      x.fillStyle = i % 16 < 8 ? thread : 'rgba(0,0,0,.06)';
      x.fillRect(i, 0, 3, h);
    }
    for (let j = 0; j < h; j += 8) {
      x.fillStyle = j % 16 < 8 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.08)';
      x.fillRect(0, j, w, 3);
    }
    for (let i = 0; i < 240; i++) {
      x.fillStyle = 'rgba(' + (Math.random() < .5 ? '255,255,255' : '18,18,18') + ',' + (Math.random() * .05) + ')';
      x.fillRect(Math.random() * w, Math.random() * h, Math.random() * 26 + 4, Math.random() * 6 + 1);
    }
    if (stitch) {
      x.strokeStyle = stitch; x.lineWidth = 2; x.setLineDash([7, 6]);
      for (let k = 0; k < 4; k++) {
        const yy = (k + .5) * h / 4;
        x.beginPath(); x.moveTo(0, yy); x.lineTo(w, yy); x.stroke();
      }
      x.setLineDash([]);
    }
  });
}
function clothMat(key, base, thread, stitch, rough, metal) {
  return RM('cloth_' + key, '#ffffff', metal == null ? .05 : metal, rough == null ? .82 : rough,
    clothTex('cloth_' + key, base, thread, stitch), { side: T.DoubleSide });
}
function carbonTexV3() {
  if (TEX.carbonV3) return TEX.carbonV3;
  return TEX.carbonV3 = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#262b33'; x.fillRect(0, 0, w, h);
    for (let yy = 0; yy < h; yy += 16) for (let xx = 0; xx < w; xx += 16) {
      const odd = ((xx / 16 + yy / 16) & 1) === 1;
      x.fillStyle = odd ? 'rgba(130,140,155,.22)' : 'rgba(6,8,12,.30)';
      x.fillRect(xx + 1, yy + 1, 13, 13);
      x.fillStyle = 'rgba(255,255,255,.045)'; x.fillRect(xx + 1, yy + 1, 13, 1);
    }
  });
}
function carbonMat() { return RM('carbon_fiber_dsh', '#ffffff', .46, .36, carbonTexV3(), { bumpMap: tkBump(), bumpScale: .012 }); }
function goldFoilMat() { return RM('gold_mli_dsh', '#d8a64a', .72, .34, foilTex(), { bumpMap: tkBump(), bumpScale: .022 }); }
function orangeMat(key, hex) { return RM('orange_' + key, hex || '#d06a2a', .38, .46, paintTexture(hex || '#d06a2a', 'fine')); }
/* ---------- 私有几何辅助 ---------- */
function addBoltCircle(parent, cx, cy, cz, radius, count, size, material, ax, ay, az) {
  const axis = new T.Vector3(ax == null ? 0 : ax, ay == null ? 1 : ay, az == null ? 0 : az).normalize();
  const ref = Math.abs(axis.y) > .9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
  const u = ref.clone().cross(axis).normalize();
  const v = new T.Vector3().crossVectors(axis, u).normalize();
  const geo = new T.CylinderGeometry(size, size, Math.max(.012, size * .42), 8, 1, false);
  const mesh = new T.InstancedMesh(geo, material, count), dummy = new T.Object3D();
  const up = new T.Vector3(0, 1, 0), p = new T.Vector3();
  for (let i = 0; i < count; i++) {
    const a = i * PI * 2 / count;
    p.set(cx, cy, cz).addScaledVector(u, Math.cos(a) * radius).addScaledVector(v, Math.sin(a) * radius);
    dummy.position.copy(p);
    dummy.quaternion.setFromUnitVectors(up, axis);
    dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function addBoltRingX(parent, x, radius, count, size, material) {
  const geo = new T.CylinderGeometry(size, size, Math.max(.012, size * .42), 8, 1, false);
  const mesh = new T.InstancedMesh(geo, material, count), dummy = new T.Object3D(), up = new T.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const a = i * PI * 2 / count, ny = Math.cos(a), nz = Math.sin(a);
    dummy.position.set(x, ny * (radius + size * .2), nz * (radius + size * .2));
    dummy.quaternion.setFromUnitVectors(up, new T.Vector3(0, ny, nz));
    dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function addRingAxis(parent, radius, tube, x, y, z, material, axis, segs) {
  const m = makePartMesh(parent, new T.TorusGeometry(Math.max(.001, radius), Math.max(.002, tube), 10, segs || 64), material, x, y, z);
  if (axis === 'x') m.rotation.y = PI / 2;
  else if (axis === 'y') m.rotation.x = PI / 2;
  return m;
}
function addInstSpheres(parent, pts, radius, material, ws, hs) {
  if (!pts.length) return null;
  const mesh = new T.InstancedMesh(new T.SphereGeometry(radius, ws || 14, hs || 9), material, pts.length);
  const dummy = new T.Object3D();
  pts.forEach((p, i) => { dummy.position.set(p[0], p[1], p[2]); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; parent.add(mesh); return mesh;
}
function addConeRib(parent, a, y0, y1, r0, r1, w, lip, material) {
  const len = Math.hypot(y1 - y0, r1 - r0);
  const rm = (r0 + r1) * .5 + lip * .32;
  const m = addBox(parent, lip, len, w, material, Math.cos(a) * rm, (y0 + y1) * .5, Math.sin(a) * rm);
  m.rotation.set(0, -a, Math.atan2(r0 - r1, y1 - y0));
  return m;
}
function coneFrame(parent, a, y, r, tilt) {
  const grp = new T.Group();
  grp.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
  grp.rotation.set(0, -a, tilt || 0);
  parent.add(grp); return grp;
}
function radialGroup(parent, angle, radius, y) {
  const grp = new T.Group();
  grp.position.set(Math.cos(angle) * (radius || 0), y || 0, Math.sin(angle) * (radius || 0));
  grp.rotation.y = -angle;
  parent.add(grp); return grp;
}
function axialGroup(parent, x, angle) {
  const grp = new T.Group();
  grp.position.set(x || 0, 0, 0);
  grp.rotation.x = angle || 0;
  parent.add(grp); return grp;
}
function addStrutBundle(parent, pairs, radius, material, radial) {
  if (!pairs || !pairs.length) return null;
  const up = new T.Vector3(0, 1, 0), geos = [];
  for (const p of pairs) {
    const va = new T.Vector3(p[0][0], p[0][1], p[0][2]), vb = new T.Vector3(p[1][0], p[1][1], p[1][2]);
    const delta = new T.Vector3().subVectors(vb, va), len = delta.length();
    if (len < 1e-5) continue;
    const geo = new T.CylinderGeometry(radius, radius, len, radial || 6, 1, false);
    const q = new T.Quaternion().setFromUnitVectors(up, delta.clone().normalize());
    geo.applyMatrix4(new T.Matrix4().compose(new T.Vector3().addVectors(va, vb).multiplyScalar(.5), q, new T.Vector3(1, 1, 1)));
    geos.push(geo);
  }
  const merged = mergeGeoList(geos);
  if (!merged) return null;
  return makePartMesh(parent, merged, material);
}
function hexRingGeo(outerR, innerR, thick) {
  const sh = new T.Shape();
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3 + PI / 6, x = Math.cos(a) * outerR, y = Math.sin(a) * outerR;
    if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  sh.closePath();
  const hole = new T.Path();
  hole.absarc(0, 0, innerR, 0, PI * 2, true);
  sh.holes.push(hole);
  const geo = new T.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 40 });
  geo.translate(0, 0, -thick * .5);
  geo.rotateX(-PI / 2);
  return geo;
}
/* ---------- 结构件：锥形承力适配器 ---------- */
function makeConeAdapter(d, g) {
  const R0 = portRadius(d, 'bottom'), R1 = portRadius(d, 'top'), h = d.h;
  const steel = R.aluminum(), dark = R.dark(), bright = R.steel(), gold = goldFoilMat();
  const shellMat = RM('adapter_shell_' + d.id, d.c || '#66707c', .54, .38, paintTexture(d.c || '#66707c', 'fine'), { bumpMap: tkBump(), bumpScale: .016 });
  const k = Math.max(.65, R0);
  const endH = cl(h * .16, .04, .11);
  const innerR = Math.max(.10, R1 * .52);
  const prof = [[innerR, -h / 2], [R0, -h / 2], [R0, -h / 2 + endH], [R1, h / 2 - endH], [R1, h / 2], [innerR, h / 2], [innerR, -h / 2]];
  const sh = lathe(g, prof, shellMat, 0, 0, 0, 112, 'conical-load-adapter-shell');
  sh.material.side = T.DoubleSide;
  const tilt = Math.atan2(R0 - R1, h);
  const rAt = y => R0 + (R1 - R0) * (y + h / 2) / h;
  const bSize = cl(R0 * .020, .012, .03);
  addBoltCircle(g, 0, -h / 2 + bSize * .21, 0, R0 * .90, Math.max(18, Math.round(R0 * 38)), bSize, bright, 0, -1, 0);
  addBoltCircle(g, 0, h / 2 - bSize * .21, 0, R1 * .90, Math.max(16, Math.round(R1 * 38)), bSize, bright, 0, 1, 0);
  addRing(g, R0 - .012 * k, .014 * k, -h / 2 + endH * .92, dark, 96);
  addRing(g, R1 - .010 * k, .012 * k, h / 2 - endH * .92, dark, 96);
  addBoltRing(g, R0 - .006 * k, -h / 2 + endH * 1.42, 40, bSize * .85, bright);
  addBoltRing(g, R1 - .005 * k, h / 2 - endH * 1.42, 36, bSize * .85, bright);
  addLongSeams(g, R0 * .999, endH * .72, 16, dark, .006 * k).position.y = -h / 2 + endH * .5;
  addLongSeams(g, R1 * .999, endH * .72, 16, dark, .006 * k).position.y = h / 2 - endH * .5;
  const nRib = (d.id === 'adS' || d.id === 'adM') ? 8 : 12;
  for (let i = 0; i < nRib; i++) {
    const a = (i + .5) * PI * 2 / nRib;
    addConeRib(g, a, -h / 2 + endH, h / 2 - endH, R0, R1, .016 * k, .022 * k, i % 3 === 0 ? bright : steel);
  }
  const bandCount = (d.id === 'adL' || d.id === 'adXL') ? 2 : 0;
  for (let b = 0; b < bandCount; b++) {
    const y = (b - (bandCount - 1) / 2) * h * .30, rr = rAt(y);
    addRing(g, rr - .006, .016 * k, y, bright, 96);
    addBoltRing(g, rr, y, Math.max(24, Math.round(rr * 34)), .010 * k, dark);
  }
  // 检修口（带四角螺钉与拉手）
  const pl = Math.max(.075, h * .20), pw = Math.max(.06, h * .16);
  [.55, 2.35, 3.9].forEach((a, idx) => {
    const y = idx === 1 ? h * .07 : -h * .10;
    const grp = coneFrame(g, a, y, rAt(y) + .004, tilt);
    addBox(grp, .022, pl, pw, dark, 0, 0, 0);
    addBox(grp, .016, pl * .76, pw * .76, steel, .008, 0, 0);
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const bolt = addCylinder(grp, .008 * k, .008 * k, .012, bright, .018, sy * pl * .40, sz * pw * .40, 8);
      bolt.rotation.z = -PI / 2;
    }
    addBox(grp, .010, pl * .30, pw * .26, dark, .018, 0, 0);
    addStrut(grp, [.030, -pl * .18, 0], [.030, pl * .18, 0], .007 * k, bright);
  });
  // MLI 金箔补丁
  [[.05, -.05], [1.7, .02], [4.8, -.1]].forEach((p, i) => {
    const a = p[0], y = p[1] * h + (i % 2 ? h * .04 : -h * .02);
    const grp = coneFrame(g, a, y, rAt(y) + .003, tilt);
    addBox(grp, .012, Math.max(.09, h * .26), Math.max(.07, h * .20), gold, 0, 0, 0);
    for (const yy of [-.22, .22]) addBox(grp, .014, Math.max(.02, h * .035), Math.max(.07, h * .21), dark, .002, yy * Math.max(.4, h), 0);
  });
  // 线缆管与卡箍
  [1.15, 4.2].forEach((a, idx) => {
    const pts = [];
    for (let j = 0; j <= 5; j++) {
      const y = -h * .42 + h * .84 * j / 5, rr = rAt(y) + .012 * k;
      pts.push([Math.cos(a) * rr, y, Math.sin(a) * rr]);
    }
    addTube(g, pts, .011 * k, idx ? dark : steel, 40, 8);
    for (const yy of [-h * .28, 0, h * .28]) {
      const rr = rAt(yy) + .012 * k;
      addBox(g, .04 * k, .035, .05 * k, dark, Math.cos(a) * rr, yy, Math.sin(a) * rr).rotation.y = -a;
    }
  });
  addRing(g, innerR + .012, .014 * k, h / 2 - endH * .55, dark, 80);
  addRing(g, innerR + .012, .014 * k, -h / 2 + endH * .55, dark, 80);
  // 铭牌
  const label = coneFrame(g, 1.35, -h * .05, rAt(-h * .05) + .004, tilt);
  addBox(label, .012, .07, .16, bright, 0, 0, 0);
  addBox(label, .014, .016, .13, dark, .002, .012, 0);
  addBox(label, .014, .012, .10, dark, .002, -.008, 0);
}
/* ---------- 结构件：ESPA 六边形多星分配器 ---------- */
function makeEspa(d, g) {
  const h = d.h, R0 = portRadius(d, 'bottom'), R1 = portRadius(d, 'top');
  const steel = R.aluminum(), dark = R.dark(), bright = R.steel(), gold = goldFoilMat();
  const shellMat = RM('espa_ring_shell', d.c || '#3f4753', .58, .36, paintTexture(d.c || '#3f4753', 'fine'), { bumpMap: tkBump(), bumpScale: .02 });
  const hexR = R0 * .92, apothem = hexR * .8660254, innerR = hexR * .46;
  const bodyH = h * .78, tH = (h - bodyH) / 2;
  let prof = [[innerR, -h / 2], [R0, -h / 2], [R0, -h / 2 + tH * .36], [hexR * .985, -h / 2 + tH], [innerR, -h / 2 + tH], [innerR, -h / 2]];
  const lower = lathe(g, prof, shellMat, 0, 0, 0, 96, 'espa-lower-transition'); lower.material.side = T.DoubleSide;
  prof = [[innerR, h / 2 - tH], [hexR * .985, h / 2 - tH], [R1, h / 2 - tH * .36], [R1, h / 2], [innerR, h / 2], [innerR, h / 2 - tH]];
  const upper = lathe(g, prof, shellMat, 0, 0, 0, 96, 'espa-upper-transition'); upper.material.side = T.DoubleSide;
  makePartMesh(g, hexRingGeo(hexR, innerR, bodyH), shellMat, 0, 0, 0).name = 'espa-hexagonal-ring';
  // 六条外棱立柱
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3 + PI / 6;
    addBox(g, Math.max(.03, hexR * .045), bodyH * .98, Math.max(.03, hexR * .045), bright, Math.cos(a) * hexR * .995, 0, Math.sin(a) * hexR * .995).rotation.y = -a;
    addCylinder(g, .018, .018, bodyH * 1.02, dark, Math.cos(a) * hexR * 1.005, 0, Math.sin(a) * hexR * 1.005, 10);
  }
  // 六个侧面圆形星箭端口
  const pyro = orangeMat('espa_sep', '#d06a2a');
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3;
    const port = new T.Group();
    port.position.set(Math.cos(a) * apothem, 0, Math.sin(a) * apothem);
    port.rotation.set(0, -a, -PI / 2);
    port.scale.setScalar(.74);
    g.add(port);
    addCylinder(port, .27, .285, .045, shellMat, 0, .02, 0, 40);
    addRing(port, .285, .024, .02, bright, 48);
    addRing(port, .255, .012, .045, dark, 40);
    addCylinder(port, .235, .235, .012, dark, 0, .043, 0, 36);
    addCylinder(port, .19, .19, .02, steel, 0, .052, 0, 32);
    addBoltCircle(port, 0, .046, 0, .248, 12, .013, bright, 0, 1, 0);
    addBoltCircle(port, 0, .063, 0, .185, 8, .010, steel, 0, 1, 0);
    addCylinder(port, .09, .10, .022, bright, 0, .068, 0, 24);
    addRing(port, .095, .010, .082, gold, 24);
    // 分离弹簧筒 ×3
    for (let s = 0; s < 3; s++) {
      const b2 = s * PI * 2 / 3 + PI / 6, sx = Math.cos(b2) * .20, sz = Math.sin(b2) * .20;
      addCylinder(port, .028, .032, .10, steel, sx, .085, sz, 14);
      addCylinder(port, .020, .020, .028, pyro, sx, .148, sz, 12);
      addRing(port, .031, .006, .035, bright, 16).position.set(sx, .035, sz);
    }
    // 包带卡座
    for (const sgn of [-1, 1]) {
      addBox(port, .06, .075, .07, dark, 0, .04, sgn * .255);
      addBox(port, .085, .022, .10, bright, 0, .082, sgn * .255);
      const lock = addCylinder(port, .016, .016, .05, bright, 0, .06, sgn * .30, 10);
      lock.rotation.x = PI / 2;
    }
    // 内圈线束与标志
    addRing(port, .155, .008, .068, dark, 24);
  }
  // 过渡段加强环、螺栓与线束
  addRing(g, R0 - .012, .014, -h / 2 + tH * .44, dark, 96);
  addRing(g, R1 - .012, .014, h / 2 - tH * .44, dark, 96);
  addBoltRing(g, R0 - .006, -h / 2 + tH * .52, 44, .010, bright);
  addBoltRing(g, R1 - .006, h / 2 - tH * .52, 40, .010, bright);
  const bs = cl(R0 * .018, .012, .026);
  addBoltCircle(g, 0, -h / 2 + bs * .21, 0, R0 * .93, 44, bs, bright, 0, -1, 0);
  addBoltCircle(g, 0, h / 2 - bs * .21, 0, R1 * .93, 36, bs, bright, 0, 1, 0);
  addRing(g, innerR + .012, .016, 0, dark, 80);
  addRing(g, innerR + .012, .016, -bodyH * .42, steel, 80);
  addRing(g, innerR + .012, .016, bodyH * .42, steel, 80);
  const rOut = y => {
    if (y < -h / 2 + tH) return R0 + (hexR * .985 - R0) * ((y + h / 2) / tH);
    if (y > h / 2 - tH) return hexR * .985 + (R1 - hexR * .985) * ((y - (h / 2 - tH)) / tH);
    return hexR;
  };
  for (let i = 0; i < 3; i++) {
    const a = PI / 6 + i * PI * 2 / 3;
    const pts = [];
    for (let j = 0; j <= 6; j++) {
      const y = -h * .44 + h * .88 * j / 6, rr = rOut(y) + .012;
      pts.push([Math.cos(a) * rr, y, Math.sin(a) * rr]);
    }
    addTube(g, pts, .010, i === 0 ? gold : dark, 32, 8);
    for (const y of [-h * .22, 0, h * .22]) {
      const rr = rOut(y) + .012;
      addBox(g, .035, .03, .04, bright, Math.cos(a) * rr, y, Math.sin(a) * rr).rotation.y = -a;
    }
  }
  // 下过渡段金箔补丁
  const tTilt = Math.atan2(R0 - hexR * .985, tH);
  [.9, 2.4, 4.6].forEach(a => {
    const grp = coneFrame(g, a, -h / 2 + tH * .55, (R0 + hexR * .985) * .5 + .004, tTilt);
    addBox(grp, .012, tH * .50, Math.max(.10, h * .22), gold, 0, 0, 0);
  });
  addRing(g, R1 * .80, .012, h / 2 - .005, dark, 64);
}
/* ---------- 结构件：开放桁架段 ---------- */
function makeTruss(d, g) {
  const r = portRadius(d, 'top'), h = d.h;
  const steel = R.aluminum(), dark = R.dark(), bright = R.steel(), carb = carbonMat();
  const fH = cl(h * .04, .06, .13);
  const beamR = r * .84;
  const bd = Math.max(.035, r * .045), bw = Math.max(.045, r * .06);
  const bSize = cl(r * .011, .009, .022);
  for (const sy of [-1, 1]) {
    const y0 = sy * h / 2, y1 = sy * (h / 2 - fH);
    const prof = [[r * .86, y0], [r, y0], [r, y1], [r * .86, y1], [r * .86, y0]];
    const fl = lathe(g, prof, steel, 0, 0, 0, 96, 'truss-end-flange'); fl.material.side = T.DoubleSide;
    addBoltCircle(g, 0, y0 - sy * bSize * .21, 0, r * .93, 40, bSize, bright, 0, sy, 0);
    addBoltRing(g, r - .006, y1 + sy * fH * .5, 44, bSize * .8, dark);
  }
  const count = 6;
  const levelN = Math.max(3, Math.round(h / .62));
  const yLo = -h / 2 + fH, yHi = h / 2 - fH;
  const levels = [];
  for (let i = 0; i <= levelN; i++) levels.push(yLo + (yHi - yLo) * i / levelN);
  const vertex = [];
  for (let i = 0; i < count; i++) { const a = i * PI * 2 / count; vertex.push([Math.cos(a), Math.sin(a)]); }
  // 六根碳纤维纵梁
  for (let i = 0; i < count; i++) {
    const a = i * PI * 2 / count;
    addBox(g, bd, yHi - yLo + fH * .5, bw, carb, Math.cos(a) * beamR, 0, Math.sin(a) * beamR).rotation.y = -a;
    for (const y of [yLo + .02, yHi - .02]) addBox(g, bd * 1.25, fH * .62, bw * 1.25, bright, Math.cos(a) * beamR, y, Math.sin(a) * beamR).rotation.y = -a;
  }
  // 环向与斜向撑杆（合并成单网格）
  const rods = [];
  const nodePts = [];
  for (let li = 0; li <= levelN; li++) {
    for (let i = 0; i < count; i++) {
      const a = i * PI * 2 / count;
      nodePts.push([Math.cos(a) * beamR, levels[li], Math.sin(a) * beamR]);
    }
  }
  for (let li = 0; li <= levelN; li++) {
    for (let i = 0; i < count; i++) {
      const a0 = i * PI * 2 / count, a1 = (i + 1) * PI * 2 / count;
      const p0 = [Math.cos(a0) * beamR, levels[li], Math.sin(a0) * beamR];
      const p1 = [Math.cos(a1) * beamR, levels[li], Math.sin(a1) * beamR];
      rods.push([p0, p1]);
      if (li < levelN) {
        const up0 = [Math.cos(a0) * beamR, levels[li + 1], Math.sin(a0) * beamR];
        const up1 = [Math.cos(a1) * beamR, levels[li + 1], Math.sin(a1) * beamR];
        if ((li + i) % 2 === 0) rods.push([p0, up1]); else rods.push([up0, p1]);
      }
    }
  }
  addStrutBundle(g, rods, Math.max(.016, r * .015), bright, 6);
  addInstSpheres(g, nodePts, Math.max(.032, r * .032), dark, 14, 9);
  // 节点角撑
  for (let li = 0; li <= levelN; li += levelN) for (let i = 0; i < count; i++) {
    const a = i * PI * 2 / count;
    addBox(g, bd * 1.6, .05, bw * 1.6, bright, Math.cos(a) * beamR, levels[li] + (li === 0 ? .03 : -.03), Math.sin(a) * beamR).rotation.y = -a;
  }
  // 沿一根纵梁的线束
  const ca = PI * 1.115;
  const pts = [];
  for (let li = 0; li <= levelN; li++) {
    const rr = beamR + .055;
    pts.push([Math.cos(ca) * rr, levels[li], Math.sin(ca) * rr]);
  }
  addTube(g, pts, .013, dark, 42, 8);
  const pts2 = pts.map(p => [p[0] * .985, p[1], p[2] * .985]);
  addTube(g, pts2, .008, goldFoilMat(), 42, 6);
  for (let li = 0; li <= levelN; li++) {
    addBox(g, .055, .045, .06, bright, Math.cos(ca) * (beamR + .05), levels[li], Math.sin(ca) * (beamR + .05)).rotation.y = -ca;
  }
  // 中央减振/设备安装横梁
  addBox(g, beamR * 1.2, .045, .07, steel, 0, levels[Math.floor(levelN / 2)], 0);
  addBox(g, .07, .045, beamR * 1.2, steel, 0, levels[Math.floor(levelN / 2)], 0);
}
/* ---------- 结构件：主动 / 被动对接口 ---------- */
function makeDockActive(d, g) {
  const r = portRadius(d, 'top'), h = d.h;
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), white = R.white();
  const innerR = r * .62, endH = h * .16;
  const shellMat = RM('dock_shell_' + d.id, d.c || '#aeb7c2', .68, .30, paintTexture(d.c || '#aeb7c2', 'fine'), { bumpMap: tkBump(), bumpScale: .010 });
  const prof = [
    [innerR, -h / 2], [r, -h / 2], [r, -h / 2 + endH * .45], [r * .90, -h / 2 + endH], [r * .86, h * .06],
    [r * .86, h * .20], [r * .90, h / 2 - endH * 1.4], [r, h / 2 - endH * .45], [r, h / 2], [innerR, h / 2], [innerR, -h / 2]
  ];
  const sh = lathe(g, prof, shellMat, 0, 0, 0, 112, 'apas-active-docking-adapter');
  sh.material.side = T.DoubleSide;
  const bSize = cl(r * .022, .012, .028);
  addBoltCircle(g, 0, -h / 2 + bSize * .21, 0, r * .88, 36, bSize, bright, 0, -1, 0);
  addBoltCircle(g, 0, h / 2 - bSize * .21, 0, r * .93, 40, bSize, bright, 0, 1, 0);
  addRing(g, r * .875, .016, -h / 2 + endH * 1.55, dark, 96);
  addRing(g, r * .885, .014, h / 2 - endH * 1.7, dark, 96);
  addBoltRing(g, r * .862, -h * .16, 28, bSize * .8, steel);
  addRing(g, innerR * .985, .011, h / 2 - .010, dark, 72);
  addRing(g, innerR + .012, .012, -h / 2 + h * .12, dark, 80);
  // 内部靶标十字（对接通道中央）
  const tgtY = h / 2 - h * .22;
  addCylinder(g, r * .34, r * .34, .022, dark, 0, tgtY, 0, 32);
  addBox(g, .022, .012, r * .50, white, 0, tgtY + .018, 0);
  addBox(g, r * .50, .012, .022, white, 0, tgtY + .018, 0);
  addRing(g, r * .20, .008, tgtY + .016, white, 32);
  // 三片导向花瓣
  const petalSpan = PI * .30;
  for (let i = 0; i < 3; i++) {
    const a = i * PI * 2 / 3 + PI / 6;
    const p = new T.Group(); p.rotation.y = -a; g.add(p);
    const petal = makePartMesh(p, new T.CylinderGeometry(r * .44, r * .57, h * .15, 10, 1, true, PI / 2 - petalSpan / 2, petalSpan), bright, 0, h / 2 - h * .075, 0);
    petal.material.side = T.DoubleSide;
    addBox(p, .025, h * .17, .035, dark, r * .56, h / 2 - h * .085, 0);
    addStrut(p, [r * .60, h / 2 - h * .17, 0], [r * .45, h / 2 - h * .03, 0], .011, steel);
    addBox(p, .045, h * .04, .075, dark, r * .58, h / 2 - h * .155, 0);
  }
  // 三组锁钩作动器
  for (let i = 0; i < 3; i++) {
    const a = i * PI * 2 / 3 + PI / 3 + PI / 6;
    const lg = radialGroup(g, a, r * .83, h / 2 - endH * .85);
    const cyl = addCylinder(lg, .032, .032, .11, steel, .02, 0, 0, 16); cyl.rotation.z = -PI / 2;
    const cap = addCylinder(lg, .055, .055, .018, dark, .073, 0, 0, 16); cap.rotation.z = -PI / 2;
    const rod = addCylinder(lg, .012, .012, .055, bright, .108, 0, 0, 10); rod.rotation.z = -PI / 2;
    const hook = addBox(lg, .042, .042, .032, dark, .125, .012, 0); hook.rotation.z = .24;
    addSphere(lg, .020, .020, .020, bright, .150, .030, 0, 12, 8);
    addBox(lg, .060, .11, .075, dark, .002, 0, 0);
    addTube(lg, [[0, .04, 0], [.04, .05, .02], [.085, .04, .02]], .008, gold, 16, 6);
  }
  // 四颗照明灯（下锥段，带护罩）
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4;
    const grp = radialGroup(g, a, r * .875, -h * .18);
    addBox(grp, .05, .07, .09, dark, .012, 0, 0);
    addSphere(grp, .026, .026, .026, R.emissive(), .045, 0, 0, 12, 8);
    addStrut(grp, [.04, .055, .045], [.04, .0, .045], .006, bright);
  }
  // 脐带插头与线缆
  {
    const grp = radialGroup(g, 3.9, r * .875, -h * .24);
    addBox(grp, .065, .17, .13, dark, .035, 0, 0);
    addBox(grp, .02, .12, .09, steel, .068, 0, 0);
    for (const z of [-.035, .035]) {
      const con = addCylinder(grp, .028, .028, .055, gold, .09, 0, z, 16); con.rotation.z = -PI / 2;
      addRingAxis(grp, .03, .006, .115, 0, z, bright, 'x', 24);
    }
    addTube(grp, [[.03, -.05, .05], [.02, -.12, .07], [-.02, -.14, .04]], .010, dark, 20, 6);
  }
  // 金箔补丁与铭牌
  [[.3, -.02], [2.6, -.05]].forEach(p => {
    const grp = radialGroup(g, p[0], r * .872, h * p[1]);
    addBox(grp, .012, h * .18, r * .28, gold, 0, 0, 0);
  });
  const lb = radialGroup(g, 1.55, r * .875, -h * .08);
  addBox(lb, .012, .06, .16, bright, 0, 0, 0);
  addBox(lb, .014, .014, .12, dark, .002, .01, 0);
}
function makeDockPassive(d, g) {
  const r = portRadius(d, 'top'), h = d.h;
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), white = R.white();
  const shellMat = RM('dock_passive_shell', d.c || '#aeb7c2', .62, .32, paintTexture(d.c || '#aeb7c2', 'fine'), { bumpMap: tkBump(), bumpScale: .010 });
  const Rside = r * .93, fH = h * .20, funnelIn = r * .80, funnelOut = r * .36;
  const yb = h / 2 - fH - h * .42;
  const prof = [
    [.02, -h / 2], [r, -h / 2], [r, -h / 2 + fH * .45], [Rside, -h / 2 + fH], [Rside, h / 2 - fH],
    [r, h / 2 - fH * .45], [r, h / 2], [funnelIn, h / 2], [funnelIn, h / 2 - .025], [funnelOut, yb],
    [funnelOut, yb - .025], [.02, yb - .025], [.02, -h / 2]
  ];
  const sh = lathe(g, prof, shellMat, 0, 0, 0, 112, 'apas-passive-docking-ring');
  sh.material.side = T.DoubleSide;
  const bSize = cl(r * .018, .010, .024);
  addBoltCircle(g, 0, -h / 2 + bSize * .21, 0, r * .92, 40, bSize, bright, 0, -1, 0);
  addBoltCircle(g, 0, h / 2 - bSize * .21, 0, r * .94, 32, bSize, bright, 0, 1, 0);
  addRing(g, r - .012, .012, h / 2 - .035, dark, 96);
  addRing(g, r - .012, .012, -h / 2 + .035, dark, 96);
  addRing(g, funnelIn - .012, .010, h / 2 - .02, dark, 72);
  // 顶部锁座
  for (let i = 0; i < 3; i++) {
    const a = i * PI * 2 / 3 + PI / 6;
    const grp = radialGroup(g, a, r * .87, h / 2 - .03);
    addBox(grp, .10, .035, .13, dark, 0, .02, 0);
    addBox(grp, .07, .022, .09, steel, .012, .042, 0);
    const pin = addCylinder(grp, .016, .016, .07, bright, -.03, .035, 0, 10); pin.rotation.z = -PI / 2;
    addBoltCircle(grp, .03, .003, 0, .045, 4, .008, bright, 0, 1, 0);
  }
  // 三根导向定位销
  for (let i = 0; i < 3; i++) {
    const a = i * PI * 2 / 3 + PI / 6 + PI / 3;
    addCylinder(g, .012, .030, .045, bright, Math.cos(a) * r * .93, h / 2 - .005, Math.sin(a) * r * .93, 12);
    addRing(g, .026, .007, h / 2 - .015, dark, 16).position.set(Math.cos(a) * r * .93, 0, Math.sin(a) * r * .93);
  }
  // 承接锥面加强肋
  const coneY0 = yb, coneY1 = h / 2 - .025;
  const mTilt = Math.atan2(funnelIn - funnelOut, coneY1 - coneY0);
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6 + .18;
    addConeRib(g, a, coneY0 + .02, coneY1 - .02, funnelOut, funnelIn, .012, .014, i % 2 ? steel : dark);
  }
  // 密封圈
  addRing(g, (funnelIn + funnelOut) * .5, .012, coneY0 + (coneY1 - coneY0) * .32, dark, 72);
  // 靶标十字（漏斗底部）
  addCylinder(g, funnelOut * .78, funnelOut * .78, .02, dark, 0, yb - .012, 0, 32);
  addBox(g, .020, .012, funnelOut * 1.2, white, 0, yb - .002, 0);
  addBox(g, funnelOut * 1.2, .012, .020, white, 0, yb - .002, 0);
  addRing(g, funnelOut * .42, .008, yb - .002, white, 32);
  // 外裙纵肋与环箍
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6 + .1;
    addBox(g, .022, h * .48, .03, bright, Math.cos(a) * (Rside + .006), 0, Math.sin(a) * (Rside + .006)).rotation.y = -a;
  }
  addRing(g, Rside + .006, .012, 0, dark, 96);
  // 脐带接头
  {
    const grp = radialGroup(g, 2.2, Rside + .01, h * .08);
    addBox(grp, .055, .13, .10, dark, .02, 0, 0);
    addBox(grp, .018, .09, .07, steel, .052, 0, 0);
    const con = addCylinder(grp, .024, .024, .05, gold, .075, 0, 0, 14); con.rotation.z = -PI / 2;
    addTube(grp, [[.01, -.08, 0], [-.01, -.18, .03]], .008, dark, 14, 6);
  }
  addRing(g, funnelIn * .98, .010, h / 2 - .002, dark, 64);
}
function makeStructure(d, g) {
  if (d.id === 'espa') { makeEspa(d, g); return; }
  if (d.id === 'truss') { makeTruss(d, g); return; }
  if (d.id === 'dockActive') { makeDockActive(d, g); return; }
  if (d.id === 'dockPassive') { makeDockPassive(d, g); return; }
  makeConeAdapter(d, g);
}
/* ---------- 载荷适配器 PAF（dc 分类） ---------- */
function makePaf(d, g) {
  const R0 = portRadius(d, 'bottom'), R1 = portRadius(d, 'top'), h = d.h;
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat();
  const shellMat = RM('paf_shell_' + d.id, d.c || '#7b8490', .5, .40, paintTexture(d.c || '#7b8490', 'fine'), { bumpMap: tkBump(), bumpScale: .016 });
  const k = Math.max(.6, R0);
  const endH = cl(h * .13, .045, .10), bandH = cl(h * .11, .04, .09);
  const innerR = Math.max(.12, R1 * .62);
  const coneY0 = -h / 2 + endH + .015, coneY1 = h / 2 - bandH * 1.55;
  const coneR0 = R0 * .955, coneR1 = R1 * .965;
  const prof = [
    [innerR, -h / 2], [R0, -h / 2], [R0, -h / 2 + endH], [coneR0, coneY0], [coneR1, coneY1],
    [R1, coneY1], [R1, h / 2], [innerR, h / 2], [innerR, -h / 2]
  ];
  const sh = lathe(g, prof, shellMat, 0, 0, 0, 112, 'paf-conical-adapter-shell');
  sh.material.side = T.DoubleSide;
  const rAt = y => {
    if (y <= coneY0) return R0;
    if (y >= coneY1) return R1;
    return coneR0 + (coneR1 - coneR0) * (y - coneY0) / (coneY1 - coneY0);
  };
  const tilt = Math.atan2(coneR0 - coneR1, coneY1 - coneY0);
  const bSize = cl(R0 * .018, .011, .026);
  addBoltCircle(g, 0, -h / 2 + bSize * .21, 0, R0 * .93, Math.max(24, Math.round(R0 * 40)), bSize, bright, 0, -1, 0);
  addBoltCircle(g, 0, h / 2 - bSize * .21, 0, R1 * .90, Math.max(18, Math.round(R1 * 40)), bSize, bright, 0, 1, 0);
  addRing(g, R0 - .012 * k, .015 * k, -h / 2 + endH * .85, dark, 96);
  addRing(g, R1 - .010 * k, .012 * k, h / 2 - bandH * .85, dark, 96);
  addBoltRing(g, R0 - .012 * k, -h / 2 + endH * .48, 48, bSize * .85, bright);
  addBoltRing(g, R1 - .008 * k, h / 2 - bandH * 1.25, 40, bSize * .8, bright);
  // 包带分缝
  [0, PI].forEach(a => {
    const grp = radialGroup(g, a + .04, R1, h / 2 - bandH * .82);
    addBox(grp, .012, bandH * 1.42, .02, dark, .002, 0, 0);
  });
  // 包带张紧螺栓座
  const tCount = d.id === 'pafL' ? 18 : d.id === 'pafM' ? 12 : 8;
  for (let i = 0; i < tCount; i++) {
    const a = i * PI * 2 / tCount + .12;
    const grp = radialGroup(g, a, R1, h / 2 - bandH * .8);
    addBox(grp, .032, bandH * 1.05, .055, i % 3 === 0 ? gold : bright, .004, 0, 0);
    addBox(grp, .018, bandH * .55, .026, dark, .028, 0, 0);
    const bolt = addCylinder(grp, .009 * k, .009 * k, .05, dark, .038, 0, 0, 8); bolt.rotation.z = -PI / 2;
  }
  // 包带爆炸螺栓 / 火工品接头
  [.04, PI + .04].forEach((a, ix) => {
    const grp = radialGroup(g, a, R1, h / 2 - bandH * .78);
    addBox(grp, .06, bandH * 1.12, .085, dark, .018, 0, 0);
    addBox(grp, .05, bandH * .55, .04, bright, .048, 0, 0);
    const pyro = addCylinder(grp, .026, .026, .16, orangeMat('paf_pyro', '#d06a2a'), .062, 0, 0, 16); pyro.rotation.x = PI / 2;
    const cap = addCylinder(grp, .014, .014, .05, bright, .062, 0, .095, 12); cap.rotation.x = PI / 2;
    addTube(grp, [[.062, 0, -.09], [.06, -.06, -.13], [.02, -.18, -.10]], .007, gold, 16, 6);
  });
  // 加强箍
  const bands = d.id === 'pafS' ? 0 : 2;
  for (let b = 0; b < bands; b++) {
    const y = coneY0 + (coneY1 - coneY0) * (b === 0 ? .28 : .72), rr = rAt(y);
    addRing(g, rr - .004, .016 * k, y, bright, 96);
    addBoltRing(g, rr + .002, y, Math.max(28, Math.round(rr * 34)), .009 * k, dark);
  }
  // 轻量化桁条
  const nRib = d.id === 'pafS' ? 10 : d.id === 'pafM' ? 12 : 16;
  for (let i = 0; i < nRib; i++) {
    const a = i * PI * 2 / nRib + PI / nRib;
    addConeRib(g, a, coneY0, coneY1, coneR0, coneR1, .014 * k, .020 * k, i % 4 === 0 ? bright : steel);
  }
  // 减重孔
  const rows = d.id === 'pafS' ? [[.38, 3], [.68, 3]] : d.id === 'pafM' ? [[.30, 4], [.55, 4], [.79, 3]] : [[.24, 5], [.44, 5], [.64, 4], [.85, 3]];
  const holeR = Math.max(.022, R0 * .038);
  rows.forEach((row, ri) => {
    const y = coneY0 + (coneY1 - coneY0) * row[0], rr = rAt(y);
    for (let j = 0; j < row[1]; j++) {
      const a = (j + .5) * PI * 2 / row[1] + ri * .18;
      const grp = coneFrame(g, a, y, rr + .004, tilt);
      const disc = addCylinder(grp, holeR, holeR, .014, dark, .004, 0, 0, 16); disc.rotation.z = -PI / 2;
      addRingAxis(grp, holeR, .006, .011, 0, 0, bright, 'x', 20);
    }
  });
  // 脐带支架
  const umbil = d.id === 'pafL' ? 2 : 1;
  for (let i = 0; i < umbil; i++) {
    const a = 1.15 + i * PI;
    const y = coneY0 + (coneY1 - coneY0) * .46, rr = rAt(y) + .015;
    const grp = radialGroup(g, a, rr, y);
    addBox(grp, .075, .15, .10, dark, .03, 0, 0);
    addBox(grp, .045, .09, .07, steel, .07, .015, 0);
    const con = addCylinder(grp, .026, .026, .05, i ? gold : bright, .105, .02, 0, 14); con.rotation.z = -PI / 2;
    addTube(grp, [[.06, -.06, .02], [.04, -.22 * h, .05], [.0, -.44 * h, .09]], .009, dark, 22, 6);
  }
  // 线束管
  [2.2, 4.45].forEach((a, idx) => {
    const pts = [];
    for (let j = 0; j <= 4; j++) {
      const y = coneY0 + (coneY1 - coneY0) * j / 4, rr = rAt(y) + .014 * k;
      pts.push([Math.cos(a) * rr, y, Math.sin(a) * rr]);
    }
    addTube(g, pts, .009 * k, idx ? dark : steel, 30, 6);
    for (const t of [.2, .55, .85]) {
      const y = coneY0 + (coneY1 - coneY0) * t, rr = rAt(y) + .014 * k;
      addBox(g, .036 * k, .03, .045 * k, dark, Math.cos(a) * rr, y, Math.sin(a) * rr).rotation.y = -a;
    }
  });
  // 铭牌 / MLI 补丁
  const lb = radialGroup(g, .8, R0 - .004, -h / 2 + endH * .5);
  addBox(lb, .014, .05 * Math.max(.8, h * 2), .14, bright, 0, 0, 0);
  addBox(lb, .016, .012, .11, dark, .002, .01, 0);
  [[3.25, .22], [5.25, .68]].forEach(p => {
    const y = coneY0 + (coneY1 - coneY0) * p[1], rr = rAt(y) + .004;
    const grp = coneFrame(g, p[0], y, rr, tilt);
    addBox(grp, .012, (coneY1 - coneY0) * .28, Math.max(.08, h * .20), gold, 0, 0, 0);
  });
}
/* ---------- 电源：MMRTG / 电池 ORU ---------- */
function makeRtg(d, g) {
  const r = d.r, h = d.h;
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), copper = R.copper();
  const caseMat = RM('rtg_case', d.c || '#3a3f47', .58, .40, paintTexture(d.c || '#3a3f47', 'fine'), { bumpMap: tkBump(), bumpScale: .014 });
  const genR = r * .60, finR = r, genLen = h * .55, genX = h * .61;
  const b = cl(r * .045, .010, .018);
  // 安装法兰（挂载面法向 +X）
  addCylinder(g, r * .50, r * .50, .04, steel, .02, 0, 0, 36).rotation.z = -PI / 2;
  addBoltCircle(g, .04 - b * .21, 0, 0, r * .38, 8, b, bright, 1, 0, 0);
  addRingAxis(g, r * .50, .010, .041, 0, 0, dark, 'x', 40);
  addCylinder(g, r * .36, r * .40, .06, dark, .07, 0, 0, 28).rotation.z = -PI / 2;
  addBoltRingX(g, .065, r * .39, 12, b * .8, bright);
  // 吊臂与斜撑
  addBox(g, .26, .075, .095, carbonMat(), .18, 0, 0);
  addBox(g, .03, .12, .13, bright, .045, 0, 0);
  for (const sy of [-1, 1]) addStrut(g, [.055, sy * .11, 0], [.20, sy * .045, 0], .013, steel);
  for (const sz of [-1, 1]) addStrut(g, [.055, 0, sz * .115], [.20, 0, sz * .05], .013, steel);
  addCylinder(g, .055, .065, .06, bright, .305, 0, 0, 24).rotation.z = -PI / 2;
  addRingAxis(g, .062, .010, .335, 0, 0, dark, 'x', 32);
  addCylinder(g, .038, .038, .10, steel, .31, 0, 0, 16).rotation.z = -PI / 2;
  // 发电机本体（MMRTG）
  const body = addCylinder(g, genR, genR, genLen, caseMat, genX, 0, 0, 48);
  body.rotation.z = -PI / 2;
  addCylinder(g, genR * .84, genR * 1.01, .05, steel, genX - genLen * .5, 0, 0, 40).rotation.z = -PI / 2;
  addCylinder(g, genR * 1.01, genR * .84, .05, steel, genX + genLen * .5, 0, 0, 40).rotation.z = -PI / 2;
  addSphere(g, .055, genR * .78, genR * .78, bright, genX + genLen * .5 + .03, 0, 0, 24, 14);
  addRingAxis(g, genR * 1.015, .014, genX - genLen * .38, 0, 0, steel, 'x', 48);
  addRingAxis(g, genR * 1.015, .014, genX + genLen * .38, 0, 0, steel, 'x', 48);
  addRingAxis(g, genR * 1.020, .011, genX - genLen * .14, 0, 0, dark, 'x', 48);
  addRingAxis(g, genR * 1.020, .011, genX + genLen * .14, 0, 0, dark, 'x', 48);
  addBoltRingX(g, genX - genLen * .45, genR * 1.02, 20, b * .8, bright);
  addBoltRingX(g, genX + genLen * .45, genR * 1.02, 20, b * .8, bright);
  // 金箔热控套
  addCylinder(g, genR * 1.012, genR * 1.012, genLen * .16, gold, genX - genLen * .28, 0, 0, 44, true).rotation.z = -PI / 2;
  addRingAxis(g, genR * 1.020, .008, genX - genLen * .36, 0, 0, dark, 'x', 40);
  addRingAxis(g, genR * 1.020, .008, genX - genLen * .20, 0, 0, dark, 'x', 40);
  // 八片径向散热鳍片
  const finLen = genLen * .93, finIn = genR * .82, finOut = finR;
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4, rm = (finIn + finOut) * .5;
    const fin = addBox(g, finLen, finOut - finIn, .012, caseMat, genX, Math.cos(a) * rm, Math.sin(a) * rm);
    fin.rotation.x = a;
    const tip = addBox(g, finLen, .012, .034, steel, genX, Math.cos(a) * (finOut - .007), Math.sin(a) * (finOut - .007));
    tip.rotation.x = a;
    addBox(g, finLen * .34, finOut - finIn * .9, .014, dark, genX - finLen * .5 + finLen * .17, Math.cos(a) * rm, Math.sin(a) * rm).rotation.x = a;
  }
  addRingAxis(g, finOut - .02, .010, genX - finLen * .28, 0, 0, bright, 'x', 72);
  addRingAxis(g, finOut - .02, .010, genX + finLen * .28, 0, 0, bright, 'x', 72);
  // 电缆、接头与固定卡箍
  addBox(g, .06, .06, .06, steel, .36, .15, .10);
  addTube(g, [[.36, .15, .10], [.30, .18, .16], [.20, .14, .12], [.10, .09, .09], [.045, .05, .06]], .014, dark, 36, 8);
  for (const x of [.11, .20, .29]) addBox(g, .035, .045, .045, dark, x, x === .29 ? .15 : x === .20 ? .13 : .08, .10);
  const con = addCylinder(g, .026, .032, .05, copper, .36, .19, .10, 12); con.rotation.z = -PI / 2;
  addBoltCircle(g, .41, 0, 0, .05, 6, .008, bright, 1, 0, 0);
  // 侧面标签
  addBox(g, .10, .028, .10, bright, .58, .165, .13);
  addBox(g, .07, .010, .07, dark, .58, .181, .13);
}
function makeBattery(d, g) {
  const r = d.r, h = d.h;
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), copper = R.copper();
  const bodyMat = RM('battery_oru_body', d.c || '#59616b', .45, .40, paintTexture(d.c || '#59616b', 'fine'), { bumpMap: tkBump(), bumpScale: .012 });
  const cellMat = RM('battery_cell_wrap_v3', '#27476b', .42, .34, paintTexture('#27476b'));
  const ledMat = RM('battery_status_led', '#5ab6ff', .30, .25, null, { emissive: '#1f8fff', emissiveIntensity: 1.4 });
  const b = cl(r * .05, .010, .016);
  // 安装支架
  addBox(g, .028, .46, .40, steel, .014, 0, 0);
  addBoltCircle(g, .028 + .006, 0, 0, .165, 8, b, bright, 1, 0, 0);
  for (const sy of [-1, 1]) addBox(g, .10, .035, .30, dark, .075, sy * .15, 0);
  for (const sz of [-1, 1]) addBox(g, .08, .34, .028, dark, .085, 0, sz * .14);
  // 电池箱体
  addBox(g, .62, .42, .37, bodyMat, .43, 0, 0);
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) addBox(g, .64, .028, .028, bright, .43, sy * .215, sz * .19);
  for (const x of [.12, .74]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) addBox(g, .028, .028, .37, bright, x, sy * .215, sz * .19);
  // +Z 侧电芯模块（可见）
  addBox(g, .56, .35, .024, dark, .43, 0, .194);
  for (let i = 0; i < 8; i++) {
    const x = .18 + i * (.52 / 7);
    addBox(g, .048, .28, .020, cellMat, x, 0, .210);
    addBox(g, .030, .022, .012, copper, x, .142, .223);
    addBox(g, .036, .014, .010, bright, x, -.142, .223);
  }
  addBox(g, .52, .018, .014, copper, .43, .120, .224);
  addBox(g, .52, .018, .014, copper, .43, -.120, .224);
  // -Z 侧散热筋
  addBox(g, .55, .34, .02, steel, .43, 0, -.194);
  for (let i = 0; i < 8; i++) {
    const x = .17 + i * (.52 / 7);
    addBox(g, .013, .34, .055, bright, x, 0, -.227);
  }
  addBox(g, .56, .028, .022, dark, .43, .18, -.20);
  addBox(g, .56, .028, .022, dark, .43, -.18, -.20);
  // 提手
  for (const x of [.27, .60]) {
    for (const sz of [-1, 1]) addStrut(g, [x, .215, sz * .12], [x, .292, sz * .12], .012, steel);
    addStrut(g, [x, .292, -.12], [x, .292, .12], .012, steel);
    addStrut(g, [x, .275, -.05], [x, .275, .05], .018, dark);
  }
  // 绑带与金属扣
  for (const x of [.30, .56]) {
    for (const sy of [-1, 1]) addBox(g, .038, .012, .40, dark, x, sy * .222, 0);
    for (const sz of [-1, 1]) addBox(g, .038, .44, .012, dark, x, 0, sz * .196);
    addBox(g, .05, .026, .06, bright, x, .230, 0);
  }
  // MLI 金箔补丁
  addBox(g, .11, .009, .12, gold, .22, .218, .08);
  addBox(g, .11, .009, .12, gold, .62, .218, -.06);
  for (const xx of [.17, .27]) addBox(g, .012, .011, .13, dark, xx, .220, .08);
  // 外端接插件面板
  addBox(g, .026, .30, .26, dark, .75, 0, 0);
  for (const sy of [-1, 1]) {
    const con = addCylinder(g, .042, .048, .07, bright, .80, sy * .075, 0, 20); con.rotation.z = -PI / 2;
    addRingAxis(g, .046, .008, .835, sy * .075, 0, copper, 'x', 24);
  }
  addBox(g, .04, .07, .10, bodyMat, .775, 0, .085);
  addBoltCircle(g, .764, 0, 0, .105, 8, .009, bright, 1, 0, 0);
  // 状态指示灯
  for (const sy of [-1, 1]) {
    addBox(g, .02, .036, .036, dark, .765, sy * .14, .08);
    addSphere(g, .011, .011, .011, ledMat, .778, sy * .14, .08, 8, 6);
  }
  // 外部电缆
  addTube(g, [[.78, -.12, .08], [.765, -.20, .11], [.60, -.222, .17], [.30, -.222, .17]], .009, dark, 28, 6);
  for (const x of [.42, .63]) addBox(g, .035, .025, .03, bright, x, -.222, .17);
  // 标签
  addBox(g, .13, .012, .07, bright, .43, .218, -.10);
  addBox(g, .10, .014, .018, dark, .43, .221, -.10);
  addBox(g, .07, .014, .012, dark, .43, .222, -.085);
}
/* ---------- 科学载荷：多光谱相机舱 / 磁强计探杆 / 钻探取样臂 ---------- */
function makeSpecCam(d, g) {
  const h = d.h, topR = portRadius(d, 'top'), botR = portRadius(d, 'bottom');
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), glass = R.glass(), white = R.white();
  const shellMat = RM('spec_cam_shell', d.c || '#d7dde5', .34, .42, paintTexture(d.c || '#d7dde5', 'fine'), { bumpMap: tkBump(), bumpScale: .012 });
  const radMat = RM('spec_cam_radiator', '#e4e9ef', .46, .30, BM);
  const hoodMat = RM('spec_cam_hood', '#1a1e24', .38, .42, paintTexture('#1a1e24'), { side: T.DoubleSide });
  const baseH = .11;
  let prof = [[.34, -h / 2], [botR, -h / 2], [botR, -h / 2 + baseH * .35], [botR * .93, -h / 2 + baseH], [.34, -h / 2 + baseH], [.34, -h / 2]];
  const base = lathe(g, prof, RM('spec_cam_mount', '#8e98a4', .62, .34, BM), 0, 0, 0, 112, 'octocam-mounting-ring');
  base.material.side = T.DoubleSide;
  const R8 = botR * .93, apothem = R8 * Math.cos(PI / 8), bodyBot = -h / 2 + baseH, bodyTop = bodyBot + .98, yc = (bodyBot + bodyTop) * .5;
  makePartMesh(g, new T.CylinderGeometry(R8, R8, .98, 8, 1, false, PI / 8), shellMat, 0, yc, 0).name = 'octagonal-instrument-bay';
  const bSize = cl(botR * .022, .012, .028);
  addBoltCircle(g, 0, -h / 2 + bSize * .21, 0, botR * .90, 40, bSize, bright, 0, -1, 0);
  addBoltRing(g, botR - .008, -h / 2 + baseH * .55, 44, bSize * .8, gold);
  addRing(g, botR - .018, .016, -h / 2 + baseH * .85, bright, 96);
  // 八根角柱
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * PI / 4;
    addBox(g, .045, .97, .045, dark, Math.cos(a) * R8 * .995, yc, Math.sin(a) * R8 * .995).rotation.y = -a;
    for (const y of [bodyBot + .06, bodyTop - .06]) addBox(g, .07, .045, .07, bright, Math.cos(a) * R8 * 1.01, y, Math.sin(a) * R8 * 1.01).rotation.y = -a;
  }
  // 八个侧面：散热板 / 百叶 / MLI / 检修门 / 星敏感器
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4, grp = radialGroup(g, a, 0, yc);
    if (i === 0 || i === 4) {
      addBox(grp, .022, .80, .45, radMat, apothem + .008, 0, 0);
      for (let k = 0; k < 8; k++) {
        const lv = addBox(grp, .020, .022, .42, k % 2 ? bright : dark, apothem + .026, -.315 + k * .09, 0);
        lv.rotation.z = .42;
      }
      for (const sy of [-1, 1]) addBox(grp, .032, .035, .47, bright, apothem + .022, sy * .41, 0);
      for (const sz of [-1, 1]) addBox(grp, .032, .82, .028, bright, apothem + .022, 0, sz * .235);
      addBox(grp, .018, .06, .12, bright, apothem + .034, .2, .16);
      addBox(grp, .020, .018, .09, dark, apothem + .036, .2, .16);
    } else if (i === 2 || i === 6) {
      addBox(grp, .012, .76, .42, gold, apothem + .006, 0, 0);
      for (const sy of [-1, 1]) addBox(grp, .016, .028, .44, dark, apothem + .012, sy * .37, 0);
      for (const sz of [-1, 1]) addBox(grp, .016, .78, .026, dark, apothem + .012, 0, sz * .21);
      addBox(grp, .016, .11, .16, bright, apothem + .014, -.18, 0);
    } else if (i === 1 || i === 5) {
      addBox(grp, .02, .62, .34, dark, apothem + .008, 0, 0);
      addBox(grp, .02, .55, .28, white, apothem + .020, 0, 0);
      addBoltCircle(grp, apothem + .034, 0, 0, .19, 8, .009, bright, 1, 0, 0);
      addBox(grp, .026, .055, .10, bright, apothem + .032, .18, 0);
    } else {
      addBox(grp, .018, .62, .34, shellMat, apothem + .006, 0, 0);
      for (let k = 0; k < 4; k++) addBox(grp, .022, .02, .32, dark, apothem + .016, -.22 + k * .15, 0);
    }
  }
  // 星敏感器（两个，指向侧上方）
  for (const p of [[2, .15, .12, .18], [6, .18, -.10, .16]]) {
    const grp = radialGroup(g, p[0] * PI / 4, 0, yc + p[1] * .6);
    addBox(grp, .08, .10, .10, dark, apothem + .04, 0, p[2]);
    const tube = addCylinder(grp, .045, .055, p[3], dark, apothem + .16, 0, p[2], 24); tube.rotation.z = -PI / 2;
    addRingAxis(grp, .055, .010, apothem + .16 + p[3] * .5, 0, p[2], bright, 'x', 28);
    const lens = addCylinder(grp, .036, .036, .012, glass, apothem + .16 + p[3] * .5 + .004, 0, p[2], 20); lens.rotation.z = -PI / 2;
    addTube(grp, [[apothem + .02, .03, p[2] + .04], [apothem + .05, .08, p[2] + .02]], .006, dark, 12, 5);
  }
  // 顶部过渡至 topR
  prof = [[.01, bodyTop], [R8 * .97, bodyTop], [R8 * .93, bodyTop + .09], [R8 * .85, bodyTop + .21], [R8 * .76, bodyTop + .34], [topR, h / 2], [.01, h / 2]];
  const cap = lathe(g, prof, shellMat, 0, 0, 0, 112, 'instrument-top-cover');
  cap.material.side = T.DoubleSide;
  addRing(g, R8 * .94, .018, bodyTop + .03, dark, 96);
  addRing(g, R8 * .78, .014, bodyTop + .32, bright, 96);
  addBoltCircle(g, 0, h / 2 - .012 * .21, 0, topR * .93, 28, .012, gold, 0, 1, 0);
  addRing(g, topR - .012, .012, h / 2 - .02, dark, 80);
  // 顶部主镜头 + 遮光罩
  addCylinder(g, .175, .195, .035, dark, 0, h / 2 + .008, 0, 48);
  addRing(g, .185, .016, h / 2 + .026, bright, 48);
  const hood = new T.Mesh(new T.CylinderGeometry(.19, .215, .075, 48, 1, true), hoodMat);
  hood.position.set(0, h / 2 + .045, 0); hood.castShadow = true; hood.receiveShadow = true; g.add(hood);
  addRing(g, .192, .009, h / 2 + .084, bright, 48);
  const mainLens = addCylinder(g, .15, .16, .02, glass, 0, h / 2 + .012, 0, 48);
  addRing(g, .15, .010, h / 2 + .026, dark, 48);
  addCylinder(g, .058, .064, .012, R.black(), 0, h / 2 + .024, 0, 32);
  addRing(g, .115, .007, h / 2 + .028, dark, 40);
  // 周围 8 个多孔径镜头
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 2; k++) {
      const a = i * PI / 2 + (k ? PI / 4 : 0), rr = k ? .31 : .30, lr = k ? .045 : .058;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      addCylinder(g, lr, lr + .006, .022, dark, x, h / 2 + .006, z, 24);
      addCylinder(g, lr * .86, lr * .86, .014, glass, x, h / 2 + .020, z, 20);
      addRing(g, lr + .010, .006, h / 2 + .014, bright, 24).position.set(x, h / 2 + .014, z);
      addCylinder(g, lr * .35, lr * .38, .006, R.black(), x, h / 2 + .029, z, 16);
    }
  }
  // 顶盖加强筋与金螺栓补丁
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4;
    addBox(g, .018, .012, .11, bright, Math.cos(a) * .37, h / 2 + .006, Math.sin(a) * .37).rotation.y = -a;
  }
  // 底部过渡加强肋
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * PI / 4;
    addBox(g, .03, .11, .04, bright, Math.cos(a) * botR * .87, -h / 2 + baseH * .55, Math.sin(a) * botR * .87).rotation.y = -a;
  }
  // 标签
  {
    const lb = radialGroup(g, 1.3, 0, -h / 2 + baseH * .52);
    const lr = botR * .98;
    addBox(lb, .012, .05, .16, bright, lr + .003, 0, 0);
    addBox(lb, .014, .016, .11, dark, lr + .006, .01, 0);
  }
}
function makeMagBoom(d, g) {
  const r = d.r, h = d.h;
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), carb = carbonMat();
  const avionics = RM('mag_avionics_box', '#bfc7d1', .45, .36, paintTexture('#bfc7d1', 'fine'));
  const b = cl(r * .055, .008, .02);
  // 安装法兰（法向 +X）
  addCylinder(g, r * .72, r * .72, .04, steel, .02, 0, 0, 36).rotation.z = -PI / 2;
  addBoltCircle(g, .04 - b * .21, 0, 0, r * .56, 8, b, bright, 1, 0, 0);
  addRingAxis(g, r * .72, .012, .041, 0, 0, dark, 'x', 48);
  // 基座电子盒
  addBox(g, .19, .20, .17, avionics, .135, 0, 0);
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) addBox(g, .20, .018, .018, dark, .135, sy * .10, sz * .085);
  for (let i = 0; i < 5; i++) addBox(g, .010, .025, .13, steel, .06 + i * .035, .107, 0);
  addBox(g, .13, .14, .006, gold, .145, -.01, .089);
  addBox(g, .10, .05, .008, gold, .11, .065, -.089);
  addBox(g, .15, .07, .012, bright, .135, -.05, .089);
  addBox(g, .11, .018, .014, dark, .135, -.05, .094);
  addBox(g, .015, .12, .10, dark, .232, 0, 0);
  for (const sy of [-1, 1]) {
    const con = addCylinder(g, .024, .028, .04, bright, .255, sy * .03, 0, 14); con.rotation.z = -PI / 2;
    addRingAxis(g, .027, .006, .278, sy * .03, 0, gold, 'x', 18);
  }
  addSphere(g, .011, .011, .011, R.emissive(), .20, .092, .065, 8, 6);
  // 铰链（轴 Z）
  addCylinder(g, .033, .033, .22, steel, .25, 0, 0, 18).rotation.x = PI / 2;
  for (const z of [-.095, .095]) addBox(g, .065, .10, .02, bright, .25, 0, z);
  // 展开作动器
  addStrut(g, [.15, .10, .07], [.38, .035, .04], .011, steel);
  addStrut(g, [.15, .10, -.07], [.38, .035, -.04], .011, steel);
  addCylinder(g, .020, .020, .10, dark, .23, .078, .06, 12).rotation.z = -1.05;
  // 三角桁架伸杆
  const X0 = .30, X1 = 2.60, nSeg = 14, triR = .050;
  const phi = [PI / 2, PI * 7 / 6, PI * 11 / 6];
  const vY = phi.map(p => Math.cos(p) * triR), vZ = phi.map(p => Math.sin(p) * triR);
  const P = (x, v) => [x, vY[v], vZ[v]];
  const xAt = s => X0 + (X1 - X0) * s / nSeg;
  const long = [], diag = [], nodes = [];
  for (let s = 0; s < nSeg; s++) {
    for (let v = 0; v < 3; v++) {
      long.push([P(xAt(s), v), P(xAt(s + 1), v)]);
      diag.push([P(xAt(s), v), P(xAt(s + 1), (v + 1) % 3)]);
    }
  }
  for (let s = 0; s <= nSeg; s++) for (let v = 0; v < 3; v++) nodes.push(P(xAt(s), v));
  addStrutBundle(g, long, .0065, carb, 6);
  addStrutBundle(g, diag, .0042, bright, 5);
  addInstSpheres(g, nodes, .011, bright, 10, 7);
  // 根部整流/接口
  addCylinder(g, .070, .095, .10, dark, .285, 0, 0, 32).rotation.z = -PI / 2;
  addRingAxis(g, .095, .012, .315, 0, 0, bright, 'x', 40);
  addCylinder(g, .10, .065, .22, gold, .42, 0, 0, 32, true).rotation.z = -PI / 2;
  addRingAxis(g, .095, .008, .345, 0, 0, dark, 'x', 36);
  addRingAxis(g, .075, .008, .515, 0, 0, dark, 'x', 36);
  // 根部三条连接支腿
  for (let v = 0; v < 3; v++) addStrut(g, [.24, vY[v] * .8, vZ[v] * .8], [.34, vY[v] * .45, vZ[v] * .45], .006, steel);
  // 拉丝
  addStrut(g, [.26, .13, .04], [1.25, .05, .02], .003, bright, 4);
  addStrut(g, [.26, .13, -.04], [2.15, .035, -.015], .003, bright, 4);
  addStrut(g, [.26, -.10, .04], [1.9, -.03, .03], .0025, steel, 4);
  // 线束
  addTube(g, [[.25, .075, .035], [.45, .07, .04], [.9, .07, .04], [1.5, .065, .035], [2.0, .06, .03], [2.5, .045, .02]], .008, dark, 50, 6);
  for (let s = 2; s < nSeg; s += 3) addBox(g, .035, .03, .03, bright, xAt(s), .065, .03);
  // 尖端探头 1（轴向前端）
  addCylinder(g, .045, .055, .06, steel, 2.63, 0, 0, 20).rotation.z = -PI / 2;
  addCylinder(g, .034, .038, .16, dark, 2.73, 0, 0, 24).rotation.z = -PI / 2;
  addRingAxis(g, .040, .008, 2.665, 0, 0, gold, 'x', 24);
  addRingAxis(g, .040, .008, 2.775, 0, 0, bright, 'x', 24);
  addSphere(g, .036, .032, .032, bright, 2.815, 0, 0, 16, 10);
  addBox(g, .02, .03, .03, bright, 2.60, .03, 0);
  // 尖端探头 2（侧向短臂）
  addStrut(g, [2.47, .05, 0], [2.47, .19, 0], .007, steel);
  addStrut(g, [2.47, .05, 0], [2.50, .15, .04], .005, bright);
  addCylinder(g, .032, .034, .12, dark, 2.47, .23, 0, 20);
  addRing(g, .035, .007, .30, gold, 20).position.set(2.47, .30, 0);
  addSphere(g, .03, .026, .03, bright, 2.47, .30, 0, 14, 8);
  addTube(g, [[2.47, .18, .01], [2.42, .12, .015], [2.36, .06, .01]], .005, dark, 18, 5);
  // 传感器电缆
  addTube(g, [[2.60, .01, .012], [2.48, .05, .04], [2.36, .055, .03]], .006, gold, 20, 6);
  addBox(g, .12, .035, .010, bright, 1.75, .07, .045);
  addBox(g, .08, .010, .012, dark, 1.75, .074, .052);
}
function makeDrillArm(d, g) {
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), glass = R.glass(), white = R.white();
  const armMat = RM('drill_arm_tube', '#c8cdd4', .42, .40, paintTexture('#c8cdd4', 'fine'));
  const b = .012;
  // 安装法兰与基座转台
  addCylinder(g, .15, .15, .045, steel, .0225, 0, 0, 36).rotation.z = -PI / 2;
  addBoltCircle(g, .045, 0, 0, .115, 8, b, bright, 1, 0, 0);
  addCylinder(g, .10, .12, .08, dark, .085, 0, 0, 28).rotation.z = -PI / 2;
  addBoltRingX(g, .10, .115, 14, .010, bright);
  addBox(g, .12, .18, .16, armMat, .13, 0, 0);
  // 肩关节作动器（轴 Z）
  addCylinder(g, .075, .075, .16, bright, .16, .04, 0, 24).rotation.x = PI / 2;
  addRingAxis(g, .06, .01, .16, .04, .081, dark, 'z', 28);
  addRingAxis(g, .06, .01, .16, .04, -.081, dark, 'z', 28);
  addBoltCircle(g, .16, .04, .084, .052, 8, .009, dark, 0, 0, 1);
  addBoltCircle(g, .16, .04, -.084, .052, 8, .009, dark, 0, 0, -1);
  addStrut(g, [.055, .11, .07], [.21, .23, .05], .020, steel);
  addStrut(g, [.055, .11, .07], [.12, .17, .06], .028, dark);
  addStrut(g, [.055, .11, -.07], [.21, .23, -.05], .020, steel);
  // 大臂（肩 → 肘）
  addBox(g, .42, .072, .09, armMat, .35, .13, 0).rotation.z = .442;
  addBox(g, .30, .012, .094, bright, .35, .155, 0).rotation.z = .442;
  addBox(g, .16, .085, .094, bright, .20, .068, 0).rotation.z = .442;
  addBox(g, .16, .085, .094, bright, .50, .196, 0).rotation.z = .442;
  for (let i = 0; i < 3; i++) {
    const x = .26 + i * .085, y = .13 + (x - .35) * Math.tan(.442);
    for (const z of [-.047, .047]) addBox(g, .045, .022, .006, dark, x, y, z);
  }
  addBox(g, .10, .02, .012, gold, .30, .146, .048).rotation.z = .442;
  // 肘关节
  addCylinder(g, .068, .068, .15, bright, .54, .22, 0, 24).rotation.x = PI / 2;
  addBoltCircle(g, .54, .22, .078, .046, 8, .009, dark, 0, 0, 1);
  addBoltCircle(g, .54, .22, -.078, .046, 8, .009, dark, 0, 0, -1);
  addStrut(g, [.47, .28, .075], [.60, .255, .05], .018, steel);
  addStrut(g, [.47, .28, .075], [.52, .27, .06], .026, dark);
  // 小臂（肘 → 腕）
  addBox(g, .38, .062, .082, armMat, .71, .135, 0).rotation.z = -.464;
  addBox(g, .24, .010, .086, bright, .71, .156, 0).rotation.z = -.464;
  addBox(g, .12, .075, .086, bright, .585, .207, 0).rotation.z = -.464;
  addBox(g, .12, .075, .086, bright, .835, .074, 0).rotation.z = -.464;
  addBox(g, .09, .018, .010, gold, .70, .148, .044).rotation.z = -.464;
  // 腕关节
  addCylinder(g, .048, .048, .13, bright, .88, .05, 0, 20).rotation.x = PI / 2;
  addBoltCircle(g, .88, .05, .068, .032, 6, .008, dark, 0, 0, 1);
  addBoltCircle(g, .88, .05, -.068, .032, 6, .008, dark, 0, 0, -1);
  addStrut(g, [.80, .16, .065], [.90, .11, .05], .015, steel);
  // 工具塔
  addBox(g, .085, .30, .10, armMat, .88, -.12, 0);
  addBox(g, .09, .055, .105, bright, .88, -.04, 0);
  addBox(g, .09, .055, .105, bright, .88, -.20, 0);
  addBox(g, .055, .10, .008, gold, .88, -.12, .055);
  // 螺旋钻
  addCylinder(g, .028, .028, .26, dark, .90, -.16, .05, 16);
  {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, ang = t * PI * 2 * 3.2;
      pts.push([.90 + Math.cos(ang) * .034, -.03 - .26 * t, .05 + Math.sin(ang) * .034]);
    }
    addTube(g, pts, .008, bright, 80, 6);
  }
  addCylinder(g, .028, .008, .05, steel, .90, -.315, .05, 16);
  addRingAxis(g, .034, .008, .90, -.03, .05, dark, 'x', 16);
  // 磨蚀头
  addCylinder(g, .050, .045, .11, RM('drill_abrade', '#6f6a5d', .35, .75, tileTexture()), .86, -.20, -.07, 20);
  addRing(g, .050, .010, -.255, bright, 24).position.set(.86, -.255, -.07);
  for (let i = 0; i < 10; i++) {
    const a = i * PI / 5;
    addSphere(g, .012, .012, .012, dark, .86 + Math.cos(a) * .043, -.255, -.07 + Math.sin(a) * .043, 8, 6);
  }
  // 样品管转盘（9 孔）
  addCylinder(g, .10, .10, .028, steel, .84, -.10, -.155, 32);
  addRing(g, .10, .010, -.114, bright, 32).position.set(.84, -.114, -.155);
  addRing(g, .032, .006, -.085, dark, 16).position.set(.84, -.085, -.155);
  addCylinder(g, .022, .022, .012, dark, .84, -.085, -.155, 14);
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4;
    const x = .84 + Math.cos(a) * .062, z = -.155 + Math.sin(a) * .062;
    addCylinder(g, .020, .020, .012, dark, x, -.085, z, 12);
    addRing(g, .023, .005, -.082, bright, 14).position.set(x, -.082, z);
    if (i < 3) addCylinder(g, .014, .014, .05, white, x, -.062, z, 10);
  }
  addBox(g, .035, .10, .035, dark, .84, -.12, -.135);
  // 相机
  addBox(g, .07, .06, .06, dark, .85, .14, .075);
  const cam = addCylinder(g, .020, .024, .05, glass, .90, .14, .075, 16); cam.rotation.z = -PI / 2;
  addRingAxis(g, .024, .006, .925, .14, .075, bright, 'x', 16);
  addTube(g, [[.85, .17, .06], [.82, .20, .03], [.78, .18, .01]], .006, dark, 14, 5);
  // 线缆软管
  addTube(g, [[.10, .12, .06], [.30, .24, .08], [.54, .30, .06], [.75, .20, .10], [.88, .10, .08]], .012, dark, 46, 8);
  addTube(g, [[.10, .10, -.06], [.30, .20, -.08], [.54, .26, -.06], [.75, .16, -.10], [.88, .08, -.08]], .010, gold, 46, 6);
  for (const p of [[.31, .245, .08], [.55, .305, .06], [.76, .205, .10]]) addBox(g, .035, .035, .035, bright, p[0], p[1], p[2]);
  // 标签
  addBox(g, .10, .035, .010, bright, .32, .145, .049).rotation.z = .442;
  addBox(g, .07, .012, .012, dark, .32, .155, .050).rotation.z = .442;
}
function makeScience(d, g) {
  if (d.id === 'magBoom') { makeMagBoom(d, g); return; }
  if (d.id === 'drillArm') { makeDrillArm(d, g); return; }
  makeSpecCam(d, g);
}
function makePower(d, g) {
  if (d.id === 'battery') { makeBattery(d, g); return; }
  makeRtg(d, g);
}
/* ---------- 空间站舱段：气闸舱 / 充气式居住舱 ---------- */
function makeAirlock(d, g) {
  const r = d.r, h = d.h;
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat();
  const shellMat = RM('airlock_shell', d.c || '#eef1f5', .28, .42, paintTexture(d.c || '#eef1f5', 'fine'), { bumpMap: tkBump(), bumpScale: .010 });
  const BR = r * .92, ringH = .10;
  addCylinder(g, BR, BR, h - ringH * 2.4, shellMat, 0, 0, 0, 96, false);
  // 两端对接环
  for (const sy of [-1, 1]) {
    const y0 = sy * h / 2, y1 = sy * (h / 2 - ringH);
    const prof = [[BR * .60, y0], [r, y0], [r, y1], [BR * .80, y1], [BR * .80, y0], [BR * .60, y0]];
    const ring = lathe(g, prof, bright, 0, 0, 0, 112, 'airlock-docking-ring');
    ring.material.side = T.DoubleSide;
    addCylinder(g, sy > 0 ? r * .80 : BR, sy > 0 ? BR : r * .80, .08, shellMat, 0, sy * (h / 2 - ringH - .04), 0, 96, true);
    const bs = .020;
    addBoltCircle(g, 0, y0 - sy * bs * .21, 0, r * .90, 48, bs, bright, 0, sy, 0);
    addBoltRing(g, r - .012, y1 + sy * ringH * .35, 40, .011, dark);
    addRing(g, r - .014, .013, sy * (h / 2 - ringH * .5), dark, 96);
    addRing(g, BR * .80 + .018, .012, sy * (h / 2 - ringH - .02), dark, 96);
  }
  // 主筒加强环、纵缝与面板框
  addRing(g, BR + .012, .022, -h * .28, dark, 96);
  addRing(g, BR + .012, .022, h * .28, dark, 96);
  addRing(g, BR + .010, .015, -h * .06, steel, 96);
  addRing(g, BR + .010, .015, h * .06, steel, 96);
  addLongSeams(g, BR * .999, h * .78, 12, dark, .006);
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4 + PI / 8;
    addBox(g, .018, h * .72, .05, steel, Math.cos(a) * (BR + .002), 0, Math.sin(a) * (BR + .002)).rotation.y = -a;
  }
  // 大型侧向出舱口（+X 侧）
  {
    const hatch = radialGroup(g, 0, 0, h * .16);
    const hx = BR;
    const frame = addCylinder(hatch, .43, .45, .045, bright, hx + .020, 0, 0, 40); frame.rotation.z = -PI / 2;
    addRingAxis(hatch, .45, .028, hx + .048, 0, 0, bright, 'x', 56);
    const door = addCylinder(hatch, .41, .41, .045, shellMat, hx + .065, 0, 0, 40); door.rotation.z = -PI / 2;
    addBoltCircle(hatch, hx + .088, 0, 0, .385, 24, .012, bright, 1, 0, 0);
    addRingAxis(hatch, .41, .014, hx + .090, 0, 0, dark, 'x', 56);
    // 观察窗
    addCylinder(hatch, .16, .17, .025, dark, hx + .090, .03, 0, 32).rotation.z = -PI / 2;
    addRingAxis(hatch, .165, .015, hx + .102, .03, 0, bright, 'x', 40);
    addCylinder(hatch, .13, .13, .015, R.glass(), hx + .098, .03, 0, 32).rotation.z = -PI / 2;
    addRingAxis(hatch, .085, .008, hx + .107, .03, 0, dark, 'x', 32);
    addSphere(hatch, .015, .045, .020, RM('glass_glint', '#b6dcf4', .25, .16, null, { emissive: '#467da8', emissiveIntensity: .22 }), hx + .108, .07, .04, 12, 8);
    // 锁紧手轮
    addRingAxis(hatch, .075, .014, hx + .10, -.20, 0, gold, 'x', 28);
    for (let k = 0; k < 3; k++) addBox(hatch, .012, .145, .016, bright, hx + .098, -.20, 0).rotation.x = k * PI / 3;
    addSphere(hatch, .024, .024, .024, bright, hx + .10, -.20, 0, 12, 8);
    // 铰链（竖直销轴）
    for (const yy of [-.24, .24]) addBox(hatch, .065, .11, .05, bright, hx + .04, yy, .42);
    addCylinder(hatch, .022, .022, .62, bright, hx + .04, 0, .45, 12);
    // 门锁卡爪
    for (let k = 0; k < 6; k++) {
      const b = k * PI / 3 + .22;
      addBox(hatch, .05, .055, .06, dark, hx + .052, Math.cos(b) * .43, Math.sin(b) * .43);
    }
    addBox(hatch, .012, .06, .18, bright, hx + .094, .30, 0);
    addBox(hatch, .014, .016, .14, dark, hx + .096, .30, 0);
  }
  // 外扶手
  const grabBar = (a, y, span) => {
    const grp = radialGroup(g, a, 0, y);
    addStrut(grp, [BR, span / 2, 0], [BR + .11, span / 2, 0], .018, steel);
    addStrut(grp, [BR, -span / 2, 0], [BR + .11, -span / 2, 0], .018, steel);
    addStrut(grp, [BR + .11, -span / 2, 0], [BR + .11, span / 2, 0], .018, steel);
  };
  grabBar(.95, .35, .48); grabBar(-.95, .35, .48); grabBar(.95, 1.05, .48); grabBar(-.95, 1.05, .48);
  grabBar(1.05, -.65, .48); grabBar(-1.05, -.65, .48); grabBar(4.2, .8, .48); grabBar(4.75, .8, .48);
  grabBar(1.25, 1.35, .45); grabBar(-1.25, 1.35, .45);
  // 舱口下方登乘梯
  {
    const ladder = radialGroup(g, .22, 0, 0);
    for (const z of [-.20, .20]) {
      addStrut(ladder, [BR + .10, -h * .34, z], [BR + .10, h * .20, z], .016, steel);
      for (const y of [-h * .30, h * .16]) addStrut(ladder, [BR - .01, y, z], [BR + .10, y, z], .012, dark);
    }
    for (let y = -h * .30; y <= h * .18; y += .17) addStrut(ladder, [BR + .11, y, -.20], [BR + .11, y, .20], .012, steel);
  }
  // 两台高压气瓶
  [2.0, 2.7].forEach((a, idx) => {
    const grp = radialGroup(g, a, BR + .21, -.05);
    const tankMat = RM('airlock_tank_mat', '#e4e9ef', .56, .34, paintTexture('#e4e9ef'));
    addCylinder(grp, .19, .19, 1.25, tankMat, 0, 0, 0, 36);
    addSphere(grp, .19, .085, .19, tankMat, 0, .625, 0, 24, 12);
    addSphere(grp, .19, .085, .19, tankMat, 0, -.625, 0, 24, 12);
    addRing(grp, .198, .020, .34, bright, 40);
    addRing(grp, .198, .020, -.34, bright, 40);
    addCylinder(grp, .195, .195, .10, gold, 0, -.15, 0, 36, true);
    addCylinder(grp, .05, .06, .10, bright, 0, .72, 0, 16);
    addRing(grp, .07, .012, .78, dark, 24);
    addTube(grp, [[0, .78, 0], [0, .86, 0], [-.06, .88, .02], [-.19, .70, .02], [-.20, .40, .02]], .012, dark, 22, 6);
    for (const yy of [-.42, .40]) addBox(grp, .12, .10, .34, dark, -.135, yy, 0);
    addBox(grp, .18, .07, .025, bright, -.135, 0, .11);
    addBox(grp, .18, .07, .025, bright, -.135, 0, -.11);
    addBox(grp, .10, .05, .012, bright, .12, .42, 0);
    addBox(grp, .03, .24, .012, idx ? dark : bright, .185, 0, 0);
  });
  // 照明灯
  [[.4, 1.0], [-.55, -.85], [3.9, .55]].forEach(p => {
    const grp = radialGroup(g, p[0], BR + .005, p[1]);
    addBox(grp, .06, .09, .11, dark, .02, 0, 0);
    addSphere(grp, .028, .028, .028, R.emissive(), .06, 0, 0, 12, 8);
    addStrut(grp, [.05, .055, .05], [.085, .055, .05], .006, bright);
    addStrut(grp, [.085, .055, .05], [.085, -.055, .05], .006, bright);
    addStrut(grp, [.05, -.055, .05], [.085, -.055, .05], .006, bright);
  });
  // 脐带面板
  {
    const grp = radialGroup(g, 1.75, 0, -.75);
    addBox(grp, .05, .32, .22, dark, BR + .03, 0, 0);
    addBox(grp, .025, .26, .16, steel, BR + .06, 0, 0);
    [[.07, .05, R.blue()], [-.07, .05, bright], [.07, -.05, gold], [-.07, -.05, steel]].forEach(c => {
      const con = addCylinder(grp, .022, .022, .05, c[2], BR + .085, c[0], c[1], 14); con.rotation.z = -PI / 2;
    });
    addTube(grp, [[BR + .03, -.16, .07], [BR + .03, -.30, .09], [BR + .02, -.60, .12]], .010, dark, 22, 6);
    addBox(grp, .012, .05, .14, bright, BR + .075, .11, 0);
  }
  // 散热毯与金箔补丁
  {
    const grp = radialGroup(g, 3.25, 0, .3);
    addBox(grp, .022, h * .42, .62, RM('airlock_blanket', '#dfe4ea', .32, .55, paintTexture('#dfe4ea', 'fine'), { bumpMap: tkBump(), bumpScale: .02 }), BR + .015, 0, 0);
    for (let k = 0; k < 6; k++) addBox(grp, .026, .018, .64, k % 2 ? dark : bright, BR + .030, -h * .18 + k * h * .072, 0);
    addBox(grp, .026, h * .16, .18, gold, BR + .028, -h * .12, .15);
    for (const z of [-.29, .29]) addBox(grp, .026, h * .44, .022, dark, BR + .025, 0, z);
    for (const y of [-h * .2, h * .2]) {
      addStrut(grp, [BR, y, -.25], [BR + .03, y, -.25], .012, steel);
      addStrut(grp, [BR, y, .25], [BR + .03, y, .25], .012, steel);
    }
  }
  // 小型天线与检修口
  [.8, -2.45].forEach(a => {
    const grp = radialGroup(g, a, 0, h * .30);
    addBox(grp, .06, .10, .10, dark, BR + .03, 0, 0);
    addStrut(grp, [BR + .05, 0, 0], [BR + .26, .14, 0], .012, steel);
    addSphere(grp, .04, .025, .04, bright, BR + .27, .16, 0, 14, 8);
    addTube(grp, [[BR + .04, 0, 0], [BR + .04, -.12, 0], [BR + .02, -.28, 0]], .008, dark, 14, 5);
  });
  {
    const grp = radialGroup(g, -1.35, 0, h * .02);
    addBox(grp, .014, .22, .40, steel, BR + .012, 0, 0);
    addBox(grp, .016, .05, .34, dark, BR + .016, .05, 0);
    addBox(grp, .016, .03, .30, dark, BR + .016, -.035, 0);
    addBox(grp, .012, .12, .14, gold, BR + .014, .09, -.21);
    addBoltCircle(grp, BR + .026, 0, 0, .16, 8, .009, bright, 1, 0, 0);
  }
  // 顶部小型对接附件与金箔
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4;
    addBox(g, .08, .05, .12, dark, Math.cos(a) * r * .78, h / 2 - .035, Math.sin(a) * r * .78).rotation.y = -a;
  }
  addBoltCircle(g, 0, h / 2 - .035, 0, r * .69, 12, .014, bright, 0, 1, 0);
}
function makeBeamHab(d, g) {
  const r = d.r, h = d.h;
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat();
  const fabric = clothMat('beam_hab', d.c || '#e8e6dc', '#d7d2c2', '#f5f1e6', .86, .03);
  const strapMat = clothMat('beam_strap', '#b7b09f', '#a49d8b', null, .84, .04);
  const threadMat = clothMat('beam_thread', '#d9d1bd', '#c9c0a9', null, .88, .02);
  const sh = [
    [.94, -h / 2 + .05], [1.02, -h / 2 + .15], [1.10, -h / 2 + .38], [1.16, -h / 2 + .74], [1.20, -h / 2 + 1.12],
    [1.215, -h / 2 + 1.40], [1.215, h / 2 - 1.40], [1.20, h / 2 - 1.12], [1.16, h / 2 - .74], [1.10, h / 2 - .38],
    [1.02, h / 2 - .15], [.94, h / 2 - .05]
  ];
  const shellR = y => {
    if (y <= sh[0][1]) return sh[0][0];
    for (let i = 0; i < sh.length - 1; i++) {
      if (y <= sh[i + 1][1]) {
        const t = (y - sh[i][1]) / (sh[i + 1][1] - sh[i][1]);
        return sh[i][0] + (sh[i + 1][0] - sh[i][0]) * t;
      }
    }
    return sh[sh.length - 1][0];
  };
  const shell = lathe(g, sh, fabric, 0, 0, 0, 128, 'beam-inflatable-hab-shell');
  shell.material.side = T.DoubleSide;
  // 两端硬质对接环
  for (const sy of [-1, 1]) {
    const y0 = sy * h / 2, y1 = sy * (h / 2 - .12);
    const prof = [[.86, y0], [r, y0], [r, y1], [.90, y1], [.90, y0], [.86, y0]];
    const ring = lathe(g, prof, RM('beam_end_ring', '#bcc4ce', .66, .32, BM), 0, 0, 0, 112, 'beam-hard-end-ring');
    ring.material.side = T.DoubleSide;
    const bs = .018;
    addBoltCircle(g, 0, y0 - sy * bs * .21, 0, r * .91, 44, bs, bright, 0, sy, 0);
    addBoltRing(g, r - .010, y1 + sy * .05, 40, .011, dark);
    addRing(g, r - .012, .012, sy * (h / 2 - .025), dark, 96);
    addBoltRing(g, r - .014, y1 + sy * .04, 36, .010, bright);
    addCylinder(g, 1.00, 1.04, .12, RM('beam_clamp', '#7a828c', .60, .38, BM), 0, sy * (h / 2 - .17), 0, 96, true);
    addBoltRing(g, 1.005, sy * (h / 2 - .17), 36, .012, bright);
    addRing(g, .985, .026, sy * (h / 2 - .075), strapMat, 96);
  }
  // 五道环形加强带
  const bandYs = [-h * .30, -h * .15, 0, h * .15, h * .30];
  bandYs.forEach((y, bi) => {
    const rr = shellR(y) + .004;
    addRing(g, rr, .022, y, strapMat, 128);
    for (let k = 0; k < 6; k++) {
      const a = k * PI / 3 + (bi % 2 ? .35 : 0);
      const grp = radialGroup(g, a, rr + .010, y);
      addBox(grp, .032, .050, .070, bright, 0, 0, 0);
      addBox(grp, .018, .030, .045, dark, .020, 0, 0);
    }
  });
  // 纵向束缚带
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4 + PI / 8;
    for (let k = 0; k < sh.length - 1; k++) {
      const y0 = sh[k][1] + .03, y1 = sh[k + 1][1] - .03;
      if (y1 - y0 < .05) continue;
      addConeRib(g, a, y0, y1, shellR(y0) + .004, shellR(y1) + .004, .052, .012, strapMat);
    }
  }
  // 缝线
  [-h * .225, -h * .075, h * .075, h * .225].forEach(y => {
    addRing(g, shellR(y) + .007, .004, y, threadMat, 128);
  });
  // 侧面舱门
  {
    const doorY = -.15, Rs = shellR(doorY);
    const grp = radialGroup(g, 0, 0, doorY);
    addBox(grp, .05, .92, .70, RM('beam_door', '#dfe1dc', .28, .42, paintTexture('#dfe1dc')), Rs + .050, 0, 0);
    addBox(grp, .08, .82, .60, dark, Rs - .005, 0, 0);
    addBox(grp, .03, .06, .80, dark, Rs + .070, .48, 0);
    addBox(grp, .03, .06, .80, dark, Rs + .070, -.48, 0);
    addBox(grp, .03, .98, .06, dark, Rs + .070, 0, .36);
    addBox(grp, .03, .98, .06, dark, Rs + .070, 0, -.36);
    addBoltCircle(grp, Rs + .080, 0, 0, .30, 12, .009, bright, 1, 0, 0);
    // 观察窗
    addCylinder(grp, .13, .13, .04, dark, Rs + .075, .15, 0, 28).rotation.z = -PI / 2;
    addRingAxis(grp, .135, .014, Rs + .095, .15, 0, bright, 'x', 32);
    addCylinder(grp, .105, .105, .03, R.glass(), Rs + .090, .15, 0, 28).rotation.z = -PI / 2;
    addSphere(grp, .012, .035, .015, RM('glass_glint', '#b6dcf4', .25, .16, null, { emissive: '#467da8', emissiveIntensity: .22 }), Rs + .108, .19, .03, 12, 8);
    // 铰链与把手
    for (const yy of [-.25, .25]) addBox(grp, .06, .12, .05, bright, Rs + .035, yy, .41);
    addCylinder(grp, .020, .020, .72, bright, Rs + .035, 0, .43, 12);
    addStrut(grp, [Rs + .10, -.05, -.30], [Rs + .10, -.05, -.20], .015, steel);
    addStrut(grp, [Rs + .10, -.05, -.20], [Rs + .10, .05, -.20], .015, steel);
    addBox(grp, .010, .10, .18, bright, Rs + .082, -.30, 0);
    addBox(grp, .012, .022, .13, dark, Rs + .084, -.30, 0);
  }
  // 外扶手
  const grab = (a, y, span) => {
    const grp = radialGroup(g, a, 0, y), rr = shellR(y) + .02;
    addStrut(grp, [rr, span / 2, 0], [rr + .10, span / 2, 0], .016, steel);
    addStrut(grp, [rr, -span / 2, 0], [rr + .10, -span / 2, 0], .016, steel);
    addStrut(grp, [rr + .10, -span / 2, 0], [rr + .10, span / 2, 0], .016, steel);
  };
  grab(.95, .35, .5); grab(-.95, .35, .5); grab(1.05, -.85, .5); grab(-1.05, -.85, .5);
  grab(2.6, .55, .5); grab(-2.6, .55, .5); grab(3.6, .55, .5); grab(3.14, -.5, .5);
  // 小散热器
  {
    const y = .35, Rs = shellR(y), grp = radialGroup(g, PI, 0, y);
    addBox(grp, .04, 1.0, .50, RM('beam_radiator', '#e7ecf1', .45, .30, BM), Rs + .05, 0, 0);
    for (let k = 0; k < 6; k++) addBox(grp, .022, .92, .022, k % 2 ? bright : dark, Rs + .072, 0, -.20 + k * .08);
    for (const sy of [-1, 1]) addBox(grp, .03, .04, .52, bright, Rs + .072, sy * .50, 0);
    for (const y2 of [-.35, .35]) {
      addStrut(grp, [Rs, y2, .2], [Rs + .05, y2, .2], .012, steel);
      addStrut(grp, [Rs, y2, -.2], [Rs + .05, y2, -.2], .012, steel);
    }
    addBox(grp, .012, .16, .42, gold, Rs + .012, .35, 0);
  }
  // MLI 金箔补丁
  [[-2.25, .55], [2.35, -.35], [-1.7, -.95]].forEach(p => {
    const y = p[1], Rs = shellR(y), grp = radialGroup(g, p[0], 0, y);
    addBox(grp, .012, .36, .30, gold, Rs + .012, 0, 0);
    for (const sy of [-1, 1]) addBox(grp, .014, .018, .32, dark, Rs + .015, sy * .17, 0);
  });
  // 端部接口阀组
  for (const sy of [-1, 1]) {
    const grp = radialGroup(g, sy > 0 ? 1.5 : 4.7, 0, sy * (h / 2 - .30));
    const Rs = shellR(sy * (h / 2 - .30));
    addBox(grp, .10, .16, .14, dark, Rs + .05, 0, 0);
    addBox(grp, .06, .09, .09, bright, Rs + .115, 0, 0);
    const con = addCylinder(grp, .03, .03, .06, gold, Rs + .16, .02, 0, 14); con.rotation.z = -PI / 2;
    addTube(grp, [[Rs + .06, -sy * .08, .06], [Rs + .04, -sy * .22, .10], [Rs + .01, -sy * .45, .13]], .010, dark, 20, 6);
  }
  // 铭牌
  {
    const y = .8, Rs = shellR(y), grp = radialGroup(g, 2.0, 0, y);
    addBox(grp, .012, .12, .36, bright, Rs + .012, 0, 0);
    addBox(grp, .014, .03, .30, dark, Rs + .014, .02, 0);
    addBox(grp, .014, .02, .24, dark, Rs + .014, -.025, 0);
  }
}
/* ---------- 回收：着陆缓冲气囊 / 充气式减速罩 ---------- */
function makeAirbag(d, g) {
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat();
  const orange = clothMat('airbag_orange', '#e8a13a', '#d4862a', '#f2e4c4', .62, .06);
  const pale = clothMat('airbag_white', '#eae4d5', '#d7cfbb', '#ffffff', .66, .05);
  const strap = clothMat('airbag_strap', '#4d4a44', '#3d3a35', null, .80, .05);
  const b = .011;
  // 安装座
  addCylinder(g, .21, .21, .045, steel, .0225, 0, 0, 36).rotation.z = -PI / 2;
  addBoltCircle(g, .045, 0, 0, .16, 8, b, bright, 1, 0, 0);
  addRingAxis(g, .21, .012, .046, 0, 0, dark, 'x', 40);
  // 吊臂与角撑
  addBox(g, .26, .075, .11, carbonMat(), .17, 0, 0);
  for (const sy of [-1, 1]) addStrut(g, [.055, sy * .09, 0], [.22, sy * .038, 0], .012, steel);
  for (const sz of [-1, 1]) addStrut(g, [.055, 0, sz * .09], [.22, 0, sz * .045], .012, steel);
  addCylinder(g, .075, .085, .06, bright, .31, 0, 0, 24).rotation.z = -PI / 2;
  addBoltRingX(g, .33, .085, 12, .010, bright);
  // 气瓶 ×2（沿 +X 布置）
  for (const sy of [-1, 1]) {
    const tankMat = RM('airbag_tank', '#d8dee6', .60, .32, BM);
    addCylinder(g, .055, .055, .30, tankMat, .19, sy * .14, 0, 20).rotation.z = -PI / 2;
    addSphere(g, .03, .055, .055, tankMat, .34, sy * .14, 0, 16, 10);
    addSphere(g, .03, .055, .055, tankMat, .04, sy * .14, 0, 16, 10);
    addCylinder(g, .028, .028, .055, bright, .385, sy * .14, 0, 14).rotation.z = -PI / 2;
    addRing(g, .043, .009, 0, gold, 20).position.set(.30, sy * .14, 0);
    addBox(g, .025, .12, .03, dark, .16, sy * .14, 0);
    addTube(g, [[.39, sy * .14, 0], [.42, sy * .12, 0], [.48, sy * .07, .02], [.55, sy * .04, .03]], .010, dark, 20, 6);
    addBox(g, .10, .03, .012, bright, .20, sy * .075, 0);
  }
  // 气囊组：中央鼓胀囊 + 六瓣外围囊
  const bagX = .68;
  const centerBag = addSphere(g, .27, .27, .27, orange, bagX + .01, 0, 0, 28, 18);
  addRingAxis(g, .272, .012, bagX + .01, 0, 0, strap, 'x', 40);
  addRingAxis(g, .268, .008, bagX + .01, 0, 0, pale, 'z', 32); // 经线带
  const lobes = [[orange, .27, .21], [pale, .27, .21], [orange, .27, .21], [pale, .27, .21], [orange, .27, .21], [pale, .27, .21]];
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3 + PI / 6, ly = Math.cos(a) * lobes[i][1], lz = Math.sin(a) * lobes[i][1];
    addSphere(g, lobes[i][2], lobes[i][2], lobes[i][2], lobes[i][0], bagX, ly, lz, 22, 14);
    addRingAxis(g, lobes[i][2] * 1.005, .011, bagX, ly, lz, strap, 'x', 26);
    addRingAxis(g, lobes[i][2] * 1.005, .008, bagX, ly, lz, lobes[i][0] === orange ? pale : strap, 'y', 22);
  }
  // 外围约束带与纵向拉索
  [bagX - .07, bagX + .07].forEach(x => addRingAxis(g, .487, .013, x, 0, 0, strap, 'x', 48));
  for (const a of [PI / 6, PI / 2, 5 * PI / 6, 7 * PI / 6, 3 * PI / 2, 11 * PI / 6]) {
    const y0 = Math.cos(a) * .50, z0 = Math.sin(a) * .50;
    addStrut(g, [bagX - .14, y0 * .92, z0 * .92], [bagX + .14, y0 * .92, z0 * .92], .006, strap);
  }
  // 拉索
  for (const ay of [-1, 1]) for (const az of [-1, 1]) {
    addStrut(g, [.31, ay * .08, az * .08], [.52, ay * .23, az * .23], .006, steel);
    addRing(g, .020, .006, 0, bright, 12).position.set(.31, ay * .08, az * .08);
    addRing(g, .024, .006, 0, bright, 12).position.set(.52, ay * .23, az * .23);
  }
  // 充气汇流接头与标签
  addBox(g, .06, .07, .07, dark, .36, 0, 0);
  addCylinder(g, .026, .030, .05, bright, .40, 0, 0, 14).rotation.z = -PI / 2;
  addBox(g, .12, .05, .012, bright, .17, .0, .058);
  addBox(g, .09, .014, .014, dark, .17, .005, .062);
  addBox(g, .07, .012, .014, dark, .17, -.015, .062);
  addBox(g, .02, .06, .08, gold, .12, .04, -.06);
  // 囊体上的金箔补丁
  addRingAxis(g, .264, .007, bagX - .06, 0, 0, gold, 'x', 36);
}
function makeInflatableDecel(d, g) {
  const h = d.h, r = d.r, h2 = h / 2;
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat();
  const tps = clothMat('loftid_tps', '#b5552b', '#9b4522', '#d8a26a', .78, .03);
  const tpsDark = clothMat('loftid_tps_dark', '#2f2925', '#211d1b', '#4a3f36', .84, .03);
  const strapMat = clothMat('loftid_strap', '#d9ceb8', '#c8bda6', null, .84, .03);
  const ringMat = clothMat('loftid_ring', '#c26231', '#aa4f26', '#e1b07c', .76, .03);
  // 顶部硬安装环
  const ringR = RM('loftid_mount_ring', '#aeb6c1', .66, .32, BM);
  const rp = [[.80, h2], [r, h2], [r, h2 - .075], [1.14, h2 - .13], [.88, h2 - .13], [.84, h2 - .075], [.80, h2]];
  const ring = lathe(g, rp, ringR, 0, 0, 0, 112, 'loftid-hard-mount-ring');
  ring.material.side = T.DoubleSide;
  const bs = .018;
  addBoltCircle(g, 0, h2 - bs * .21, 0, r * .89, 44, bs, bright, 0, 1, 0);
  addBoltRing(g, r - .012, h2 - .045, 40, .011, dark);
  addRing(g, r - .014, .012, h2 - .020, dark, 96);
  addRing(g, .84, .014, h2 - .075, dark, 72);
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6 + PI / 12;
    addBox(g, .03, .11, .05, bright, Math.cos(a) * 1.08, h2 - .10, Math.sin(a) * 1.08).rotation.y = -a;
  }
  [[.4, .18], [2.3, -.16], [4.4, .1]].forEach(p => {
    const grp = radialGroup(g, p[0], r - .012, h2 - .04);
    addBox(grp, .012, .085, .22, gold, 0, 0, 0);
  });
  // 柔性 TPS 锥面（展开至约 6 m）
  const prof = [[1.06, h2 - .10], [1.28, h2 - .22], [1.56, h2 - .36], [1.88, h2 - .50], [2.22, h2 - .64],
    [2.54, h2 - .77], [2.82, h2 - .90], [2.98, h2 - 1.02], [3.00, -h2]];
  const cone = lathe(g, prof, tps, 0, 0, 0, 144, 'loftid-inflatable-tps-cone');
  cone.material.side = T.DoubleSide;
  // 炭黑边缘与烧蚀加强环
  addRing(g, 2.97, .035, -h2 + .05, tpsDark, 128);
  addRing(g, 2.955, .018, -h2 + .14, tpsDark, 128);
  addRing(g, 1.085, .020, h2 - .12, tpsDark, 128);
  // 锥面半径插值
  const coneR = y => {
    if (y >= prof[0][1]) return prof[0][0];
    for (let i = 0; i < prof.length - 1; i++) {
      if (y >= prof[i + 1][1]) {
        const t = (prof[i][1] - y) / (prof[i][1] - prof[i + 1][1]);
        return prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t;
      }
    }
    return prof[prof.length - 1][0];
  };
  // 五道充气环形肋
  [.80, .60, .40, .20, .0].forEach(t => {
    const y = h2 - .06 - (h2 + h2 - .08) * t;
    const rr = coneR(y) + .012;
    addRing(g, rr, .052 - .008 * t, y, ringMat, 128);
    addRing(g, rr + .028, .006, y + .055, strapMat, 128);
  });
  // 径向绑带（12 条）
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6 + PI / 12;
    for (let k = 0; k < prof.length - 1; k++) {
      const y0 = prof[k][1] - .02, y1 = prof[k + 1][1] + .02;
      if (y0 - y1 < .03) continue;
      addConeRib(g, a, y1, y0, prof[k + 1][0] + .008, prof[k][0] + .008, .045, .012, strapMat);
    }
  }
  // 缝线
  [.32, .12, -.10, -.32].forEach(y => addRing(g, coneR(y) + .008, .005, y, strapMat, 128));
  // 中心气瓶与阀组
  const tankMat = RM('loftid_center_tank', '#c8ced6', .62, .32, BM);
  addCylinder(g, .21, .21, .46, tankMat, 0, .02, 0, 36);
  addSphere(g, .20, .08, .20, tankMat, 0, .25, 0, 24, 12);
  addSphere(g, .20, .08, .20, tankMat, 0, -.21, 0, 24, 12);
  addRing(g, .218, .018, .13, bright, 36);
  addRing(g, .218, .018, -.09, bright, 36);
  addCylinder(g, .215, .215, .08, gold, 0, .02, 0, 36, true);
  addBox(g, .16, .12, .14, dark, 0, .36, .06);
  addRingAxis(g, .065, .014, 0, .43, .06, bright, 'y', 24);
  for (let k = 0; k < 3; k++) addBox(g, .012, .10, .014, bright, 0, .43, .06).rotation.y = k * PI / 3;
  addCylinder(g, .06, .07, .10, bright, 0, .38, -.10, 20);
  // 中心支撑杆与管路
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4;
    addStrut(g, [Math.cos(a) * .22, .25, Math.sin(a) * .22], [Math.cos(a) * .83, h2 - .13, Math.sin(a) * .83], .018, steel);
  }
  [0, PI / 2, PI, 3 * PI / 2].forEach(a => {
    addTube(g, [[Math.cos(a) * .06, .30, Math.sin(a) * .06], [Math.cos(a) * .30, .38, Math.sin(a) * .30], [Math.cos(a) * .55, h2 - .16, Math.sin(a) * .55]], .014, dark, 24, 6);
  });
  addTube(g, [[0, .44, .06], [0, .52, .12], [0, h2 - .08, .16], [0, h2 - .06, .30]], .012, bright, 20, 6);
}
/* ---------- 分离 / 沉底 / 冷气推进组件（rc 分类） ---------- */
function makeSepMotor(d, g) {
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), copper = R.copper();
  const caseMat = RM('sep_motor_case', '#d6742a', .38, .46, paintTexture('#d6742a'));
  const b = .011;
  // 安装座
  addCylinder(g, .12, .12, .035, steel, .0175, 0, 0, 32).rotation.z = -PI / 2;
  addBoltCircle(g, .035, 0, 0, .095, 6, b, bright, 1, 0, 0);
  addRingAxis(g, .12, .010, .036, 0, 0, dark, 'x', 36);
  // 基座支架与悬臂
  addBox(g, .075, .17, .15, dark, .065, 0, 0);
  addBox(g, .14, .07, .10, steel, .15, 0, 0);
  // 倾斜短筒装药壳体（喷口朝外下方，点火器朝安装座）
  const delta = .20;
  const mot = new T.Group(); mot.position.set(.32, -.02, 0); mot.rotation.z = -(PI / 2 + delta); g.add(mot);
  addCylinder(mot, .078, .078, .26, caseMat, 0, 0, 0, 32);
  addCylinder(mot, .078, .055, .05, caseMat, 0, -.155, 0, 32);
  addSphere(mot, .042, .025, .042, caseMat, 0, -.185, 0, 16, 10);
  addRing(mot, .079, .010, .08, bright, 32);
  addRing(mot, .079, .010, -.08, bright, 32);
  addCylinder(mot, .0795, .0795, .032, R.white(), 0, .035, 0, 32, true);
  addCylinder(mot, .0795, .0795, .020, gold, 0, -.025, 0, 32, true);
  // 后封头点火器与电缆
  addCylinder(mot, .026, .030, .07, bright, 0, -.225, 0, 16);
  addRing(mot, .031, .007, -.258, dark, 20);
  addBox(mot, .05, .035, .04, dark, 0, -.275, 0);
  // 喷管（+Y 端 → 世界朝外下方）
  const nz = lathe(mot, [[.032, .13], [.036, .145], [.050, .17], [.065, .205], [.078, .24], [.073, .24], [.056, .20], [.043, .17], [.032, .14]], dark, 0, 0, 0, 28, 'sep-motor-nozzle');
  nz.material.side = T.DoubleSide;
  addRing(mot, .076, .010, .24, bright, 28);
  addRing(mot, .034, .008, .135, copper, 20);
  // 卡箍锁紧块与支架
  for (const yy of [-.08, .08]) {
    addBox(mot, .05, .05, .04, bright, 0, yy, .078);
    const bolt = addCylinder(mot, .011, .011, .05, dark, 0, yy, .10, 8); bolt.rotation.x = PI / 2;
  }
  // 支架到壳体的连接叉
  for (const sz of [-1, 1]) {
    addStrut(g, [.10, .065, sz * .055], [.398, -.036, sz * .078], .014, steel);
    addStrut(g, [.10, -.06, sz * .055], [.242, -.004, sz * .078], .014, steel);
    addBox(g, .03, .06, .03, dark, .242, -.004, sz * .078);
    addBox(g, .03, .06, .03, dark, .398, -.036, sz * .078);
  }
  // 点火电缆
  addTube(g, [[.075, .035, .025], [.10, .065, .05], [.10, .09, .06], [.065, .075, .055]], .008, dark, 20, 6);
  addBox(g, .05, .05, .05, dark, .085, .085, .06);
  addBox(g, .10, .03, .012, bright, .07, .045, .086);
  addBox(g, .07, .012, .014, dark, .07, .045, .090);
}
function makeUllageMotor(d, g) {
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), copper = R.copper();
  const caseMat = RM('ullage_motor_case', '#6f7782', .55, .38, paintTexture('#6f7782', 'fine'));
  const bandMat = orangeMat('ullage_band', '#d06a2a');
  const b = .010;
  // 安装座与支架
  addCylinder(g, .095, .095, .03, steel, .015, 0, 0, 28).rotation.z = -PI / 2;
  addBoltCircle(g, .03, 0, 0, .072, 6, b, bright, 1, 0, 0);
  addBox(g, .06, .16, .12, dark, .06, 0, 0);
  // 细长装药筒（轴 +X）
  const mot = new T.Group(); mot.position.set(.30, 0, 0); mot.rotation.z = -PI / 2; g.add(mot);
  addCylinder(mot, .058, .058, .30, caseMat, 0, 0, 0, 28);
  addCylinder(mot, .040, .058, .04, caseMat, 0, .17, 0, 28);
  addSphere(mot, .032, .020, .032, caseMat, 0, .190, 0, 14, 8);
  addRing(mot, .059, .009, .08, bright, 28);
  addRing(mot, .059, .009, -.08, bright, 28);
  addCylinder(mot, .0595, .0595, .035, bandMat, 0, .03, 0, 28, true);
  addCylinder(mot, .0595, .0595, .018, R.white(), 0, -.03, 0, 28, true);
  addCylinder(mot, .0595, .0595, .010, dark, 0, -.06, 0, 28, true);
  // 小喷管（+Y 端 → 世界 +X）
  const nz = lathe(mot, [[.026, .16], [.028, .175], [.038, .195], [.05, .225], [.060, .25], [.056, .25], [.043, .22], [.032, .195], [.024, .175]], dark, 0, 0, 0, 24, 'ullage-motor-nozzle');
  nz.material.side = T.DoubleSide;
  addRing(mot, .058, .009, .25, bright, 24);
  addRing(mot, .027, .007, .163, copper, 18);
  // 点火器（-Y 端）
  addCylinder(mot, .018, .022, .06, bright, 0, -.20, 0, 14);
  addRing(mot, .022, .006, -.228, dark, 16);
  addBox(mot, .04, .03, .035, dark, 0, -.245, 0);
  // 双卡箍与支架
  for (const yy of [-.09, .09]) {
    addBox(mot, .04, .04, .035, bright, 0, yy, .058);
    const bolt = addCylinder(mot, .009, .009, .04, dark, 0, yy, .078, 8); bolt.rotation.x = PI / 2;
  }
  for (const sy of [-1, 1]) {
    addStrut(g, [.075, sy * .065, .0], [.205, sy * .058, .0], .012, steel);
    addStrut(g, [.075, sy * .065, .0], [.395, sy * .058, .0], .012, steel);
    addBox(g, .03, .04, .03, dark, .21, sy * .058, .0);
    addBox(g, .03, .04, .03, dark, .39, sy * .058, .0);
  }
  // 线束
  addTube(g, [[.125, .02, .03], [.10, .08, .06], [.07, .10, .06]], .007, dark, 18, 5);
  addBox(g, .09, .028, .012, bright, .065, .045, .062);
  addBox(g, .06, .012, .014, dark, .065, .045, .066);
}
function makeColdGas(d, g) {
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), copper = R.copper();
  const tankMat = RM('coldgas_tank', '#c6ccd4', .72, .28, BM);
  const b = .010;
  // 安装法兰与支架
  addCylinder(g, .105, .105, .035, steel, .0175, 0, 0, 32).rotation.z = -PI / 2;
  addBoltCircle(g, .035, 0, 0, .080, 6, b, bright, 1, 0, 0);
  addCylinder(g, .06, .075, .06, dark, .065, 0, 0, 24).rotation.z = -PI / 2;
  addBox(g, .15, .05, .08, steel, .13, 0, 0);
  // 高压气瓶（球形/柱形，缠绕带）
  const tank = new T.Group(); tank.position.set(.31, 0, 0); tank.rotation.z = -PI / 2; g.add(tank);
  lathe(tank, [[.01, -.14], [.06, -.13], [.105, -.10], [.125, -.06], [.13, 0], [.125, .06], [.105, .10], [.06, .13], [.01, .14]], tankMat, 0, 0, 0, 40, 'cold-gas-pressure-vessel');
  for (const y of [-.075, 0, .075]) addRing(tank, .131, .010, y, dark, 40);
  for (const y of [-.038, .038]) addRing(tank, .1315, .007, y, bright, 40);
  addCylinder(tank, .1315, .1315, .05, gold, 0, .105, 0, 40, true);
  // 气瓶托架
  for (const x of [.25, .37]) for (let k = 0; k < 4; k++) {
    const a = k * PI / 2 + PI / 4;
    addBox(g, .04, .04, .06, bright, x, Math.cos(a) * .14, Math.sin(a) * .14).rotation.x = a;
  }
  for (const sy of [-1, 1]) addStrut(g, [.075, sy * .065, 0], [.25, sy * .15, 0], .012, steel);
  for (const sy of [-1, 1]) addStrut(g, [.075, sy * .065, 0], [.37, sy * .15, 0], .012, steel);
  // 减压阀、汇流排与压力表
  addBox(g, .10, .12, .12, bright, .48, 0, 0);
  addBox(g, .06, .08, .08, dark, .48, .10, 0);
  addRingAxis(g, .04, .010, .48, .155, 0, gold, 'y', 20);
  for (let k = 0; k < 3; k++) addBox(g, .010, .012, .075, bright, .48, .155, 0).rotation.y = k * PI / 3;
  addCylinder(g, .035, .035, .02, bright, .48, .10, .065, 20).rotation.x = PI / 2;
  addCylinder(g, .027, .027, .006, R.white(), .48, .10, .078, 20).rotation.x = PI / 2;
  addBox(g, .005, .028, .005, dark, .48, .10, .082);
  addCylinder(g, .02, .02, .025, bright, .44, .0, .07, 12).rotation.x = PI / 2;
  addCylinder(g, .02, .02, .025, bright, .50, .0, -.07, 12).rotation.x = PI / 2;
  // 四个微小喷嘴（±X / ±Z 侧向）
  const microNozzle = (x, y, z, mode) => {
    const grp = new T.Group(); grp.position.set(x, y, z);
    if (mode === 'x+') grp.rotation.z = -PI / 2;
    else if (mode === 'x-') grp.rotation.z = PI / 2;
    else if (mode === 'z+') grp.rotation.x = PI / 2;
    else if (mode === 'z-') grp.rotation.x = -PI / 2;
    g.add(grp);
    const bell = lathe(grp, [[.011, -.040], [.014, -.020], [.020, .010], [.030, .040], [.026, .040], [.016, .010], [.011, -.018]], dark, 0, 0, 0, 16, 'cold-gas-micro-nozzle');
    bell.material.side = T.DoubleSide;
    addRing(grp, .030, .005, .040, bright, 16);
    addRing(grp, .014, .004, -.020, copper, 14);
  };
  microNozzle(.585, 0, 0, 'x+');
  microNozzle(.425, .16, 0, 'x-');
  microNozzle(.50, 0, .10, 'z+');
  microNozzle(.50, 0, -.10, 'z-');
  // 供气管路
  addTube(g, [[.02, 0, .0], [.45, 0, .0]], .016, steel, 10, 8);
  addTube(g, [[.545, 0, 0], [.565, 0, 0]], .012, dark, 6, 8);
  addTube(g, [[.50, .08, 0], [.49, .13, 0], [.465, .16, 0]], .012, dark, 12, 8);
  addTube(g, [[.50, 0, .06], [.50, 0, .085]], .012, dark, 6, 8);
  addTube(g, [[.50, 0, -.06], [.50, 0, -.085]], .012, dark, 6, 8);
  // 管路接头与标签
  for (const p of [[.455, 0, 0], [.50, 0, .0], [.50, .06, .0], [.50, 0, .06]]) {
    const nut = addCylinder(g, .021, .021, .02, bright, p[0], p[1], p[2], 12);
    nut.rotation.z = -PI / 2;
  }
  addBox(g, .10, .06, .012, bright, .31, .14, .055);
  addBox(g, .07, .016, .014, dark, .31, .14, .059);
  addBox(g, .06, .012, .014, dark, .31, .115, .059);
  addBox(g, .03, .06, .06, gold, .20, .0, .0);
}
/* ---------- 固体末级：STAR 48 ---------- */
function makeStar48(d, g) {
  const r = d.r, h = d.h;
  const steel = R.aluminum(), bright = R.steel(), dark = R.dark(), gold = goldFoilMat(), white = R.white(), copper = R.copper();
  const caseMat = RM('star48_case', d.c || '#8d949e', .42, .44, paintTexture(d.c || '#8d949e', 'fine'), { bumpMap: tkBump(), bumpScale: .015 });
  const ringMat = RM('star48_endring', '#a7afb9', .62, .32, BM);
  const nzMat = RM('star48_nozzle', '#4a4e56', .88, .28, nozzleMetalTex('#4a4e56'), { bumpMap: nozzleBumpTex(), bumpScale: .03, side: T.DoubleSide });
  const bodyR = r * .94;
  // 长筒装药壳体与上下封头
  lathe(g, [[.01, -h * .43], [bodyR * .55, -h * .43], [bodyR * .92, -h * .415], [bodyR, -h * .39], [bodyR, h * .39], [bodyR * .92, h * .415], [bodyR * .55, h * .43], [.01, h * .43]], caseMat, 0, 0, 0, 128, 'star48-solid-motor-case');
  // 分段接缝与抱箍
  [-h * .20, h * .02, h * .24].forEach((y, idx) => {
    addRing(g, bodyR * 1.012, .016, y, dark, 96);
    addBoltRing(g, bodyR * 1.008, y, 44, .012, bright);
    addRing(g, bodyR * 1.002, .020, y + .028, idx % 2 ? steel : bright, 96);
  });
  // 白漆 / 金箔 / 黑带标记
  addCylinder(g, bodyR * 1.004, bodyR * 1.004, h * .10, white, 0, h * .18, 0, 96, true);
  addCylinder(g, bodyR * 1.004, bodyR * 1.004, h * .055, gold, 0, -h * .06, 0, 96, true);
  addCylinder(g, bodyR * 1.004, bodyR * 1.004, h * .022, dark, 0, -h * .13, 0, 96, true);
  addLongSeams(g, bodyR * 1.002, h * .74, 8, dark, .008);
  // 线束槽
  [.6, PI + .4].forEach(a => {
    const grp = radialGroup(g, a, bodyR + .012, 0);
    addBox(grp, .028, h * .68, .055, dark, 0, 0, 0);
    for (const y of [-h * .28, -h * .10, h * .10, h * .26]) addBox(grp, .042, .04, .085, bright, 0, y, 0);
  });
  // 上下端接口环（外径 r，贴 y=±h/2）
  let prof = [[.26, h / 2], [r, h / 2], [r, h / 2 - .055], [r * .90, h / 2 - .10], [bodyR * .90, h / 2 - .13], [.26, h / 2 - .13], [.26, h / 2]];
  const topRing = lathe(g, prof, ringMat, 0, 0, 0, 112, 'star48-forward-separation-ring'); topRing.material.side = T.DoubleSide;
  prof = [[.36, -h / 2], [r, -h / 2], [r, -h / 2 + .055], [r * .90, -h / 2 + .10], [bodyR * .90, -h / 2 + .13], [.36, -h / 2 + .13], [.36, -h / 2]];
  const botRing = lathe(g, prof, ringMat, 0, 0, 0, 112, 'star48-aft-thrust-ring'); botRing.material.side = T.DoubleSide;
  const bs = .018;
  addBoltCircle(g, 0, h / 2 - bs * .21, 0, r * .88, 36, bs, bright, 0, 1, 0);
  addBoltCircle(g, 0, -h / 2 + bs * .21, 0, r * .90, 40, bs, bright, 0, -1, 0);
  addBoltRing(g, r - .006, h / 2 - .045, 36, .011, dark);
  addBoltRing(g, r - .006, -h / 2 + .045, 36, .011, dark);
  addRing(g, r - .012, .012, h / 2 - .02, dark, 96);
  addRing(g, r - .012, .012, -h / 2 + .02, dark, 96);
  // 顶部点火器与分离机构
  addCylinder(g, .14, .18, .08, steel, 0, h / 2 - .06, 0, 32);
  addCylinder(g, .10, .13, .12, bright, 0, h / 2 + .01, 0, 28);
  addSphere(g, .06, .06, .06, bright, 0, h / 2 + .09, 0, 20, 12);
  addRing(g, .12, .016, h / 2 + .02, gold, 28);
  addCylinder(g, .03, .035, .07, copper, 0, h / 2 + .12, 0, 16);
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4;
    addBox(g, .06, .07, .06, dark, Math.cos(a) * .21, h / 2 - .03, Math.sin(a) * .21).rotation.y = -a;
  }
  addBox(g, .14, .05, .12, bright, .34, h / 2 - .035, 0);
  // 上部自旋稳定小火箭 ×4（切向喷口）
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4;
    const grp = radialGroup(g, a, bodyR + .012, h * .34);
    addBox(grp, .06, .08, .10, dark, 0, 0, 0);
    const nozzle = addCylinder(grp, .020, .032, .10, dark, .032, 0, 0, 14); nozzle.rotation.x = PI / 2;
    addRingAxis(grp, .031, .007, .032, 0, .052, bright, 'z', 18);
    addBox(grp, .035, .045, .035, bright, .0, .05, 0);
    addTube(grp, [[-.015, .015, 0], [.01, .03, .0], [.03, .03, .015]], .007, gold, 12, 5);
  }
  // 底部大型钟形喷管（深色钢/铌）
  const nzProf = [[.15, -h * .36], [.17, -h * .40], [.22, -h * .46], [.30, -h * .56], [.40, -h * .68], [.50, -h * .79], [.55, -h * .86],
    [.51, -h * .86], [.42, -h * .75], [.31, -h * .62], [.21, -h * .50], [.14, -h * .42], [.13, -h * .36]];
  const bell = lathe(g, nzProf, nzMat, 0, 0, 0, 96, 'star48-extendable-nozzle');
  bell.material.side = T.DoubleSide;
  addRing(g, .552, .030, -h * .86, steel, 96);
  addRing(g, .50, .018, -h * .79, steel, 96);
  addRing(g, .40, .016, -h * .68, dark, 96);
  addRing(g, .22, .055, -h * .46, steel, 72);
  addRing(g, .17, .030, -h * .38, copper, 64);
  // 喷管支撑/作动器与底部推力座
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4;
    addStrut(g, [Math.cos(a) * .30, -h * .40, Math.sin(a) * .30], [Math.cos(a) * .39, -h * .62, Math.sin(a) * .39], .020, bright);
    addStrut(g, [Math.cos(a) * .10, -h * .36, Math.sin(a) * .10], [Math.cos(a) * .26, -h * .42, Math.sin(a) * .26], .020, steel);
    addBox(g, .05, .05, .05, dark, Math.cos(a) * .29, -h * .40, Math.sin(a) * .29).rotation.y = -a;
  }
  addRing(g, bodyR * .72, .05, -h * .385, steel, 96);
  addBoltRing(g, bodyR * .74, -h * .375, 36, .014, bright);
  // 线缆与卡箍
  addTube(g, [[.26, h / 2 - .06, .10], [.40, h * .36, .13], [.44, h * .18, .12], [.42, -h * .10, .10], [.30, -h * .36, .08]], .012, dark, 44, 8);
  for (const yy of [h * .30, h * .10, -h * .10]) addBox(g, .05, .04, .05, dark, .42, yy, .12);
  // 铭牌
  addBox(g, .16, .07, .012, bright, 0, h * .26, bodyR + .006);
  addBox(g, .11, .022, .014, dark, 0, h * .26, bodyR + .010);
  addBox(g, .09, .014, .014, dark, 0, h * .245, bodyR + .010);
  // 尾焰与地面效应（供飞行循环驱动）
  const plume = makePlume(g, -h * .86, r * 1.25, plumeProfile(d));
  plume.name = 'engine-plume-star48';
  const groundEffect = makeGroundEffect(g, Math.max(r * 2.2, .55));
  groundEffect.position.set(0, -h * .5, 0);
  g.userData.plumes = [plume];
  g.userData.groundEffects = [groundEffect];
  g.userData.nz = [nzMat];
}
function makeMisc(d, g) {
  if (d.k === 'rd') {
    addBox(g, d.r * 2.2, d.h * .78, d.r * 2.0, R.gold());
    for (const s of [-1, 1]) { addBox(g, d.r * 2.3, .12, d.r * 2.1, R.dark(), 0, s * d.h * .34, 0); addCylinder(g, .07, .07, d.h * .5, R.aluminum(), d.r * .65, 0, 0, 12).rotation.z = PI / 2; }
    addBoltRing(g, d.r * 1.05, 0, 16, .018, R.aluminum()); return;
  }
  if (d.k === 'whl') { makeWheel(d, g); return; }
  if (d.k === 'lg') { makeLandingGear(d, g); return; }
  if (d.k === 'sp') { makeSolar(d, g); return; }
  if (d.k === 'rc') { makeReactionControl(d, g); return; }
  if (d.k === 'rw') { makeReactionWheel(d, g); return; }
  if (d.k === 'pc') { makeParachute(d, g); return; }
  if (d.k === 'dc') { makeDecoupler(d, g); return; }
}
function axialInterfaceType(d, end) {
  if (d.k === 'en') return end === 'top' ? 'engine-mount' : 'thrust-exit';
  if (d.k === 'dc') return 'stage-coupler';
  if (d.k === 'nos') return end === 'top' ? 'payload-mount' : 'fairing-base';
  if (d.k === 'pod') return end === 'top' ? 'payload-interface' : 'spacecraft-base';
  if (d.k === 'hs') return 'heatshield-mount';
  if (d.k === 'tk' || d.k === 'sb') return 'tank-structural';
  return 'universal-axial';
}
function getPartSpec(id) { return DM[id] || null; }
function portRadius(d, port) {
  if (!d) return 0;
  const key = port === 'top' ? 'topR' : 'bottomR';
  const explicit = d[key] != null ? d[key] : (d.interfaces && d.interfaces[port] && d.interfaces[port].radius);
  return Number.isFinite(explicit) && explicit > 0 ? explicit : (Number.isFinite(d.r) && d.r > 0 ? d.r : 0);
}
function canConnect(parentId, parentPort, childId, childPort, tolerance) {
  const a = DM[parentId], b = DM[childId];
  if (!a || !b) return { ok: false, reason: 'unknown-part' };
  if (!['top','bottom'].includes(parentPort) || !['top','bottom'].includes(childPort)) return { ok: false, reason: 'unknown-port' };
  const ra = portRadius(a, parentPort), rb = portRadius(b, childPort);
  if (!(ra > 0) || !(rb > 0)) return { ok: false, reason: 'missing-interface' };
  const pa = ra * 2, pb = rb * 2;
  const eps = tolerance == null ? Math.max(0.01, Math.min(pa, pb) * 0.015) : tolerance;
  const delta = Math.abs(pa - pb);
  if (delta > eps) return { ok: false, reason: 'diameter-mismatch', parentDiameter: pa, childDiameter: pb, difference: delta };
  const axialKinds = new Set(['tk','sb','dc','en','pod','nos','hs','st','pw','sci']);
  if (!axialKinds.has(a.k) || !axialKinds.has(b.k)) return { ok: false, reason: 'unsupported-interface' };
  return { ok: true, diameter: (pa + pb) * 0.5, difference: delta, parentRadius: ra, childRadius: rb };
}
function connectionOffset(parent, child, parentPort, childPort) {
  const ps = parentPort === 'bottom' ? -1 : 1;
  const cs = childPort === 'top' ? 1 : -1;
  return ps * parent.h * 0.5 - cs * child.h * 0.5;
}
function resolveAdaptivePartSpec(id, options) {
  const base = DM[id], o = options || {};
  if (!base) return { ok: false, reason: 'unknown-part' };
  const d = Object.assign({}, base);
  const positive = v => Number.isFinite(v) && v > 0;
  if (['fM','fL','fX','f5','czF'].includes(id)) {
    const payloadDiameter = Number(o.payloadDiameter);
    const payloadHeight = Number(o.payloadHeight);
    const clearance = positive(o.radialClearance) ? o.radialClearance : 1.12;
    const endClearance = positive(o.endClearance) ? o.endClearance : 0.35;
    if (!positive(payloadDiameter) || !positive(payloadHeight))
      return { ok: false, reason: 'payload-dimensions-required' };
    const requiredRadius = payloadDiameter * 0.5 * clearance;
    const requiredHeight = payloadHeight + endClearance * 2;
    d.r = o.lockDimensions === true ? d.r : Math.max(d.r, requiredRadius);
    d.h = o.lockDimensions === true ? d.h : Math.max(d.h, requiredHeight);
    if (positive(o.radius)) d.r = o.radius;
    if (positive(o.height)) d.h = o.height;
    d.adaptive = { type: 'payload-fairing', payloadDiameter, payloadHeight, clearance, locked: o.lockDimensions === true };
  } else if (d.k === 'dc' && id !== 'pafS' && id !== 'pafM' && id !== 'pafL') {
    const lowerDiameter = Number(o.lowerDiameter), upperDiameter = Number(o.upperDiameter);
    if (!positive(lowerDiameter) || !positive(upperDiameter))
      return { ok: false, reason: 'stage-interface-diameters-required' };
    const transition = Math.max(lowerDiameter, upperDiameter);
    d.r = transition * 0.5;
    d.lowerR = lowerDiameter * 0.5;
    d.upperR = upperDiameter * 0.5;
    if (positive(o.height)) d.h = o.height;
    d.topR = d.upperR; d.bottomR = d.lowerR;
    d.adaptive = { type: 'interstage', lowerDiameter, upperDiameter };
  } else {
    return { ok: false, reason: 'unsupported-adaptive-part' };
  }
  if (!(d.r > 0 && d.h > 0)) return { ok: false, reason: 'invalid-adaptive-dimensions' };
  return { ok: true, spec: d };
}
function buildAdaptivePart(id, options) {
  const resolved = resolveAdaptivePartSpec(id, options);
  if (!resolved.ok) return resolved;
  const mesh = mk(resolved.spec);
  mesh.userData.adaptiveSpec = Object.assign({}, resolved.spec.adaptive);
  mesh.userData.dimensions = Object.assign({}, mesh.userData.dimensions, {
    radius: resolved.spec.r, diameter: resolved.spec.r * 2, height: resolved.spec.h,
    topDiameter: (resolved.spec.topR || resolved.spec.r) * 2,
    bottomDiameter: (resolved.spec.bottomR || resolved.spec.r) * 2
  });
  return { ok: true, mesh, spec: resolved.spec };
}
function mk(d) {
  const g = new T.Group(); g.name = 'part-' + d.id;
  if (d.k === 'tk') makeTank(d, g);
  else if (d.k === 'pod') makePod(d, g);
  else if (d.k === 'nos') makeNoseOrFairing(d, g);
  else if (d.k === 'hs') makeHeatShield(d, g);
  else if (d.k === 'dc') makeInterstage(d, g);
  else if (d.k === 'en') makeEngine(d, g);
  else if (d.k === 'sb') makeSolidBooster(d, g);
  else if (d.k === 'st') makeStructure(d, g);
  else if (d.k === 'pw') makePower(d, g);
  else if (d.k === 'sci') makeScience(d, g);
  else makeMisc(d, g);
  g.userData.partId = d.id;
  g.userData.modelQuality = 'modular-engineering-v3';
  const topR = portRadius(d, 'top'), bottomR = portRadius(d, 'bottom');
  g.userData.dimensions = { radius: d.r, diameter: d.r * 2, height: d.h, topDiameter: topR * 2, bottomDiameter: bottomR * 2 };
  g.userData.interfaces = {
    top: { type: axialInterfaceType(d, 'top'), axis: [0, 1, 0], position: [0, d.h * 0.5, 0], matingPlane: [0, d.h * 0.5, 0], diameter: topR * 2, radius: topR, tolerance: Math.max(0.002, topR * 0.002) },
    bottom: { type: axialInterfaceType(d, 'bottom'), axis: [0, -1, 0], position: [0, -d.h * 0.5, 0], matingPlane: [0, -d.h * 0.5, 0], diameter: bottomR * 2, radius: bottomR, tolerance: Math.max(0.002, bottomR * 0.002) }
  };
  return g;
}

function syncPartSolarPose(g,anim,kind){if(!g||!g.userData||!g.userData.spHinge)return;const a=cl(anim==null?1:anim,0,1),pv=g.userData.spHinge,mode=kind||g.userData.spKind;if(mode==='dish'){pv.rotation.z=(1-a)*.95;pv.scale.set(.72+.28*a,.82+.18*a,.82+.18*a)}else{pv.rotation.z=(1-a)*PI*.48;pv.scale.set(.24+.76*a,.82+.18*a,.82+.18*a)}}
function syncPartWheelHeading(g,th){if(!g||!g.userData||!g.userData.steers)return;const by=th||0,st=g.userData.steers;for(let i=0;i<st.length;i++){st[i].baseYaw=by;st[i].g.rotation.y=by}}

/* ---------- 简单装配：按数组顺序从下往上堆 ---------- */
function buildRocket(parts) {
  const g = new T.Group();
  let cursor = 0;
  for (const raw of parts || []) {
    const spec = typeof raw === 'string' ? { id: raw } : (raw || {});
    const d = DM[spec.id];
    if (!d) continue;
    const m = mk(d);
    const y = spec.y != null ? spec.y : cursor + d.h / 2;
    m.position.set(spec.x || 0, y, spec.z || 0);
    m.rotation.y = spec.th || 0;
    if (d.k === 'sp') syncPartSolarPose(m, spec.spOpen == null ? 1 : spec.spOpen, spec.spKind);
    if (d.k === 'whl') syncPartWheelHeading(m, spec.th || 0);
    g.add(m);
    if (spec.y == null) cursor += d.h;
  }
  g.userData.parts = D;
  return g;
}
function buildConnectedRocket(parts, connections) {
  const root = new T.Group(); root.name = 'connected-rocket';
  const nodes = (parts || []).map(raw => {
    const spec = typeof raw === 'string' ? { id: raw } : (raw || {});
    const d = DM[spec.id];
    if (!d) return null;
    const mesh = mk(d); mesh.rotation.y = spec.th || 0;
    if (d.k === 'sp') syncPartSolarPose(mesh, spec.spOpen == null ? 1 : spec.spOpen, spec.spKind);
    if (d.k === 'whl') syncPartWheelHeading(mesh, spec.th || 0);
    root.add(mesh); return { spec, data: d, mesh };
  });
  // The first unconnected part is the assembly root. Each link aligns exact axial mating planes.
  const placed = new Set();
  nodes.forEach((n, i) => { if (n && n.spec.x != null || n && n.spec.y != null || n && n.spec.z != null) {
    n.mesh.position.set(n.spec.x || 0, n.spec.y || 0, n.spec.z || 0); placed.add(i);
  }});
  if (nodes[0] && !placed.has(0)) { nodes[0].mesh.position.set(0, 0, 0); placed.add(0); }
  const links = connections || [];
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    for (const link of links) {
      const pi = link.parent, ci = link.child, pn = nodes[pi], cn = nodes[ci];
      if (!pn || !cn || placed.has(ci) || !placed.has(pi)) continue;
      const pp = link.parentPort || 'top', cp = link.childPort || 'bottom';
      const valid = canConnect(pn.data.id, pp, cn.data.id, cp, link.tolerance);
      if (!valid.ok) { (root.userData.connectionErrors || (root.userData.connectionErrors = [])).push({ parent: pi, child: ci, ...valid }); continue; }
      const signP = pp === 'bottom' ? -1 : 1, signC = cp === 'top' ? 1 : -1;
      cn.mesh.position.set(
        pn.mesh.position.x + (link.offsetX || 0),
        pn.mesh.position.y + signP * pn.data.h * 0.5 - signC * cn.data.h * 0.5 + (link.offsetY || 0),
        pn.mesh.position.z + (link.offsetZ || 0)
      );
      placed.add(ci); changed = true;
    }
    if (!changed) break;
  }
  root.userData.parts = D; root.userData.nodes = nodes; root.userData.connections = links;
  root.userData.unplacedParts = nodes.map((n, i) => n && !placed.has(i) ? i : -1).filter(i => i >= 0);
  return root;
}
/* Update engine visuals from the flight loop. groundY is in rocket-local coordinates. */
function updateRocketEffects(rocket, options) {
  if (!rocket) return;
  const o = options || {}, throttle = cl(o.throttle == null ? 0 : o.throttle, 0, 1);
  const time = o.time == null ? 0 : o.time, groundY = o.groundY;
  const localGround = Number.isFinite(groundY) ? groundY : null;
  if (localGround != null) rocket.updateMatrixWorld(true);
  let cache = rocket.userData && rocket.userData.__effectCache;
  if (!cache) {
    cache = [];
    rocket.traverse(engine => {
      const plumes = engine.userData && engine.userData.plumes;
      const effects = engine.userData && engine.userData.groundEffects;
      if (!plumes || !plumes.length) return;
      plumes.forEach((plume, index) => cache.push({ engine, plume, effect: effects && effects[index], index }));
    });
    if (rocket.userData) rocket.userData.__effectCache = cache;
  }
  for (let ci = 0; ci < cache.length; ci++) {
    const entry = cache[ci], engine = entry.engine, plume = entry.plume, effect = entry.effect, index = entry.index;
    const u = plume.userData && plume.userData.u;
    if (!u) continue;
    u.uTm.value = time; u.uThr.value = throttle;
    u.uSl.value = o.seaLevel == null ? 1 : o.seaLevel;
    u.uVac.value = o.vacuum ? 1 : 0;
    plume.visible = throttle > .005;
    if (plume.userData.glow) plume.userData.glow.material.opacity = throttle * (.45 + .18 * Math.sin(time * 22 + index));
    if (!effect) continue;
    if (localGround == null || throttle <= .01) { effect.visible = false; continue; }
    const nozzleWorld = new T.Vector3();
    plume.getWorldPosition(nozzleWorld);
    const nozzleInRoot = rocket.worldToLocal(nozzleWorld);
    const flameLength = plume.userData.L * throttle;
    const gap = nozzleInRoot.y - localGround;
    const contact = cl((flameLength - gap) / Math.max(.1, flameLength * .22), 0, 1);
    if (contact <= .001) { effect.visible = false; continue; }
    effect.visible = true;
    const groundPointRoot = new T.Vector3(nozzleInRoot.x, localGround + .018, nozzleInRoot.z);
    const groundPointWorld = rocket.localToWorld(groundPointRoot.clone());
    effect.position.copy(engine.worldToLocal(groundPointWorld));
    const phase = time * 2.6;
    const size = effect.userData.scale * (1.0 + .20 * Math.sin(phase));
    effect.userData.ring.scale.setScalar(1.0 + .22 * Math.sin(phase * .8));
    effect.userData.ring.material.opacity = .34 * contact * throttle;
    effect.userData.inner.material.opacity = .12 * contact * throttle;
    effect.userData.inner.scale.setScalar(.85 + .15 * Math.sin(phase * 1.4));
    effect.userData.dust.forEach((sprite, i) => {
      const a = i * PI * 2 / effect.userData.dust.length + phase * .13;
      const spread = size * (1.0 + .35 * ((time * .7 + i * .17) % 1));
      sprite.position.set(Math.cos(a) * spread, .08 + ((time * .45 + i * .11) % 1) * size * .18, Math.sin(a) * spread);
      sprite.scale.setScalar(size * (.24 + .20 * ((i % 4) / 3)) * contact);
      sprite.material.opacity = .16 * contact * throttle * (1 - ((time * .45 + i * .11) % 1) * .55);
    });
  }
}
function disposeRocket(g) {
  if (!g) return;
  const disposedGeometry = new Set(), disposedMaterials = new Set();
  g.traverse(o => {
    const geo = o.geometry;
    if (geo && geo.dispose && !(geo.userData && geo.userData._keep) && !disposedGeometry.has(geo)) {
      disposedGeometry.add(geo); geo.dispose();
    }
    const materials = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const material of materials) {
      if (material && material.dispose && !(material.userData && material.userData._keep) && !disposedMaterials.has(material)) {
        disposedMaterials.add(material); material.dispose();
      }
    }
  });
}
return { PARTS: D, PARTS_BY_ID: DM, buildPart: mk, buildAdaptivePart, resolveAdaptivePartSpec, buildRocket, buildConnectedRocket, canConnect, getPartSpec, enginePositions, engineNozzleRadius, engineNozzleExpansion, engineNozzleProfile, updateRocketEffects, disposeRocket, syncPartSolarPose, syncPartWheelHeading };
});

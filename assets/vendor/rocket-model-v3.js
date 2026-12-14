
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
  return TEX.chute = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#e8e0d0'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      x.fillStyle = i % 2 ? '#d9662e' : '#f2eee4';
      x.beginPath(); x.moveTo(w / 2, h / 2);
      x.arc(w / 2, h / 2, w * .52, i * PI / 6, (i + 1) * PI / 6); x.fill();
    }
  });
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
{id:'lm',nm:'登陆舱',k:'pod',r:1,h:1.8,m:1650,c:'#d9c27a',n:'tb'},
{id:'nsC',nm:'新谢泼德 乘员舱',k:'pod',r:1.3,h:2.6,m:3200,c:'#f2f2f2',n:'tb',hid:1,fx:1},{id:'nsT',nm:'新谢泼德 箱体',k:'tk',r:1.88,h:15,m:9500,f:42000,c:'#f2f2f2',n:'tb',hid:1,fx:1},{id:'be3',nm:'BE-3',k:'en',r:1,h:2,m:1000,e:[8.5e5,380,455],c:'#4a4f58',n:'tb',hid:1,fx:1}];
const RP=(id,nm,k,r,h,m,f,e,c,n,x)=>Object.assign({id,nm,k,r,h,m,f,e,c,n,hid:1,fx:1},x||{});
D.push(RP('elP','Electron 载荷','pod',.6,2.4,250,0,0,'#f2f2f2','tb'),RP('elT2','Electron 二级箱','tk',.6,3.6,220,3800,0,'#1b1d22','tb',{s:'#fff'}),RP('rutV','卢瑟福真空','en',.35,.7,40,0,[2.58e4,200,343],'#4a4f58','tb'),RP('dcE','Electron 级间','dc',.6,.5,60,0,0,'#2a2d33','tb'),RP('elT1','Electron 一级箱','tk',.6,11.2,850,14500,0,'#1b1d22','tb',{s:'#fff'}),RP('rut9','卢瑟福×9','en',.6,1.1,315,0,[3.0e5,311,343],'#4a4f58','tb',{nb:9}),
RP('drg','载人龙飞船','pod',2,5.5,8500,0,0,'#f2f2f2','tb'),RP('f9T2','F9 二级箱','tk',1.83,12.4,3600,135000,0,'#f4f4f4','tb',{s:'#111'}),RP('mvac','梅林真空','en',1.1,2.8,500,0,[9.34e5,200,348],'#4a4f58','tb'),RP('dcF','F9 级间段','dc',1.83,1.2,1400,0,0,'#d9dce2','tb'),RP('f9T1','F9 一级箱','tk',1.83,38,19500,485000,0,'#f4f4f4','tb',{s:'#111'}),RP('m9','梅林×9','en',1.83,2.3,4500,0,[9.0e6,282,311],'#4a4f58','tb',{nb:9}),
RP('soyP','联盟号飞船','pod',1.1,3.6,6500,0,0,'#d8d6cc','tb'),RP('soyT3','联盟三级箱','tk',1.3,6.7,2100,34000,0,'#d9d6c9','tb',{s:'#2a3a5a'}),RP('rd110','RD-0110','en',1.1,1.8,450,0,[2.98e5,200,326],'#4a4f58','tb',{nb:4}),RP('dcS','联盟级间','dc',1.3,1,900,0,0,'#cfcabb','tb'),RP('soyC','联盟芯级箱','tk',1.5,27,4200,125000,0,'#c9c6b8','tb',{s:'#8a2a1a'}),RP('rd108','RD-108A','en',1.5,2,1300,0,[1.15e6,255,320],'#4a4f58','tb',{nb:4}),RP('soyB','联盟捆绑助推','sb',.95,19.6,3400,52000,[1.12e6,263,310],'#c9c6b8','r',{fuel:'liquid'}),
RP('les','逃逸塔','nos',.55,10,3200,0,0,'#f2f2f2','b'),RP('cm','阿波罗指令舱','pod',1.95,3.2,5400,0,0,'#d8d8d8','tb'),RP('sm','阿波罗服务舱','tk',1.95,7.5,4200,28000,0,'#d8d8d8','tb',{s:'#555'}),RP('aj10','AJ10 发动机','en',.6,3,300,0,[9.1e4,200,324],'#4a4f58','tb'),RP('sla','登月舱适配器','dc',3.3,5,1600,0,0,'#e8e8e8','tb'),RP('s4b','S-IVB 三级箱','tk',3.3,17.8,8500,145000,0,'#f2f2f2','tb',{s:'#111'}),RP('j2','J-2','en',1.2,3.4,1500,0,[1.033e6,300,421],'#4a4f58','tb'),RP('is2','S-II 级间','dc',5,3,3600,0,0,'#e8e8e8','tb'),RP('s2','S-II 二级箱','tk',5.05,24.9,26000,540000,0,'#f2f2f2','tb',{s:'#111'}),RP('j25','J-2×5','en',5,3.4,7500,0,[5.17e6,300,421],'#4a4f58','tb',{nb:5}),RP('is1','S-IC 级间','dc',5.05,3,3600,0,0,'#e8e8e8','tb'),RP('s1','S-IC 一级箱','tk',5.05,33,82000,2450000,0,'#f2f2f2','tb',{s:'#111'}),RP('f1','F-1×5','en',5.05,5.5,40000,0,[4.75e7,263,304],'#4a4f58','tb',{nb:5}),
RP('ssShip','星舰飞船 Starship','pod',2.25,18,22000,0,0,'#c6ccd4','tb'),RP('ssTank','星舰储箱','tk',2.25,22,18000,580000,0,'#c4cad2','tb',{s:'#1b2028',st:1}),RP('rapV','猛禽×6（真空/海平面）','en',2.2,3.2,6500,0,[1.15e7,330,382],'#3e4550','tb',{nb:6}),RP('dcSH','热分离环','dc',2.25,1.4,2400,0,0,'#6d7480','tb'),RP('shT','超重助推 Super Heavy','tk',2.25,42,46000,1950000,0,'#c4cad2','tb',{s:'#1b2028',st:1}),RP('rap33','猛禽×33','en',2.25,3.4,26000,0,[4.8e7,327,350],'#353b45','tb',{nb:9}),
RP('czF','长征五号整流罩','nos',2.5,12.2,1600,0,0,'#f2f4f8','b'),RP('czP','深空探月载荷','pod',2.5,3.2,4200,0,0,'#e8ecf2','tb'),RP('czT2','长五芯二级氢氧箱','tk',2.5,11,3600,68000,0,'#f3f4f6','tb',{s:'#1e4ca1'}),RP('yf75','YF-75D×2','en',1.8,2.6,1100,0,[1.8e6,310,442],'#4a5260','tb',{nb:2}),RP('dcCZ','长五级间段','dc',2.5,1.6,1400,0,0,'#dfe4ec','tb'),RP('czT1','长五芯一级箱','tk',2.5,24,9500,260000,0,'#f3f4f6','tb',{s:'#c8281e'}),RP('yf77','YF-77×2','en',2.4,2.8,2800,0,[4.2e6,330,430],'#424854','tb',{nb:2}),RP('czB','3.35m 液体助推','sb',1.35,21,3800,140000,[2.65e6,305,335],'#f2f3f5','r',{fuel:'liquid'}));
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
  const length = scale * (type===3?8.5:type===4?14.0:type===1?22.0:type===2?18.0:17.0);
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
function makeNoseOrFairing(d, g) {
  const r = d.r, h = d.h, isFairing = d.id === 'fM' || d.id === 'fL' || d.id === 'fX' || d.id === 'czF';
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
  const r = d.r, h = d.h, shell = RM('interstage_' + d.id, d.c || '#aeb6c1', .38, .50, BM);
  // Aerodynamic stage skirt: wider lower shoulder, tapered closed shell, and flush upper adapter.
  const lowerR = r * 1.075, upperR = r * .995;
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
  const canopy = makePartMesh(cn, new T.SphereGeometry(1, 48, 24, 0, PI * 2, 0, PI / 2), new T.MeshStandardMaterial({ color: '#e9e1d0', map: chuteTex(), side: T.DoubleSide, roughness: .78 }), 0, 0, 0);
  canopy.scale.set(r * 9, r * 4.4, r * 9); canopy.position.y = r * 15;
  for (let i = 0; i < 16; i++) {
    const a = i * PI / 8;
    addStrut(cn, [0, r * 14, 0], [Math.cos(a) * r * 8, 0, Math.sin(a) * r * 8], .012, R.white(), 5);
  }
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
  const axialKinds = new Set(['tk','sb','dc','en','pod','nos','hs']);
  if (!axialKinds.has(a.k) || !axialKinds.has(b.k)) return { ok: false, reason: 'unsupported-interface' };
  return { ok: true, diameter: (pa + pb) * 0.5, difference: delta, parentRadius: ra, childRadius: rb };
}
function connectionOffset(parent, child, parentPort, childPort) {
  const ps = parentPort === 'bottom' ? -1 : 1;
  const cs = childPort === 'top' ? 1 : -1;
  return ps * parent.h * 0.5 - cs * child.h * 0.5;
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
return { PARTS: D, PARTS_BY_ID: DM, buildPart: mk, buildRocket, buildConnectedRocket, canConnect, getPartSpec, enginePositions, engineNozzleRadius, engineNozzleExpansion, engineNozzleProfile, updateRocketEffects, disposeRocket, syncPartSolarPose, syncPartWheelHeading };
});

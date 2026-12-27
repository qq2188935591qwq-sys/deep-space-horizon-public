/* Deep Space: Horizon — V5 写实模型模块（由 V5 预览页模型工厂整理）
 * 只负责 120 个通用部件的几何/材质；发动机与尾焰仍由正式游戏的 V4/V3 火焰管线处理。
 * 尺寸已按部件的标称 r/h 归一化并居中，以便直接接入部件装配坐标系。
 */
(function(root){
'use strict';
const T=root.THREE, PI=Math.PI;
const _v5IsLow = (() => {
  try {
    const mob = (typeof root.X_MOB !== 'undefined' && root.X_MOB) || (root.innerWidth && root.innerWidth < 820) || /Android|iPhone|iPad|Mobile/i.test((root.navigator && root.navigator.userAgent) || '');
    const soft = typeof root.XSOFT !== 'undefined' && root.XSOFT;
    const lowMem = root.navigator && root.navigator.deviceMemory && root.navigator.deviceMemory <= 4;
    const lowCpu = root.navigator && root.navigator.hardwareConcurrency && root.navigator.hardwareConcurrency <= 4;
    return !!(mob || soft || lowMem || lowCpu);
  } catch (_) { return false; }
})();
const _v5TexScale = _v5IsLow ? 0.5 : 1;
const MAX_ANISO = _v5IsLow ? 4 : 8;
const _v5Sz = (n) => Math.max(64, Math.round(n * _v5TexScale));
/* ===== 3. High-Res PBR & Thermal Textures (Lazy Initialized) ===== */
function finTex(c,isColor){const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=MAX_ANISO;if(isColor)t.encoding=T.sRGBEncoding;return t;}
function makeThermalGlowMap(){
  const W=_v5Sz(512),H=_v5Sz(1024),c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#000000');g.addColorStop(.18,'#1a0200');g.addColorStop(.36,'#5c0d02');
  g.addColorStop(.56,'#c82e06');g.addColorStop(.74,'#ff6e12');g.addColorStop(.88,'#ffb83a');
  g.addColorStop(.96,'#c83008');g.addColorStop(1,'#6e1002');
  x.fillStyle=g;x.fillRect(0,0,W,H);
  for(let y=0;y<H;y+=Math.max(4,Math.floor(H/19))){x.fillStyle='rgba(0,0,0,0.28)';x.fillRect(0,y,W,Math.max(2,Math.floor(H/38)));x.fillStyle='rgba(255,210,120,0.14)';x.fillRect(0,y+Math.max(2,Math.floor(H/38)),W,Math.max(2,Math.floor(H/46)));}
  const t=finTex(c,true);t.wrapT=T.ClampToEdgeWrapping;return t;
}
function makeHeroMetalSet(){
  const W=_v5Sz(1024),H=_v5Sz(1024),cC=document.createElement('canvas'),cB=document.createElement('canvas'),cR=document.createElement('canvas');[cC,cB,cR].forEach(v=>{v.width=W;v.height=H});
  const xC=cC.getContext('2d'),xB=cB.getContext('2d'),xR=cR.getContext('2d');
  xC.fillStyle='#b0b8c4';xC.fillRect(0,0,W,H);xB.fillStyle='#808080';xB.fillRect(0,0,W,H);xR.fillStyle='#484848';xR.fillRect(0,0,W,H);
  const tubes=_v5IsLow?72:140,tw=W/tubes;
  for(let i=0;i<tubes;i++){const tx=i*tw,gb=xB.createLinearGradient(tx,0,tx+tw,0);gb.addColorStop(0,'#424242');gb.addColorStop(.5,'#e0e0e0');gb.addColorStop(1,'#424242');xB.fillStyle=gb;xB.fillRect(tx,0,tw,H);xC.fillStyle='rgba(24,28,36,.16)';xC.fillRect(tx,0,1.5,H);}
  const tg=xC.createLinearGradient(0,0,0,H);tg.addColorStop(0,'rgba(220,226,235,.06)');tg.addColorStop(.32,'rgba(176,144,104,.16)');tg.addColorStop(.62,'rgba(118,96,120,.20)');tg.addColorStop(.88,'rgba(64,52,48,.32)');tg.addColorStop(1,'rgba(32,26,24,.48)');xC.fillStyle=tg;xC.fillRect(0,0,W,H);
  return {map:finTex(cC,true),bumpMap:finTex(cB,false),roughnessMap:finTex(cR,false)};
}
function makeSteelSet(){
  const W=_v5Sz(1024),H=_v5Sz(1024),cC=document.createElement('canvas'),cB=document.createElement('canvas'),cR=document.createElement('canvas');[cC,cB,cR].forEach(v=>{v.width=W;v.height=H});
  const xC=cC.getContext('2d'),xB=cB.getContext('2d'),xR=cR.getContext('2d'),rings=10,rh=H/rings;
  for(let r=0;r<rings;r++){const y0=r*rh,tone=198+Math.floor(Math.sin(r*2.4+0.6)*14+Math.random()*8);xC.fillStyle=`rgb(${tone},${tone+3},${tone+9})`;xC.fillRect(0,y0,W,rh);xR.fillStyle=`rgb(${34+(r%2)*14},${34+(r%2)*14},${34+(r%2)*14})`;xR.fillRect(0,y0,W,rh);xB.fillStyle='#808080';xB.fillRect(0,y0,W,rh);const haz=xC.createLinearGradient(0,y0-8,0,y0+8);haz.addColorStop(0,'rgba(70,88,120,0)');haz.addColorStop(.5,'rgba(44,50,62,.52)');haz.addColorStop(1,'rgba(70,88,120,0)');xC.fillStyle=haz;xC.fillRect(0,y0-8,W,16);xB.fillStyle='#383838';xB.fillRect(0,y0-2,W,4);}
  return {map:finTex(cC,true),bumpMap:finTex(cB,false),roughnessMap:finTex(cR,false)};
}
function makeTPSSet(){
  const S=_v5Sz(1024),cC=document.createElement('canvas'),cB=document.createElement('canvas'),cR=document.createElement('canvas');[cC,cB,cR].forEach(v=>{v.width=v.height=S});
  const xC=cC.getContext('2d'),xB=cB.getContext('2d'),xR=cR.getContext('2d');xC.fillStyle='#080a0d';xC.fillRect(0,0,S,S);xB.fillStyle='#242424';xB.fillRect(0,0,S,S);xR.fillStyle='#c8c8c8';xR.fillRect(0,0,S,S);
  const rad=22*_v5TexScale,dx=rad*Math.sqrt(3),dy=rad*1.5;
  for(let row=-1;row<S/dy+2;row++)for(let col=-1;col<S/dx+2;col++){const cx=col*dx+(row%2?dx/2:0),cy=row*dy,v=17+Math.floor(Math.random()*22),rg=110+Math.floor(Math.random()*62),bv=155+Math.floor(Math.random()*65);const dh=(ctx,r)=>{ctx.beginPath();for(let i=0;i<6;i++){const a=Math.PI/3*i+Math.PI/6,px=cx+Math.cos(a)*r,py=cy+Math.sin(a)*r;i?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.closePath();ctx.fill()};xC.fillStyle=`rgb(${v},${v+2},${v+5})`;dh(xC,rad-1.8*_v5TexScale);xB.fillStyle=`rgb(${bv},${bv},${bv})`;dh(xB,rad-2.1*_v5TexScale);xR.fillStyle=`rgb(${rg},${rg},${rg})`;dh(xR,rad-1.8*_v5TexScale);}
  return {map:finTex(cC,true),bumpMap:finTex(cB,false),roughnessMap:finTex(cR,false)};
}
function makeSOFISet(){
  const W=_v5Sz(1024),H=_v5Sz(1024),cC=document.createElement('canvas'),cB=document.createElement('canvas');[cC,cB].forEach(v=>{v.width=W;v.height=H});
  const xC=cC.getContext('2d'),xB=cB.getContext('2d');xC.fillStyle='#cc6524';xC.fillRect(0,0,W,H);xB.fillStyle='#808080';xB.fillRect(0,0,W,H);
  const step=Math.max(16,Math.round(64*_v5TexScale));
  for(let y=0;y<H;y+=step){xC.fillStyle='rgba(95,40,10,.14)';xC.fillRect(0,y,W,Math.max(2,6*_v5TexScale));xB.fillStyle='#5c5c5c';xB.fillRect(0,y,W,Math.max(2,4*_v5TexScale));}
  const specks=_v5IsLow?2400:6000;
  for(let i=0;i<specks;i++){xC.fillStyle=Math.random()>.5?'rgba(235,148,72,.18)':'rgba(98,38,10,.20)';xC.fillRect(Math.random()*W,Math.random()*H,3,3);}
  return {map:finTex(cC,true),bumpMap:finTex(cB,false)};
}
function makePaintSet(base,stripe,style){
  const W=_v5Sz(1024),H=_v5Sz(1024),sc=_v5TexScale,cC=document.createElement('canvas'),cB=document.createElement('canvas');[cC,cB].forEach(v=>{v.width=W;v.height=H});
  const xC=cC.getContext('2d'),xB=cB.getContext('2d');xC.fillStyle=base;xC.fillRect(0,0,W,H);xB.fillStyle='#808080';xB.fillRect(0,0,W,H);
  for(let vx=0;vx<W;vx+=64*sc){xC.fillStyle='rgba(25,30,42,.11)';xC.fillRect(vx,0,2,H);xB.fillStyle='#5c5c5c';xB.fillRect(vx,0,2,H);}
  for(let y=128*sc;y<H;y+=256*sc){xC.fillStyle='rgba(20,24,34,.26)';xC.fillRect(0,y,W,3);xB.fillStyle='#3a3a3a';xB.fillRect(0,y,W,3);for(let rx=12*sc;rx<W;rx+=20*sc){xC.fillStyle='rgba(40,46,58,.32)';xC.fillRect(rx,y-8*sc,3,3);xC.fillRect(rx,y+8*sc,3,3);}}
  if(style==='saturnS1'){xC.fillStyle='#141820';xC.fillRect(0,0,W,120*sc);xC.fillRect(0,H-135*sc,W,135*sc);xC.fillRect(0,300*sc,256*sc,589*sc);xC.fillRect(512*sc,300*sc,256*sc,589*sc);xC.fillStyle='#c42820';xC.font=`bold ${Math.round(88*sc)}px sans-serif`;xC.textAlign='center';['U','S','A'].forEach((ch,i)=>{xC.fillText(ch,384*sc,(470+i*122)*sc);xC.fillText(ch,896*sc,(470+i*122)*sc)});xC.fillStyle='#c42820';xC.fillRect(0,145*sc,W,22*sc);}
  else if(style==='saturnS2'){xC.fillStyle='#141820';xC.fillRect(0,0,W,90*sc);xC.fillRect(0,H-140*sc,256*sc,140*sc);xC.fillRect(512*sc,H-140*sc,256*sc,140*sc);xC.fillStyle='#c42820';xC.fillRect(0,112*sc,W,18*sc);}
  else if(style==='saturnS4B'){xC.fillStyle='#141820';xC.fillRect(0,0,W,85*sc);xC.fillRect(0,H-175*sc,W,175*sc);xC.fillStyle='#c42820';xC.fillRect(0,108*sc,W,16*sc);}
  else if(style==='falconS1'){xC.fillStyle='#181d26';xC.fillRect(0,0,W,46*sc);xC.fillRect(0,H-64*sc,W,64*sc);const s=xC.createLinearGradient(0,H*.18,0,H);s.addColorStop(0,'rgba(24,22,20,.02)');s.addColorStop(.68,'rgba(34,28,24,.30)');s.addColorStop(1,'rgba(16,14,13,.62)');xC.fillStyle=s;xC.fillRect(0,H*.18,W,H*.82);xC.fillStyle='rgba(36,52,78,.82)';xC.font=`bold ${Math.round(56*sc)}px sans-serif`;xC.textAlign='center';['S','P','A','C','E','X'].forEach((ch,i)=>{xC.fillText(ch,256*sc,(280+i*88)*sc);xC.fillText(ch,768*sc,(280+i*88)*sc)});xC.fillStyle='#1d2e52';xC.fillRect(468*sc,145*sc,88*sc,48*sc);xC.fillStyle='#c8322a';for(let k=0;k<4;k++)xC.fillRect(468*sc,(149+k*12)*sc,88*sc,5*sc);xC.fillStyle='#1d2e52';xC.fillRect(468*sc,145*sc,36*sc,26*sc);}
  else if(style==='cz5'){xC.fillStyle='#1e4e9e';xC.fillRect(0,110*sc,W,34*sc);xC.fillStyle='#d12a24';xC.fillRect(0,152*sc,W,16*sc);xC.fillStyle='#1e4e9e';xC.fillRect(0,H-130*sc,W,28*sc);xC.fillStyle='#1c3e7e';xC.font=`bold ${Math.round(72*sc)}px sans-serif`;xC.textAlign='center';['C','Z','5'].forEach((ch,i)=>{xC.fillText(ch,256*sc,(430+i*105)*sc);xC.fillText(ch,768*sc,(430+i*105)*sc)});}
  else if(style==='srb'){xC.fillStyle='#161a22';xC.fillRect(0,0,W,54*sc);xC.fillRect(0,H-78*sc,W,78*sc);for(const ry of[210,420,630,840]){xC.fillStyle='#22262e';xC.fillRect(0,ry*sc,W,14*sc);}xC.fillStyle='#d85a20';xC.fillRect(0,74*sc,W,24*sc);}
  else if(style==='clean'){xC.fillStyle=stripe;xC.fillRect(0,0,W,36*sc);xC.fillRect(0,H-36*sc,W,36*sc);}
  return {map:finTex(cC,true),bumpMap:finTex(cB,false)};
}
function makeGoldFoilSet(){
  const S=_v5Sz(1024),sc=_v5TexScale,cC=document.createElement('canvas'),cB=document.createElement('canvas');[cC,cB].forEach(v=>{v.width=v.height=S});
  const xC=cC.getContext('2d'),xB=cB.getContext('2d');xC.fillStyle='#c4891e';xC.fillRect(0,0,S,S);xB.fillStyle='#808080';xB.fillRect(0,0,S,S);
  const facets=_v5IsLow?1200:3000;
  for(let i=0;i<facets;i++){const px=Math.random()*S,py=Math.random()*S,sz=(12+Math.random()*44)*sc,ang=Math.random()*Math.PI*2,b=Math.random();const fill=(ctx,v)=>{ctx.fillStyle=v;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+Math.cos(ang)*sz,py+Math.sin(ang)*sz);ctx.lineTo(px+Math.cos(ang+2.1)*sz*.85,py+Math.sin(ang+2.1)*sz*.85);ctx.closePath();ctx.fill()};fill(xC,b>.66?'rgba(255,226,120,.34)':b>.33?'rgba(198,136,24,.28)':'rgba(78,44,6,.36)');const bv=Math.floor(40+b*190);fill(xB,`rgba(${bv},${bv},${bv},.55)`);}
  for(let i=0;i<S;i+=128*sc){xC.fillStyle='rgba(92,48,8,.52)';xC.fillRect(i,0,7*sc,S);xC.fillRect(0,i,S,7*sc);}
  return {map:finTex(cC,true),bumpMap:finTex(cB,false)};
}
function makeSolarTex(){
  const S=_v5Sz(512),sc=_v5TexScale,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');
  x.fillStyle='#0d2244';x.fillRect(0,0,S,S);
  const sy=Math.max(8,Math.round(32*sc)),sx=Math.max(16,Math.round(64*sc));
  for(let y=0;y<S;y+=sy)for(let px=0;px<S;px+=sx){x.fillStyle='#133060';x.fillRect(px+1,y+1,sx-2,sy-2);x.strokeStyle='rgba(155,190,235,.45)';x.lineWidth=1;x.strokeRect(px+1,y+1,sx-2,sy-2);}
  return finTex(c,true);
}
function makeInjectorTex(){
  const S=_v5Sz(512),sc=_v5TexScale,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');x.fillStyle='#101216';x.fillRect(0,0,S,S);
  for(let ring=28;ring<225;ring+=24){const n=Math.max(8,Math.floor(ring*.24));for(let i=0;i<n;i++){const a=i*Math.PI*2/n;x.fillStyle='#08090c';x.beginPath();x.arc(S/2+Math.cos(a)*ring*sc,S/2+Math.sin(a)*ring*sc,Math.max(2,5.2*sc),0,Math.PI*2);x.fill();x.strokeStyle='rgba(155,134,110,.52)';x.lineWidth=1.2;x.stroke();}}
  return finTex(c,true);
}

let _v5Ready=false, sWht=null;
const M={};
const _tankMatCache=new Map();
function ensureV5Assets(){
  if(_v5Ready)return;
  _v5Ready=true;
  const sHero=makeHeroMetalSet(),tGlow=makeThermalGlowMap(),sSteel=makeSteelSet(),sTPS=makeTPSSet(),sSOFI=makeSOFISet(),
    sSat1=makePaintSet('#f3f5f8','#141820','saturnS1'),sSat2=makePaintSet('#f3f5f8','#141820','saturnS2'),sSat3=makePaintSet('#f3f5f8','#141820','saturnS4B'),
    sFal1=makePaintSet('#f1f3f7','#181d26','falconS1'),sCZ5=makePaintSet('#f2f4f8','#1e4e9e','cz5'),sSRB=makePaintSet('#f3f4f6','#161a22','srb'),
    sGold=makeGoldFoilSet(),tSolar=makeSolarTex(),tInj=makeInjectorTex();
  sWht=makePaintSet('#f0f3f7','#222832','clean');
  Object.assign(M,{
    heroBell:new T.MeshStandardMaterial({color:0xd8dfe8,metalness:.92,roughness:.28,map:sHero.map,bumpMap:sHero.bumpMap,bumpScale:.036,roughnessMap:sHero.roughnessMap,emissiveMap:tGlow,emissive:new T.Color(0xffffff),emissiveIntensity:0}),
    steel:new T.MeshStandardMaterial({color:0xffffff,metalness:.94,roughness:.24,map:sSteel.map,bumpMap:sSteel.bumpMap,bumpScale:.018,roughnessMap:sSteel.roughnessMap}),
    tps:new T.MeshStandardMaterial({color:0xffffff,metalness:.20,roughness:.88,map:sTPS.map,bumpMap:sTPS.bumpMap,bumpScale:.055,roughnessMap:sTPS.roughnessMap}),
    sofi:new T.MeshStandardMaterial({color:0xffffff,metalness:.05,roughness:.92,map:sSOFI.map,bumpMap:sSOFI.bumpMap,bumpScale:.048}),
    saturnS1:new T.MeshStandardMaterial({color:0xffffff,metalness:.14,roughness:.54,map:sSat1.map,bumpMap:sSat1.bumpMap,bumpScale:.024}),
    saturnS2:new T.MeshStandardMaterial({color:0xffffff,metalness:.14,roughness:.54,map:sSat2.map,bumpMap:sSat2.bumpMap,bumpScale:.022}),
    saturnS4B:new T.MeshStandardMaterial({color:0xffffff,metalness:.14,roughness:.54,map:sSat3.map,bumpMap:sSat3.bumpMap,bumpScale:.022}),
    falconS1:new T.MeshStandardMaterial({color:0xffffff,metalness:.16,roughness:.58,map:sFal1.map,bumpMap:sFal1.bumpMap,bumpScale:.024}),
    cz5:new T.MeshStandardMaterial({color:0xffffff,metalness:.14,roughness:.50,map:sCZ5.map,bumpMap:sCZ5.bumpMap,bumpScale:.020}),
    srb:new T.MeshStandardMaterial({color:0xffffff,metalness:.12,roughness:.56,map:sSRB.map,bumpMap:sSRB.bumpMap,bumpScale:.024}),
    white:new T.MeshStandardMaterial({color:0xffffff,metalness:.16,roughness:.52,map:sWht.map,bumpMap:sWht.bumpMap,bumpScale:.020}),
    insulW:new T.MeshStandardMaterial({color:0xe8e3d8,metalness:.04,roughness:.92}),
    chrome:new T.MeshStandardMaterial({color:0xe4e9f0,metalness:.96,roughness:.18}),
    alum:new T.MeshStandardMaterial({color:0xb8c0cc,metalness:.88,roughness:.30}),
    dark:new T.MeshStandardMaterial({color:0x242a34,metalness:.70,roughness:.40}),
    carbon:new T.MeshStandardMaterial({color:0x14171e,metalness:.34,roughness:.56}),
    ti:new T.MeshStandardMaterial({color:0x8690a0,metalness:.92,roughness:.28}),
    amberBolt:new T.MeshStandardMaterial({color:0xd89228,metalness:.62,roughness:.38}),
    redValve:new T.MeshStandardMaterial({color:0xc42620,metalness:.64,roughness:.30}),
    copper:new T.MeshStandardMaterial({color:0xba6e46,metalness:.88,roughness:.30}),
    ceramic:new T.MeshStandardMaterial({color:0xd8dce2,metalness:.06,roughness:.76}),
    gold:new T.MeshStandardMaterial({color:0xffffff,metalness:.92,roughness:.30,map:sGold.map,bumpMap:sGold.bumpMap,bumpScale:.045}),
    solar:new T.MeshStandardMaterial({map:tSolar,metalness:.62,roughness:.22}),
    nzInner:new T.MeshStandardMaterial({color:0x191b20,metalness:.72,roughness:.60,emissive:0x000000,emissiveIntensity:0,side:T.BackSide}),
    inj:new T.MeshStandardMaterial({map:tInj,metalness:.55,roughness:.58,emissive:0x000000,emissiveIntensity:0}),
    glass:new T.MeshStandardMaterial({color:0x081e3a,metalness:.96,roughness:.06}),
    black:new T.MeshStandardMaterial({color:0x0b0d12,metalness:.28,roughness:.72}),
    thrustRed:new T.MeshStandardMaterial({color:0xa6261e,metalness:.48,roughness:.44}),
    trussGreen:new T.MeshStandardMaterial({color:0x4a5a47,metalness:.55,roughness:.48}),
    gunmetal:new T.MeshStandardMaterial({color:0x2e343d,metalness:.88,roughness:.36})
  });
}

function tintedTankMat(hex){
  ensureV5Assets();
  const key=String(hex||'#dce3ec').toLowerCase();
  let m=_tankMatCache.get(key);
  if(!m){
    const c=new T.Color(key);
    m=new T.MeshStandardMaterial({color:c,metalness:c.getHSL({}).l<0.35?.62:.28,roughness:.42,map:sWht.map,bumpMap:sWht.bumpMap,bumpScale:.024});
    _tankMatCache.set(key,m);
  }
  return m;
}
function mergeV5StaticMeshes(g){
  if(!g||!g.isObject3D||g.name==='pl'||g.name==='cn')return;
  for(const ch of g.children.slice())mergeV5StaticMeshes(ch);
  const buckets=new Map();
  for(const ch of g.children){
    if(!ch.isMesh||ch.isInstancedMesh||ch.isSkinnedMesh||ch.visible===false||ch.children.length>0)continue;
    if(!ch.geometry||!ch.material||Array.isArray(ch.material))continue;
    if(ch.userData&&ch.userData.isPlume)continue;
    if(!ch.material.isMeshStandardMaterial&&!ch.material.isMeshPhysicalMaterial)continue;
    if(ch.material.transparent||ch.material.opacity<1)continue;
    const key=ch.material.uuid+'|'+(ch.castShadow?1:0)+'|'+(ch.receiveShadow?1:0);
    let arr=buckets.get(key);if(!arr){arr=[];buckets.set(key,arr);}arr.push(ch);
  }
  for(const list of buckets.values()){
    if(list.length<2)continue;
    const geos=[];
    for(const ch of list){
      ch.updateMatrix();
      let ng=null;
      try{ng=ch.geometry.index?ch.geometry.toNonIndexed():ch.geometry.clone();}catch(_){ng=null;}
      if(!ng)continue;
      ng.applyMatrix4(ch.matrix);
      geos.push(ng);
    }
    if(geos.length<2){geos.forEach(x=>x.dispose&&x.dispose());continue;}
    let total=0;for(const x of geos)total+=(x.attributes.position?x.attributes.position.count:0);
    if(!total){geos.forEach(x=>x.dispose&&x.dispose());continue;}
    const pos=new Float32Array(total*3),nor=new Float32Array(total*3),uv=new Float32Array(total*2);
    let off=0;
    for(const x of geos){
      const p=x.attributes.position,n=x.attributes.normal,u=x.attributes.uv,c=p?p.count:0;
      if(!c)continue;
      pos.set(p.array.subarray(0,c*3),off*3);
      if(n&&n.array)nor.set(n.array.subarray(0,c*3),off*3);
      if(u&&u.array)uv.set(u.array.subarray(0,c*2),off*2);
      off+=c;
    }
    const merged=new T.BufferGeometry();
    merged.setAttribute('position',new T.BufferAttribute(pos,3));
    merged.setAttribute('normal',new T.BufferAttribute(nor,3));
    merged.setAttribute('uv',new T.BufferAttribute(uv,2));
    merged.computeBoundingSphere();
    const mm=new T.Mesh(merged,list[0].material);
    mm.castShadow=list[0].castShadow;mm.receiveShadow=list[0].receiveShadow;
    mm.userData.v5Merged=true;
    for(const ch of list){if(ch.geometry&&ch.geometry.dispose)try{ch.geometry.dispose()}catch(_){}g.remove(ch);}
    for(const x of geos)if(x.dispose)try{x.dispose()}catch(_){}
    g.add(mm);
  }
}

/* ===== 4. GLSL Shader Plumes ===== */
const PLUME_VERT=`varying vec2 vUv;varying vec3 vNormalV;varying vec3 vViewDir;void main(){vUv=uv;vec4 mvPos=modelViewMatrix*vec4(position,1.0);vNormalV=normalize(normalMatrix*normal);vViewDir=normalize(-mvPos.xyz);gl_Position=projectionMatrix*mvPos;}`;
const PLUME_FRAG=`uniform float uTime;uniform float uIntensity;uniform vec3 uCoreCol;uniform vec3 uMidCol;uniform vec3 uOuterCol;uniform float uShockFreq;uniform float uShockSharp;varying vec2 vUv;varying vec3 vNormalV;varying vec3 vViewDir;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);vec2 u=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);}float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<3;i++){v+=a*noise(p);p*=2.07;a*=0.5;}return v;}void main(){float d=1.0-vUv.y;float fres=pow(abs(dot(normalize(vNormalV),normalize(vViewDir))),1.35);float turb=mix(fbm(vec2(vUv.x*8.0,d*5.5-uTime*16.0)),fbm(vec2(vUv.x*16.0+3.1,d*9.0-uTime*26.0)),0.45);float shockWave=uShockFreq>0.1?pow(max(0.0,sin((d*uShockFreq-0.15)*6.28318)),uShockSharp):0.0;float shocks=shockWave*smoothstep(0.02,0.12,d)*smoothstep(0.92,0.18,d)*pow(fres,1.4);float axial=smoothstep(0.0,0.05,d)*pow(max(0.0,1.0-d),1.32);float alpha=(axial*(0.48+0.52*turb)*fres+shocks*0.72)*uIntensity;vec3 col=mix(uOuterCol,uMidCol,smoothstep(0.15,0.75,fres*(1.0-d*0.55)));col=mix(col,uCoreCol,clamp(shocks*1.15+smoothstep(0.0,0.22,1.0-d)*pow(fres,2.2)*0.9,0.0,1.0));gl_FragColor=vec4(col*(1.25+shocks*1.3),clamp(alpha,0.0,1.0));}`;
const PLUME_PRESETS={
  methalox:{core:0xf4f9ff,mid:0x6eb8ff,outer:0x3f6ee8,shockFreq:5.2,shockSharp:5.5,light:0x88baff,lightI:4.2},
  hydrolox:{core:0xffffff,mid:0x9ad0ff,outer:0x4b7fc4,shockFreq:4.4,shockSharp:4.8,light:0xb4d8ff,lightI:2.8},
  kerolox: {core:0xfff7dc,mid:0xffb24c,outer:0xe05814,shockFreq:3.8,shockSharp:4.2,light:0xffa042,lightI:5.4},
  srb:     {core:0xffffff,mid:0xffdf94,outer:0xf08420,shockFreq:2.2,shockSharp:3.2,light:0xffcf78,lightI:6.2},
  vac:     {core:0xffe4e0,mid:0xc46098,outer:0x4b389c,shockFreq:0.0,shockSharp:4.0,light:0xd87860,lightI:2.6},
  nuclear: {core:0xf5f9ff,mid:0x8ec8ff,outer:0x5b64d8,shockFreq:3.2,shockSharp:5.0,light:0x9ab8ff,lightI:3.0},
  xenon:   {core:0xeefeff,mid:0x5ce2ff,outer:0x2462d4,shockFreq:0.0,shockSharp:6.0,light:0x46d8ff,lightI:2.2}
};
function makeShaderPlume(rTop,rBot,len,propKey,opacity){
  const p=PLUME_PRESETS[propKey]||PLUME_PRESETS.methalox,g=new T.Group();g.userData.isPlume=1;g.visible=false;
  const mat=new T.ShaderMaterial({uniforms:{uTime:{value:0},uIntensity:{value:opacity||1.0},uCoreCol:{value:new T.Color(p.core)},uMidCol:{value:new T.Color(p.mid)},uOuterCol:{value:new T.Color(p.outer)},uShockFreq:{value:p.shockFreq},uShockSharp:{value:p.shockSharp}},vertexShader:PLUME_VERT,fragmentShader:PLUME_FRAG,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
  const m1=new T.Mesh(new T.CylinderGeometry(rTop,rBot,len,36,14,true),mat);m1.position.y=-len/2;g.add(m1);
  const mat2=mat.clone();mat2.uniforms={uTime:mat.uniforms.uTime,uIntensity:{value:(opacity||1.0)*0.34},uCoreCol:{value:new T.Color(p.mid)},uMidCol:{value:new T.Color(p.outer)},uOuterCol:{value:new T.Color(p.outer).multiplyScalar(0.45)},uShockFreq:{value:p.shockFreq*0.5},uShockSharp:{value:2.0}};
  const m2=new T.Mesh(new T.CylinderGeometry(rTop*1.12,rBot*1.55,len*1.18,28,8,true),mat2);m2.position.y=-len*0.59;g.add(m2);return g;
}

/* ===== 5. Shared V5 Aerospace Builders ===== */
let activeGlowMats=[],heatLevel=0,wireMode=false;
function makeStrut(p1,p2,r,mat){const v=new T.Vector3().subVectors(p2,p1),m=new T.Mesh(new T.CylinderGeometry(r,r,v.length(),10),mat);m.position.copy(p1).addScaledVector(v,.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());m.castShadow=true;return m;}
function addTube(grp,pts,r,mat,bellows){const c=new T.CatmullRomCurve3(pts),mesh=new T.Mesh(new T.TubeGeometry(c,Math.max(20,pts.length*10),r,14,false),mat);mesh.castShadow=true;grp.add(mesh);if(bellows)for(let i=1;i<=bellows;i++){const u=i/(bellows+1),p=c.getPoint(u),tan=c.getTangent(u),cl=new T.Mesh(new T.TorusGeometry(r*1.16,r*.20,8,18),M.dark);cl.position.copy(p);cl.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),tan);grp.add(cl);}}
function corrugatedBellGeo(rT,rB,h,segs,ribs,amp,exp){const pts=[],N=ribs?ribs*4:28;for(let i=0;i<=N;i++){const u=i/N,y=u*h-h/2,bR=rT+(rB-rT)*Math.pow(1-u,exp||.66),w=ribs?Math.sin(u*ribs*Math.PI*2)*amp*(u<.96&&u>.03?1:0.2):0;pts.push(new T.Vector2(Math.max(.03,bR+w),y));}return new T.LatheGeometry(pts,segs||64);}
function addBoltRing(grp,r,y,n,sz,mat){const fl=new T.Mesh(new T.TorusGeometry(r,Math.max(.025,sz*.42),8,48),M.dark);fl.rotation.x=Math.PI/2;fl.position.y=y;grp.add(fl);for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=new T.Mesh(new T.BoxGeometry(sz,sz*.75,sz*.85),mat||M.amberBolt);b.position.set(Math.cos(a)*(r+sz*.2),y,Math.sin(a)*(r+sz*.2));b.rotation.y=-a;grp.add(b);}}

function addTVCActuators(g, rT, yTop, yMid, mat){
  for(const s of [-1, 1]){
    const a = s * Math.PI * 0.25 + (s > 0 ? 0 : Math.PI * 0.5);
    const pTop = new T.Vector3(Math.cos(a) * rT * 1.48, yTop + 0.92, Math.sin(a) * rT * 1.48);
    const pBot = new T.Vector3(Math.cos(a) * rT * 1.18, yMid, Math.sin(a) * rT * 1.18);
    g.add(makeStrut(pTop, pBot, Math.max(0.025, rT * 0.08), mat || M.chrome));
    const mid = pTop.clone().lerp(pBot, 0.45);
    const cyl = new T.Mesh(new T.CylinderGeometry(rT * 0.125, rT * 0.125, pTop.distanceTo(pBot) * 0.44, 14), M.dark);
    cyl.position.copy(mid);
    cyl.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), pBot.clone().sub(pTop).normalize());
    g.add(cyl);
  }
}

function addHatbands(g, rT, rB, hB, baseY, count, exp, mat, altMat){
  for(let i = 1; i <= count; i++){
    const u = i / (count + 1);
    const y = baseY + u * hB - hB / 2;
    const rad = rT + (rB - rT) * Math.pow(1 - u, exp || 0.62);
    const m = (altMat && i % 2 === 0) ? altMat : (mat || M.alum);
    const band = new T.Mesh(new T.TorusGeometry(rad * 1.018, Math.max(0.018, rB * 0.026), 8, 56), m);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    g.add(band);
  }
}

function addThrustRingAndTruss(g, rTopRing, yRing, yLow, rLow){
  // Inspired by 1000031888.jpg: crimson-red bolted thrust ring + olive-green diagonal tubular trusses + gold avionics box
  const ring = new T.Mesh(new T.TorusGeometry(rTopRing, Math.max(0.045, rTopRing * 0.08), 10, 48), M.thrustRed);
  ring.rotation.x = Math.PI / 2; ring.position.y = yRing; g.add(ring);
  addBoltRing(g, rTopRing * 1.04, yRing, 20, Math.max(0.032, rTopRing * 0.042), M.amberBolt);
  for(let i = 0; i < 8; i++){
    const a = i * Math.PI / 4;
    const a2 = a + (i % 2 ? 0.34 : -0.34);
    g.add(makeStrut(
      new T.Vector3(Math.cos(a) * rTopRing * 0.96, yRing - 0.04, Math.sin(a) * rTopRing * 0.96),
      new T.Vector3(Math.cos(a2) * rLow, yLow, Math.sin(a2) * rLow),
      Math.max(0.024, rTopRing * 0.030), M.trussGreen
    ));
  }
  const avBox = new T.Mesh(new T.BoxGeometry(rTopRing * 0.34, Math.max(0.24, (yRing - yLow) * 0.52), rTopRing * 0.22), M.gold);
  avBox.position.set(rTopRing * 0.42, (yRing + yLow) * 0.52, rTopRing * 0.44);
  avBox.rotation.y = -0.65;
  g.add(avBox);
}

function addRedStripeDuct(g, pts, r){
  addTube(g, pts, r, M.alum, 6);
  const c = new T.CatmullRomCurve3(pts);
  for(const u of [0.28, 0.72]){
    const p = c.getPoint(u), tan = c.getTangent(u);
    const band = new T.Mesh(new T.TorusGeometry(r * 1.08, r * 0.14, 8, 18), M.redValve);
    band.position.copy(p);
    band.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), tan);
    g.add(band);
  }
}

function addSensorLines(g, rT, rB, hB, baseY, exp, nLines){
  for(let i = 0; i < (nLines || 4); i++){
    const a = i * Math.PI * 2 / (nLines || 4) + 0.35;
    const pts = [];
    for(let j = 0; j <= 6; j++){
      const u = 0.08 + j * 0.14;
      const rad = (rT + (rB - rT) * Math.pow(1 - u, exp || 0.62)) * 1.045;
      pts.push(new T.Vector3(Math.cos(a) * rad, baseY + u * hB - hB / 2, Math.sin(a) * rad));
    }
    addTube(g, pts, Math.max(0.012, rB * 0.012), M.chrome, 0);
  }
}

function buildDetailedEngine(cfg){
  const g = new T.Group(), rT = cfg.rT, rB = cfg.rB, hB = cfg.hB, baseY = hB * 0.5 + 0.45;
  const kS = rB / 1.85; // Proportional scale factor for ALL sub-assemblies (fixes tiny engine overshoot!)
  const bellMat = M.heroBell.clone(); bellMat.color.setHex(cfg.color || 0xd8dfe8);
  const bellExp = cfg.exp || 0.62;
  const yBot = baseY - hB / 2, yTop = baseY + hB / 2;

  if(cfg.type === 'star48'){
    // NASA/Thiokol STAR 48 solid motor: filament-wound oval case + working red-hot carbon-phenolic nozzle
    const caseMesh = new T.Mesh(new T.SphereGeometry(rB * 0.72, 40, 32), M.ti);
    caseMesh.scale.set(1, 0.90, 1);
    caseMesh.position.y = baseY + hB * 0.36;
    caseMesh.castShadow = caseMesh.receiveShadow = true;
    g.add(caseMesh);
    const polarBoss = new T.Mesh(new T.CylinderGeometry(rB * 0.24, rB * 0.28, 0.24 * kS, 28), M.dark);
    polarBoss.position.y = baseY + hB * 0.36 + rB * 0.66;
    g.add(polarBoss);
    addBoltRing(g, rB * 0.62, baseY + hB * 0.14, 24, 0.06 * kS, M.amberBolt);
    const nzMat = M.heroBell.clone(); nzMat.color.setHex(0x282c34); nzMat.side = T.DoubleSide;
    const nz = new T.Mesh(corrugatedBellGeo(rT * 0.85, rB * 0.78, hB * 0.56, 48, 0, 0, 0.56), nzMat);
    nz.position.y = baseY - hB * 0.20;
    g.add(nz);
    const inMat = M.nzInner.clone();
    const injMat = M.inj.clone();
    activeGlowMats.push({inMat, injMat, outerMat: nzMat, propKey: 'srb', heatScale: 1.55});
    addBoltRing(g, rB * 0.78, baseY - hB * 0.48, 20, 0.07 * kS, M.amberBolt);
    const pl = makeShaderPlume(rB * 0.68, rB * 0.32, 4.8 * Math.max(0.7, kS), 'srb', 1.2);
    pl.position.y = baseY - hB * 0.48;
    g.add(pl);
    return g;
  }

  // Standard NASA Rao parabolic regeneratively-cooled bell nozzle
  const bell = new T.Mesh(corrugatedBellGeo(rT, rB, hB, 72, cfg.ribs || 18, (cfg.ribAmp || 0.042) * kS, bellExp), bellMat);
  bell.position.y = baseY; bell.castShadow = bell.receiveShadow = true; g.add(bell);
  const inMat = M.nzInner.clone();
  const bellIn = new T.Mesh(corrugatedBellGeo(rT * 0.90, rB * 0.93, hB * 0.98, 48, 0, 0, bellExp), inMat);
  bellIn.position.y = baseY; g.add(bellIn);
  const injMat = M.inj.clone();
  const inj = new T.Mesh(new T.CircleGeometry(rT * 0.96, 36), injMat);
  inj.rotation.x = Math.PI / 2; inj.position.y = baseY + hB * 0.43; g.add(inj);
  activeGlowMats.push({inMat, injMat, outerMat: bellMat, propKey: cfg.prop || 'kerolox', heatScale: cfg.heatScale || 1.65});

  addBoltRing(g, rB * 0.985, yBot + 0.04, 24, Math.max(0.05, 0.12 * kS), M.amberBolt);
  const neck = new T.Mesh(new T.CylinderGeometry(rT * 1.30, rT * 1.12, 0.40 * kS, 40), M.alum);
  neck.position.y = yTop + 0.15 * kS; g.add(neck);
  const neckFl = new T.Mesh(new T.TorusGeometry(rT * 1.30, 0.055 * kS, 10, 40), M.dark);
  neckFl.rotation.x = Math.PI / 2; neckFl.position.y = yTop + 0.32 * kS; g.add(neckFl);

  // Gimbal mount & crosshead directly above powerhead
  const gimbal = new T.Mesh(new T.CylinderGeometry(rT * 0.68, rT * 0.92, 0.44 * kS, 28), M.dark);
  gimbal.position.y = yTop + 1.05 * kS; g.add(gimbal);

  if(cfg.type === 'f1'){
    const boot = new T.Mesh(corrugatedBellGeo(rT * 1.10, rB * 0.64, hB * 0.38, 48, 0, 0, 0.70), M.insulW);
    boot.position.y = baseY + hB * 0.30; g.add(boot);
    const man = new T.Mesh(new T.TorusGeometry(rB * 0.80, rB * 0.135, 18, 64), M.dark);
    man.rotation.x = Math.PI / 2; man.position.y = baseY - hB * 0.08; g.add(man);
    addHatbands(g, rT, rB, hB, baseY, 5, bellExp, M.gunmetal, M.dark);
    const tp = new T.Mesh(new T.CylinderGeometry(rB * 0.24, rB * 0.22, hB * 0.36, 28), M.alum);
    tp.position.set(-rB * 0.86, yTop + 0.32 * kS, 0.16 * kS); g.add(tp);
    const hx = new T.Mesh(new T.CylinderGeometry(rB * 0.19, rB * 0.21, hB * 0.56, 24), M.dark);
    hx.position.set(-rB * 0.88, baseY + hB * 0.22, 0.12 * kS); hx.rotation.z = 0.08; g.add(hx);
    addRedStripeDuct(g, [new T.Vector3(rB * 0.62, yTop + 0.25 * kS, -0.14 * kS), new T.Vector3(rB * 0.85, baseY + hB * 0.15, 0.08 * kS), new T.Vector3(rB * 0.80, baseY - hB * 0.08, 0)], rB * 0.082);
    addThrustRingAndTruss(g, rB * 0.92, yTop + 1.25 * kS, yTop + 0.35 * kS, rT * 1.18);
    addTVCActuators(g, rT, yTop, baseY + hB * 0.26, M.chrome);
  } else if(cfg.type === 'rs25'){
    // Inspired by 1000031886.jpg: alternating bright silver / dark gunmetal hatbands, red-striped feed ducts, volute turbopump, longitudinal sensor tubes
    addHatbands(g, rT, rB, hB, baseY, 9, bellExp, M.alum, M.gunmetal);
    addSensorLines(g, rT, rB, hB, baseY, bellExp, 6);
    const throatCol = new T.Mesh(new T.CylinderGeometry(rT * 1.18, rT * 1.06, hB * 0.18, 40), M.copper);
    throatCol.position.y = yTop + 0.04 * kS; g.add(throatCol);
    for(const s of [-1, 1]){
      const pump = new T.Mesh(new T.CylinderGeometry(rT * 0.56, rT * 0.48, 1.08 * kS, 32), s < 0 ? M.alum : M.ti);
      pump.position.set(s * rB * 0.64, yTop + 0.44 * kS, s * 0.08 * kS); g.add(pump);
      // Spiral volute intake torus (iconic RS-25 detail in 1000031886.jpg)
      const vol = new T.Mesh(new T.TorusGeometry(rT * 0.44, rT * 0.18, 14, 32), M.alum);
      vol.position.set(s * rB * 0.64, yTop + 0.88 * kS, rT * 0.42); g.add(vol);
      addRedStripeDuct(g, [new T.Vector3(s * rB * 0.64, yTop + 0.14 * kS, 0.20 * kS), new T.Vector3(s * rB * 0.52, baseY + hB * 0.22, rB * 0.42), new T.Vector3(0, baseY + hB * 0.16, rB * 0.56)], Math.min(0.14 * kS, rB * 0.075));
    }
    addThrustRingAndTruss(g, rB * 0.88, yTop + 1.38 * kS, yTop + 0.42 * kS, rT * 1.15);
    addTVCActuators(g, rT, yTop, baseY + hB * 0.28, M.chrome);
  } else if(cfg.type === 'nerva'){
    const shield = new T.Mesh(new T.CylinderGeometry(rB * 0.90, rB * 0.82, 0.34 * kS, 40), M.dark);
    shield.position.y = yTop + 2.68 * kS; g.add(shield);
    const core = new T.Mesh(new T.CylinderGeometry(rB * 0.72, rB * 0.68, 2.05 * kS, 40), M.ti);
    core.position.y = yTop + 1.52 * kS; g.add(core);
    for(let i = 0; i < 12; i++){
      const a = i * Math.PI / 6;
      const dr = new T.Mesh(new T.CylinderGeometry(0.088 * kS, 0.088 * kS, 1.84 * kS, 14), i % 2 ? M.alum : M.redValve);
      dr.position.set(Math.cos(a) * rB * 0.70, yTop + 1.52 * kS, Math.sin(a) * rB * 0.70);
      g.add(dr);
    }
    addBoltRing(g, rB * 0.74, yTop + 0.52 * kS, 20, 0.06 * kS, M.amberBolt);
    addBoltRing(g, rB * 0.74, yTop + 2.50 * kS, 20, 0.06 * kS, M.amberBolt);
    addRedStripeDuct(g, [new T.Vector3(-rB * 0.72, yTop + 2.25 * kS, 0), new T.Vector3(-rB * 0.92, yTop + 1.02 * kS, 0.22 * kS), new T.Vector3(-rT * 1.18, yTop + 0.12 * kS, 0.12 * kS)], 0.08 * kS);
    addRedStripeDuct(g, [new T.Vector3(rB * 0.72, yTop + 2.25 * kS, 0), new T.Vector3(rB * 0.92, yTop + 1.02 * kS, -0.22 * kS), new T.Vector3(rT * 1.18, yTop + 0.12 * kS, -0.12 * kS)], 0.08 * kS);
  } else if(cfg.type === 'lmde'){
    const boot = new T.Mesh(corrugatedBellGeo(rT * 1.12, rB * 0.64, hB * 0.42, 40, 0, 0, 0.70), M.gold);
    boot.position.y = baseY + hB * 0.28; g.add(boot);
    addBoltRing(g, rB * 0.65, baseY + hB * 0.06, 20, 0.06 * kS, M.amberBolt);
    addTVCActuators(g, rT, yTop, baseY + hB * 0.24, M.gold);
  } else if(cfg.type === 'merlin'){
    addHatbands(g, rT, rB, hB, baseY, 4, bellExp, M.gunmetal, M.dark);
    addSensorLines(g, rT, rB, hB, baseY, bellExp, 3);
    const gg = new T.Mesh(new T.CylinderGeometry(rB * 0.12, rB * 0.135, hB * 0.94, 20), M.carbon);
    gg.position.set(rB * 0.90, baseY - 0.10, 0.10 * kS); gg.rotation.z = -0.07; g.add(gg);
    const pump = new T.Mesh(new T.CylinderGeometry(rT * 0.60, rT * 0.54, 0.80 * kS, 28), M.alum);
    pump.position.set(rB * 0.64, yTop + 0.42 * kS, 0.12 * kS); g.add(pump);
    addRedStripeDuct(g, [new T.Vector3(-rT * 1.10, yTop + 0.40 * kS, 0.30 * kS), new T.Vector3(-rB * 0.50, baseY + hB * 0.18, rB * 0.56), new T.Vector3(rB * 0.40, baseY - hB * 0.08, rB * 0.42)], Math.min(0.13 * kS, rB * 0.072));
    addTVCActuators(g, rT, yTop, baseY + hB * 0.26, M.chrome);
  } else if(cfg.type === 'mvac'){
    const col = new T.Mesh(new T.CylinderGeometry(rT * 1.48, rT * 2.15, hB * 0.24, 36), M.copper);
    col.position.y = yTop + 0.26 * kS; g.add(col);
    addHatbands(g, rT, rB, hB, baseY, 6, bellExp, M.gunmetal, M.dark);
    addTube(g, [new T.Vector3(-rT * 1.25, yTop + 0.60 * kS, 0.24 * kS), new T.Vector3(-rT * 1.65, baseY + hB * 0.30, rT * 0.9), new T.Vector3(rB * 0.45, baseY + hB * 0.16, rB * 0.65)], Math.min(0.12 * kS, rB * 0.07), M.alum, 5);
    addTVCActuators(g, rT, yTop, baseY + hB * 0.30, M.chrome);
  } else {
    // High-detail hero / Raptor / BE-3 CAD + real-photo hybrid (fully scaled by kS!)
    addSensorLines(g, rT, rB, hB, baseY, bellExp, 4);
    addTube(g, [new T.Vector3(-rB * 0.72, yTop + 0.10 * kS, 0.34 * kS), new T.Vector3(-rB * 0.70, yTop - 0.38 * kS, 0.84 * kS), new T.Vector3(-rB * 0.18, yTop - 0.64 * kS, rB * 0.66), new T.Vector3(rB * 0.46, yTop - 0.86 * kS, rB * 0.62), new T.Vector3(rB * 0.84, baseY + 0.48 * kS, rB * 0.36), new T.Vector3(rB * 0.86, baseY - 0.40 * kS, -0.16 * kS), new T.Vector3(rB * 0.64, yBot + 0.75 * kS, -0.88 * kS), new T.Vector3(0.16 * kS, yBot + 0.50 * kS, -rB * 0.86)], Math.min(0.22 * kS, rB * 0.12), cfg.pipeMat || M.alum, 14);
    const tx = -rB * 0.76, tz = 0.16 * kS;
    const pb = new T.Mesh(new T.CylinderGeometry(0.42 * kS, 0.38 * kS, 1.02 * kS, 32), M.alum); pb.position.set(tx, yTop + 0.54 * kS, tz); g.add(pb);
    const pc = new T.Mesh(new T.CylinderGeometry(0.48 * kS, 0.48 * kS, 0.12 * kS, 32), M.dark); pc.position.set(tx, yTop + 1.08 * kS, tz); g.add(pc);
    const ic = new T.Mesh(new T.CylinderGeometry(0.22 * kS, 0.28 * kS, 1.08 * kS, 24), M.chrome); ic.position.set(tx, yTop + 1.72 * kS, tz); g.add(ic);
    for(const dy of [1.22, 1.62, 2.02, 2.32]){const rg = new T.Mesh(new T.TorusGeometry((dy < 1.7 ? 0.46 : dy < 2.1 ? 0.36 : 0.24) * kS, 0.03 * kS, 8, 28), M.alum); rg.rotation.x = Math.PI / 2; rg.position.set(tx, yTop + dy * kS, tz); g.add(rg);}
    for(let i = 0; i < 8; i++){const a = i * Math.PI / 4; g.add(makeStrut(new T.Vector3(tx + Math.cos(a) * 0.46 * kS, yTop + 1.18 * kS, tz + Math.sin(a) * 0.46 * kS), new T.Vector3(tx + Math.cos(a) * 0.22 * kS, yTop + 2.42 * kS, tz + Math.sin(a) * 0.22 * kS), 0.026 * kS, M.chrome));}
    const hat = new T.Mesh(new T.ConeGeometry(0.26 * kS, 0.30 * kS, 24), M.alum); hat.position.set(tx, yTop + 2.58 * kS, tz); g.add(hat);
    const bridge = new T.Mesh(new T.CylinderGeometry(0.22 * kS, 0.22 * kS, 2.28 * kS, 24), M.alum); bridge.rotation.z = Math.PI / 2; bridge.position.set(0, yTop + 0.96 * kS, -0.06 * kS); g.add(bridge);
    const blk = new T.Mesh(new T.BoxGeometry(0.96 * kS, 0.80 * kS, 0.82 * kS), M.dark); blk.position.set(0.16 * kS, yTop + 0.78 * kS, -0.04 * kS); g.add(blk);
    [[-0.24, 1.68, 0.10, 0.11, 0.70], [0.22, 1.72, -0.18, 0.09, 0.46], [0.54, 1.05, 0.44, 0.08, 0.35], [-0.48, 0.82, 0.40, 0.07, 0.32]].forEach(([x, dy, z, r, h]) => {
      const st = new T.Mesh(new T.CylinderGeometry(r * 0.55 * kS, r * 0.65 * kS, h * kS, 16), M.redValve); st.position.set(x * kS, yTop + dy * kS, z * kS); g.add(st);
      const wh = new T.Mesh(new T.CylinderGeometry(r * 1.35 * kS, r * 1.35 * kS, 0.08 * kS, 18), M.redValve); wh.position.set(x * kS, yTop + (dy + h * 0.48) * kS, z * kS); g.add(wh);
    });
    const rx = 1.04 * kS, rz = 0.05 * kS;
    const rc = new T.Mesh(new T.CylinderGeometry(0.26 * kS, 0.30 * kS, 1.40 * kS, 24), M.alum); rc.position.set(rx, yTop + 1.10 * kS, rz); g.add(rc);
    const rd = new T.Mesh(new T.SphereGeometry(0.26 * kS, 18, 12), M.chrome); rd.position.set(rx, yTop + 1.82 * kS, rz); g.add(rd);
    addRedStripeDuct(g, [new T.Vector3(rx, yTop + 2.04 * kS, rz), new T.Vector3(rx + 0.24 * kS, yTop + 2.42 * kS, rz), new T.Vector3(rx + 0.58 * kS, yTop + 2.28 * kS, rz), new T.Vector3(rx + 0.62 * kS, yTop + 1.42 * kS, rz - 0.08 * kS), new T.Vector3(rx + 0.48 * kS, yTop + 0.30 * kS, rz - 0.12 * kS), new T.Vector3(rT * 1.32, baseY + 1.45 * kS, -0.22 * kS)], 0.048 * kS);
    if(cfg.heavyRing !== false && kS > 0.72) addThrustRingAndTruss(g, rB * 0.86, yTop + 1.56 * kS, yTop + 0.52 * kS, rT * 1.24);
    addTVCActuators(g, rT, yTop, baseY + hB * 0.24, M.chrome);
  }

  const pl = makeShaderPlume(rB * 0.86, rB * 0.38, Math.min(5.2, 6.2 * Math.max(0.55, kS)), cfg.prop || 'kerolox', 1.18);
  pl.position.y = yBot - 0.03; g.add(pl);
  return g;
}

function makeRealEngine(type, rB, hB, detailed){
  const g = new T.Group(), isF1 = type === 'f1', isRS25 = type === 'rs25', isMerlin = type === 'merlin', isMVac = type === 'mvac', isLMDE = type === 'lmde', isNERVA = type === 'nerva';
  const rT = rB * (isMVac ? 0.16 : isRS25 ? 0.28 : isF1 ? 0.34 : 0.32);
  const propKey = isF1 || isMerlin ? 'kerolox' : isRS25 ? 'hydrolox' : isMVac ? 'vac' : isNERVA ? 'nuclear' : isLMDE ? 'hydrolox' : 'methalox';
  const mat = M.heroBell.clone(); mat.color.setHex(isRS25 ? 0xe6ebf2 : isF1 ? 0x626872 : isMerlin ? 0x3a3d44 : isMVac ? 0x4b4f5a : 0x8e98a6);
  const exp = isMVac ? 0.52 : 0.66;
  const bell = new T.Mesh(corrugatedBellGeo(rT, rB, hB, 48, isMVac ? 6 : isRS25 ? 14 : 10, rB * 0.022, exp), mat);
  bell.castShadow = bell.receiveShadow = true; g.add(bell);
  const inMat = M.nzInner.clone();
  g.add(new T.Mesh(corrugatedBellGeo(rT * 0.91, rB * 0.93, hB * 0.98, 32, 0, 0, exp), inMat));
  const injMat = M.inj.clone();
  const inj = new T.Mesh(new T.CircleGeometry(rT * 0.95, 24), injMat);
  inj.rotation.x = Math.PI / 2; inj.position.y = hB * 0.44; g.add(inj);
  activeGlowMats.push({inMat, injMat, outerMat: mat, propKey, heatScale: isMVac ? 1.85 : 1.35});
  addBoltRing(g, rB * 0.97, -hB / 2, 12, rB * 0.085, M.amberBolt);
  if(isF1){
    const man = new T.Mesh(new T.TorusGeometry(rB * 0.80, rB * 0.125, 12, 40), M.dark);
    man.rotation.x = Math.PI / 2; man.position.y = -hB * 0.06; g.add(man);
    const boot = new T.Mesh(corrugatedBellGeo(rT * 1.08, rB * 0.62, hB * 0.34, 32, 0, 0, 0.70), M.insulW);
    boot.position.y = hB * 0.33; g.add(boot);
  }
  if(isRS25){
    addHatbands(g, rT, rB, hB, 0, 7, exp, M.alum, M.gunmetal);
  }
  if(isMerlin){
    const gg = new T.Mesh(new T.CylinderGeometry(rB * 0.13, rB * 0.14, hB * 0.88, 12), M.carbon);
    gg.position.set(rB * 0.86, -hB * 0.04, 0.10); gg.rotation.z = -0.08; g.add(gg);
  }
  if(isLMDE){
    const boot = new T.Mesh(corrugatedBellGeo(rT * 1.08, rB * 0.62, hB * 0.34, 32, 0, 0, 0.70), M.gold);
    boot.position.y = hB * 0.33; g.add(boot);
  }
  if(isNERVA){
    const core = new T.Mesh(new T.CylinderGeometry(rB * 0.92, rB * 0.86, hB * 0.62, 28), M.ti);
    core.position.y = hB * 0.76; g.add(core);
    for(let i = 0; i < 10; i++){
      const a = i * Math.PI / 5;
      const rd = new T.Mesh(new T.CylinderGeometry(rB * 0.08, rB * 0.08, hB * 0.28, 10), M.redValve);
      rd.position.set(Math.cos(a) * rB * 0.74, hB * 1.12, Math.sin(a) * rB * 0.74); g.add(rd);
    }
  }
  const dome = new T.Mesh(new T.CylinderGeometry(rT * 1.32, rT * 1.06, hB * 0.24, 24), M.alum);
  dome.position.y = hB * 0.50; g.add(dome);
  if(detailed && !isNERVA){
    addRedStripeDuct(g, [new T.Vector3(-rT * 1.15, hB * 0.55, rT * 0.55), new T.Vector3(0, hB * 0.32, rB * 0.66), new T.Vector3(rB * 0.78, -hB * 0.12, rB * 0.32)], rB * 0.095);
    const rv = new T.Mesh(new T.CylinderGeometry(rB * 0.06, rB * 0.06, hB * 0.28, 10), M.redValve);
    rv.position.set(0, hB * 0.72, rT * 0.52); g.add(rv);
  }
  return g;
}

function makeHallThruster(sc){
  // NASA AEPS / NEXT-inspired annular ceramic Hall-effect ion thruster (every sub-part physically connected!)
  const g=new T.Group();
  const baseY=0.58*sc;
  // Upper mounting flange + PPU harness bulkhead
  const mount=new T.Mesh(new T.CylinderGeometry(.82*sc,.86*sc,.14*sc,40),M.alum);mount.position.y=baseY+.40*sc;g.add(mount);
  addBoltRing(g,.84*sc,baseY+.44*sc,16,.038*sc,M.amberBolt);
  const core=new T.Mesh(new T.CylinderGeometry(.72*sc,.72*sc,.64*sc,40),M.dark);core.position.y=baseY+.02*sc;g.add(core);
  // 8 shielded magnetic coils with copper windings clamped by steel straps
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    const pole=new T.Mesh(new T.BoxGeometry(.13*sc,.56*sc,.13*sc),M.ti);pole.position.set(Math.cos(a)*.74*sc,baseY+.02*sc,Math.sin(a)*.74*sc);pole.rotation.y=-a;g.add(pole);
    const coil=new T.Mesh(new T.CylinderGeometry(.068*sc,.068*sc,.46*sc,14),M.copper);coil.position.set(Math.cos(a)*.80*sc,baseY+.02*sc,Math.sin(a)*.80*sc);g.add(coil);
    // Clamping collar connecting coil to core
    const br=new T.Mesh(new T.BoxGeometry(.10*sc,.08*sc,.16*sc),M.dark);br.position.set(Math.cos(a)*.76*sc,baseY+.22*sc,Math.sin(a)*.76*sc);br.rotation.y=-a;g.add(br);
  }
  // Top xenon manifold ring + 4 braided power conduits
  const man=new T.Mesh(new T.TorusGeometry(.52*sc,.045*sc,10,36),M.chrome);man.rotation.x=Math.PI/2;man.position.y=baseY+.49*sc;g.add(man);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+Math.PI/4;
    addTube(g,[new T.Vector3(Math.cos(a)*.48*sc,baseY+.49*sc,Math.sin(a)*.48*sc),new T.Vector3(Math.cos(a)*.68*sc,baseY+.36*sc,Math.sin(a)*.68*sc),new T.Vector3(Math.cos(a)*.76*sc,baseY+.18*sc,Math.sin(a)*.76*sc)],.028*sc,M.alum,3);
  }
  // Front magnetic guard plate + concentric boron-nitride ceramic discharge rings
  const ring=new T.Mesh(new T.CylinderGeometry(.86*sc,.84*sc,.12*sc,40),M.ti);ring.position.y=baseY-.34*sc;g.add(ring);
  const cerO=new T.Mesh(new T.TorusGeometry(.52*sc,.068*sc,12,48),M.ceramic);cerO.rotation.x=Math.PI/2;cerO.position.y=baseY-.41*sc;g.add(cerO);
  const cerI=new T.Mesh(new T.TorusGeometry(.32*sc,.058*sc,12,48),M.ceramic);cerI.rotation.x=Math.PI/2;cerI.position.y=baseY-.41*sc;g.add(cerI);
  const centerPole=new T.Mesh(new T.CylinderGeometry(.26*sc,.26*sc,.14*sc,28),M.dark);centerPole.position.y=baseY-.38*sc;g.add(centerPole);
  const plMat=new T.MeshBasicMaterial({color:0x5ce2ff,transparent:true,opacity:.24,side:T.DoubleSide});
  const plRing=new T.Mesh(new T.RingGeometry(.33*sc,.51*sc,48),plMat);plRing.rotation.x=Math.PI/2;plRing.position.y=baseY-.44*sc;g.add(plRing);
  activeGlowMats.push({inMat:plMat,injMat:plMat,propKey:'xenon'});
  // Mounted hollow cathode neutralizer (bolted cleanly onto rim!)
  g.add(makeStrut(new T.Vector3(.82*sc,baseY-.32*sc,0),new T.Vector3(.62*sc,baseY-.48*sc,0),.03*sc,M.ti));
  const cath=new T.Mesh(new T.CylinderGeometry(.042*sc,.052*sc,.18*sc,14),M.alum);cath.position.set(.58*sc,baseY-.49*sc,0);cath.rotation.z=-.52;g.add(cath);
  const pl=makeShaderPlume(.48*sc,.26*sc,2.2*sc,'xenon',.92);pl.position.y=baseY-.45*sc;g.add(pl);return g;
}

function makeVASIMREngine(sc){
  // NASA/Ad Astra VX-200 VASIMR Plasma Thruster: bolted RF bulkhead, clamped superconducting solenoids, magnetic nozzle
  const g=new T.Group();
  // Bolted top structural bulkhead + RF powerhead box
  const topBulk=new T.Mesh(new T.CylinderGeometry(.74*sc,.78*sc,.24*sc,40),M.dark);topBulk.position.y=2.65*sc;g.add(topBulk);
  const topFlange=new T.Mesh(new T.TorusGeometry(.76*sc,.05*sc,10,40),M.thrustRed);topFlange.rotation.x=Math.PI/2;topFlange.position.y=2.76*sc;g.add(topFlange);
  addBoltRing(g,.78*sc,2.76*sc,16,.04*sc,M.amberBolt);
  const rfBox=new T.Mesh(new T.BoxGeometry(.42*sc,.56*sc,.34*sc),M.alum);rfBox.position.set(.58*sc,2.22*sc,0);g.add(rfBox);
  const rfRed=new T.Mesh(new T.BoxGeometry(.44*sc,.08*sc,.36*sc),M.redValve);rfRed.position.set(.58*sc,2.46*sc,0);g.add(rfRed);
  // Central quartz/ceramic plasma discharge chamber
  const tube=new T.Mesh(new T.CylinderGeometry(.30*sc,.32*sc,2.22*sc,36),M.ceramic);tube.position.y=1.54*sc;g.add(tube);
  // 3 superconducting solenoid magnets WITH solid inner collar & 4 radial clamping gussets (zero floating rings!)
  const coilYs=[.88,1.54,2.18];
  coilYs.forEach((cy)=>{
    const inner=new T.Mesh(new T.CylinderGeometry(.42*sc,.42*sc,.22*sc,36),M.dark);inner.position.y=cy*sc;g.add(inner);
    const coil=new T.Mesh(new T.TorusGeometry(.52*sc,.105*sc,14,40),M.copper);coil.rotation.x=Math.PI/2;coil.position.y=cy*sc;g.add(coil);
    const jacket=new T.Mesh(new T.TorusGeometry(.52*sc,.112*sc,8,40,Math.PI*0.35),M.ti);jacket.rotation.x=Math.PI/2;jacket.rotation.z=.4;jacket.position.y=cy*sc;g.add(jacket);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      g.add(makeStrut(new T.Vector3(Math.cos(a)*.31*sc,cy*sc,Math.sin(a)*.31*sc),new T.Vector3(Math.cos(a)*.60*sc,cy*sc,Math.sin(a)*.60*sc),.036*sc,M.alum));
    }
  });
  // 4 longitudinal titanium tie-rods bolted into top bulkhead & bottom magnetic nozzle
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    g.add(makeStrut(new T.Vector3(Math.cos(a)*.62*sc,2.60*sc,Math.sin(a)*.62*sc),new T.Vector3(Math.cos(a)*.56*sc,.56*sc,Math.sin(a)*.56*sc),.042*sc,M.ti));
  }
  // Dual argon/xenon feed lines from top bulkhead down the side
  for(const s of[-1,1]){
    addRedStripeDuct(g,[new T.Vector3(s*.36*sc,2.72*sc,0),new T.Vector3(s*.70*sc,2.30*sc,.26*sc),new T.Vector3(s*.68*sc,.88*sc,.22*sc),new T.Vector3(s*.44*sc,.58*sc,.10*sc)],.028*sc);
  }
  // Divergent ribbed magnetic exit nozzle (DoubleSide)
  const magMat=M.ti.clone();magMat.side=T.DoubleSide;
  const magNz=new T.Mesh(new T.CylinderGeometry(.38*sc,.62*sc,.46*sc,36,1,true),magMat);magNz.position.y=.40*sc;g.add(magNz);
  const exitFl=new T.Mesh(new T.TorusGeometry(.62*sc,.036*sc,10,36),M.dark);exitFl.rotation.x=Math.PI/2;exitFl.position.y=.18*sc;g.add(exitFl);
  const plMat=new T.MeshBasicMaterial({color:0x66e4ff,transparent:true,opacity:.26,side:T.DoubleSide});
  const glowDisc=new T.Mesh(new T.CircleGeometry(.36*sc,32),plMat);glowDisc.rotation.x=Math.PI/2;glowDisc.position.y=.22*sc;g.add(glowDisc);
  activeGlowMats.push({inMat:plMat,injMat:plMat,propKey:'xenon'});
  const pl=makeShaderPlume(.48*sc,.22*sc,2.3*sc,'xenon',1.02);pl.position.y=.17*sc;g.add(pl);return g;
}

function makeSweptFlap(w,h,t,mat,tpsMat,isTop){
  const g=new T.Group(),s=new T.Shape();if(isTop){s.moveTo(0,0);s.lineTo(w*.92,h*.18);s.lineTo(w*.56,h);s.lineTo(0,h*.86);s.closePath();}else{s.moveTo(0,0);s.lineTo(w,h*.10);s.lineTo(w*.60,h);s.lineTo(0,h*.95);s.closePath();}
  const geo=new T.ExtrudeGeometry(s,{depth:t,bevelEnabled:true,bevelThickness:t*.36,bevelSize:t*.28,bevelSegments:3});geo.translate(0,0,-t/2);
  g.add(new T.Mesh(geo,mat));if(tpsMat){const p=new T.Mesh(geo.clone(),tpsMat);p.scale.set(1,1,.44);p.position.z=t*.55;g.add(p);}
  const hinge=new T.Mesh(new T.CylinderGeometry(t*.86,t*1.02,h*(isTop?.88:.96),16),M.dark);hinge.position.set(0,h*(isTop?.44:.48),0);g.add(hinge);return g;
}
function makeGridFin(w,h,d,mat){
  const g=new T.Group(),m=mat||M.ti,th=Math.max(.026,w*.065);
  [[0,h/2,w,th],[0,-h/2,w,th],[-w/2,0,th,h],[w/2,0,th,h]].forEach(([x,y,bw,bh])=>{const o=new T.Mesh(new T.BoxGeometry(bw,bh,d),m);o.position.set(x,y,0);g.add(o);});
  for(let i=-2;i<=2;i++){const vb=new T.Mesh(new T.BoxGeometry(th*.42,h,d*.88),m);vb.position.x=i*(w/6);g.add(vb);}
  for(let j=-1;j<=1;j++){const hb=new T.Mesh(new T.BoxGeometry(w,th*.42,d*.88),m);hb.position.y=j*(h/4);g.add(hb);}
  return g;
}

/* ===== 6. Universal V5 Game Part Factory (ALL 120 Parts!) ===== */
function _v5Box(root,skipPlume){
  root.updateMatrixWorld(true);const box=new T.Box3();
  root.traverse(o=>{
    if(!o.isMesh||!o.geometry)return;
    if(skipPlume){let a=o,pl=false;while(a){if(a.userData&&a.userData.isPlume){pl=true;break}a=a.parent}if(pl)return}
    try{box.expandByObject(o)}catch(_){}
  });
  return box;
}
function normalizeV5Part(root,p){
  if(!root||!p)return;
  const box=_v5Box(root,true),size=box.getSize(new T.Vector3()),c=box.getCenter(new T.Vector3());
  if(!Number.isFinite(size.x)||size.x<=0||size.y<=0||size.z<=0)return;
  const s=Math.min((p.r*2)/size.x,p.h/size.y,(p.r*2)/size.z);
  if(Number.isFinite(s)&&s>0){root.scale.multiplyScalar(s);root.position.set(-c.x*s,-c.y*s,-c.z*s);}
}
function buildPartV5(p){
  ensureV5Assets();
  const g=new T.Group();
  const r=Math.max(.35,p.r||.9),h=Math.max(.45,p.h||1.4),k=p.k;
  const sc=Math.min(2.8,Math.max(.85,2.7/Math.max(r,h*.52)));
  const root=new T.Group();
  const matP=tintedTankMat(p.c);

  if(k==='en'){
    if(p.id==='eVasimr'){
      const vx=makeVASIMREngine(1.1);vx.position.y=.35;root.add(vx);
    }else if(p.prof==='ion'){
      const ih=makeHallThruster(1.6);ih.position.y=1.2;root.add(ih);
    }else if(p.id==='eAeroL'){
      // True XRS-2200 Linear Truncated Aerospike wedge ramp + side combustor bank + truss frame
      const head=new T.Mesh(new T.BoxGeometry(r*2.1,.52,r*.95),M.dark);head.position.y=2.6;root.add(head);
      const shp=new T.Shape();shp.moveTo(-r*.52,1.25);shp.lineTo(r*.52,1.25);shp.lineTo(r*.18,0);shp.lineTo(-r*.18,0);shp.closePath();
      const rampGeo=new T.ExtrudeGeometry(shp,{depth:r*1.85,bevelEnabled:true,bevelThickness:.04,bevelSize:.03,bevelSegments:2});
      rampGeo.translate(0,0,-r*.925);rampGeo.rotateY(Math.PI/2);
      const rampMat=M.heroBell.clone();rampMat.color.setHex(0x6e7886);
      const ramp=new T.Mesh(rampGeo,rampMat);ramp.position.y=1.1;root.add(ramp);
      const tMat=M.nzInner.clone();const injMat=M.inj.clone();
      for(const s of[-1,1]){const bar=new T.Mesh(new T.BoxGeometry(r*1.9,.18,.14),injMat);bar.position.set(0,2.32,s*r*.44);root.add(bar);}
      activeGlowMats.push({inMat:tMat,injMat,outerMat:rampMat,propKey:'methalox',heatScale:1.9});
      addThrustRingAndTruss(root,r*1.08,3.15,2.62,r*.88);
      const pl=makeShaderPlume(r*.88,r*.28,4.0,'methalox',1.15);pl.position.y=1.08;root.add(pl);
    }else if(p.id==='eAer'){
      // Toroidal Aerospike plug engine
      const head=new T.Mesh(new T.CylinderGeometry(r*.98,r*.92,.58,40),M.alum);head.position.y=2.6;root.add(head);
      const spikeMat=M.heroBell.clone();spikeMat.color.setHex(0x7c8696);
      const spike=new T.Mesh(new T.ConeGeometry(r*.72,h*1.3,48),spikeMat);spike.rotation.x=Math.PI;spike.position.y=1.75;root.add(spike);
      const injMat=M.inj.clone();const tMat=M.nzInner.clone();
      const ringGlow=new T.Mesh(new T.TorusGeometry(r*.78,.08,10,48),injMat);ringGlow.rotation.x=Math.PI/2;ringGlow.position.y=2.32;root.add(ringGlow);
      activeGlowMats.push({inMat:tMat,injMat,outerMat:spikeMat,propKey:'methalox',heatScale:1.85});
      addBoltRing(root,r*.96,2.35,20,.08,M.amberBolt);
      const pl=makeShaderPlume(r*.78,r*.22,4.2,'methalox',1.1);pl.position.y=1.18;root.add(pl);
    }else if(p.nb>1){
      // Multi-bell cluster: mathematically ZERO floating gap! Thrust plate rests FLUSH on top of every engine dome/core
      const isNuc=p.prof==='nuc';
      const et=isNuc?'nerva':p.id==='eRaptor'?'raptor':'merlin';
      const engH=Math.min(1.65,Math.max(.68,h*.72));
      const engR=r*.36;
      const engY=1.25+engH*.50;
      const topClear=isNuc?(engH*1.26):(engH*.50+engH*.24);
      const plateY=engY+topClear+.14;
      const plate=new T.Mesh(new T.CylinderGeometry(r*1.02,r*1.04,.28,48),M.dark);plate.position.y=plateY;root.add(plate);
      const redRing=new T.Mesh(new T.TorusGeometry(r*1.04,.075,10,48),M.thrustRed);redRing.rotation.x=Math.PI/2;redRing.position.y=plateY;root.add(redRing);
      addBoltRing(root,r*1.08,plateY-.12,20,.055,M.amberBolt);
      // Central fuel distributor hub directly beneath plate
      const hub=new T.Mesh(new T.CylinderGeometry(r*.24,r*.28,Math.max(.26,topClear*.55),24),M.alum);hub.position.y=plateY-.24;root.add(hub);
      for(let i=0;i<p.nb;i++){
        const a=i*Math.PI*2/p.nb,rr=p.nb===3?r*.46:r*.52;
        const ex=Math.cos(a)*rr,ez=Math.sin(a)*rr;
        const eb=makeRealEngine(et,engR,engH,true);eb.position.set(ex,engY,ez);eb.rotation.y=-a;root.add(eb);
        // Solid gimbal column connecting engine dome directly into mounting plate!
        const neckTop=engY+(isNuc?engH*1.12:engH*.56);
        const col=new T.Mesh(new T.CylinderGeometry(engR*.42,engR*.52,Math.max(.08,plateY-neckTop),20),M.alum);
        col.position.set(ex,(plateY+neckTop)*.5,ez);root.add(col);
        // Diagonal green truss strut from engine collar to outer thrust ring
        root.add(makeStrut(new T.Vector3(ex,engY+engH*.38,ez),new T.Vector3(Math.cos(a)*r*.94,plateY-.08,Math.sin(a)*r*.94),Math.max(.022,engR*.08),M.trussGreen));
        // Manifold pipe from center hub to each engine dome
        root.add(makeStrut(new T.Vector3(0,plateY-.24,0),new T.Vector3(ex,engY+engH*.42,ez),Math.max(.02,engR*.07),M.chrome));
        const pl=makeShaderPlume(engR*.76,engR*.32,2.8,isNuc?'nuclear':p.id==='eRaptor'?'methalox':'kerolox',.95);pl.position.set(ex,engY-engH*.50,ez);root.add(pl);
      }
    }else{
      const et=p.id==='star48'?'star48':p.prof==='nuc'?'nerva':p.id==='eRS25'?'rs25':p.id==='eV'?'mvac':p.id==='eD'?'lmde':p.id==='eX'?'f1':p.id==='eL'?'hero':p.id==='be3'?'be3':p.id==='eM'?'merlin':'raptor';
      const prop=p.prof==='nuc'?'nuclear':p.prof==='solid'?'srb':et==='rs25'||et==='lmde'||et==='be3'?'hydrolox':et==='mvac'?'vac':et==='f1'||et==='merlin'||et==='hero'?'kerolox':'methalox';
      const eng=buildDetailedEngine({type:et,rT:Math.min(.78,Math.max(.26,r*.55)),rB:Math.min(2.05,Math.max(.75,r*1.38)),hB:Math.min(4.4,Math.max(1.85,h*1.85)),ribs:et==='mvac'?12:18,color:et==='rs25'?0xe8edf4:et==='merlin'?0x484d55:et==='f1'?0x7c8490:0xd4dbe6,pipeMat:et==='raptor'?M.copper:M.alum,prop,heatScale:et==='mvac'?2.1:1.65,heavyRing:et!=='merlin'});
      root.add(eng);
    }
  }else if(k==='pod'){
    if(p.id==='habRing'){
      const tor=new T.Mesh(new T.TorusGeometry(r*1.12,r*.28,24,64),M.white);tor.rotation.x=Math.PI/2;tor.position.y=2.2;root.add(tor);
      const hub=new T.Mesh(new T.CylinderGeometry(r*.38,r*.38,h*1.0,32),M.alum);hub.position.y=2.2;root.add(hub);
      for(let i=0;i<4;i++){const a=i*Math.PI/2;root.add(makeStrut(new T.Vector3(0,2.2,0),new T.Vector3(Math.cos(a)*r*1.05,2.2,Math.sin(a)*r*1.05),.18,M.ti));}
      addBoltRing(root,r*.40,2.2+h*.5,16,.07,M.amberBolt);
    }else if(p.id==='lm'){
      const desc=new T.Mesh(new T.CylinderGeometry(r*1.05,r*1.10,h*.55,8),M.gold);desc.position.y=1.2;root.add(desc);
      const asc=new T.Mesh(new T.CylinderGeometry(r*.75,r*.85,h*.5,10),M.ti);asc.position.y=1.2+h*.52;root.add(asc);
      for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;root.add(makeStrut(new T.Vector3(Math.cos(a)*r*.95,1.45,Math.sin(a)*r*.95),new T.Vector3(Math.cos(a)*r*1.58,.12,Math.sin(a)*r*1.58),.06,M.gold));const pd=new T.Mesh(new T.CylinderGeometry(.24,.28,.06,20),M.gold);pd.position.set(Math.cos(a)*r*1.58,.12,Math.sin(a)*r*1.58);root.add(pd);}
      const nz=makeRealEngine('lmde',r*.28,h*.35,true);nz.position.y=.52;root.add(nz);
    }else if(p.id==='crewDrag'||p.id==='pod'||p.id==='nsC'){
      const pts=[[0,0],[r,0],[r*1.02,.18*h],[r*.88,.55*h],[r*.58,.86*h],[r*.28,.97*h],[0,h]].map(a=>new T.Vector2(a[0],a[1]));
      const hull=new T.Mesh(new T.LatheGeometry(pts,56),matP);hull.position.y=.6;root.add(hull);
      const hs=new T.Mesh(new T.CylinderGeometry(r*1.01,r*1.04,.16,56),M.tps);hs.position.y=.62;root.add(hs);
      addBoltRing(root,r*1.03,.72,18,.06,M.amberBolt);
      for(const s of[-1,1]){const fr=new T.Mesh(new T.TorusGeometry(r*.18,.032,8,20),M.dark);fr.position.set(s*r*.34,.6+h*.56,r*.76);root.add(fr);const w=new T.Mesh(new T.SphereGeometry(r*.16,14,12),M.glass);w.position.set(s*r*.34,.6+h*.56,r*.78);root.add(w);}
    }else if(p.id==='roverPod'){
      const body=new T.Mesh(new T.CylinderGeometry(r*1.04,r*1.04,h*.86,8),M.white);body.position.y=h*.43+.6;root.add(body);
      const top=new T.Mesh(new T.BoxGeometry(r*1.64,.06,r*1.16),M.solar);top.position.y=h*.86+.64;root.add(top);
      const mast=new T.Mesh(new T.CylinderGeometry(.045,.055,h*.55,8),M.alum);mast.position.set(r*.55,h*.86+.95,0);root.add(mast);
      const cam=new T.Mesh(new T.BoxGeometry(.24,.22,.3),M.dark);cam.position.set(r*.55,h*.86+1.24,0);root.add(cam);
      addBoltRing(root,r*.95,.68,12,.05,M.amberBolt);
    }else if(p.id==='probe'){
      const body=new T.Mesh(new T.CylinderGeometry(r,r,h,8),M.gold);body.position.y=h/2+.6;root.add(body);
      addBoltRing(root,r*1.02,h+.58,12,.06,M.amberBolt);
      const dishMat=M.white.clone();dishMat.side=T.DoubleSide;const dish=new T.Mesh(new T.ConeGeometry(r*.72,.22,28,1,true),dishMat);dish.position.set(0,h+.82,0);dish.rotation.x=Math.PI;root.add(dish);
      const rv=new T.Mesh(new T.CylinderGeometry(.05,.05,.25,10),M.redValve);rv.position.set(r*.5,h+.70,r*.5);root.add(rv);
    }else if(p.id==='dockNode'){
      const hub=new T.Mesh(new T.CylinderGeometry(r,r,h,36),M.white);hub.position.y=h/2+.5;root.add(hub);
      for(let i=0;i<4;i++){const a=i*Math.PI/2;const p0=new T.Mesh(new T.CylinderGeometry(r*.42,r*.42,.38,24),M.alum);p0.rotation.z=Math.PI/2;p0.rotation.y=a;p0.position.set(Math.cos(a)*(r+.16),h/2+.5,Math.sin(a)*(r+.16));root.add(p0);}
    }else if(p.id==='beamHab'){
      const core=new T.Mesh(new T.CylinderGeometry(r*.92,r*.92,h,32),M.insulW);core.position.y=h/2+.4;root.add(core);
      for(let i=0;i<=5;i++){const rg=new T.Mesh(new T.TorusGeometry(r*.96,.055,8,40),M.dark);rg.rotation.x=Math.PI/2;rg.position.y=.4+i*(h/5);root.add(rg);}
    }else if(p.id==='cargoBay'){
      const hull=new T.Mesh(new T.CylinderGeometry(r,r,h,36),M.white);hull.position.y=h/2+.4;root.add(hull);
      for(const s of[-1,1]){const seam=new T.Mesh(new T.BoxGeometry(.05,h*.94,.08),M.dark);seam.position.set(s*r*.98,h/2+.4,0);root.add(seam);}
      addBoltRing(root,r*1.02,.46,18,.06,M.amberBolt);addBoltRing(root,r*1.02,h+.34,18,.06,M.amberBolt);
    }else if(p.id==='airlock'){
      const lower=new T.Mesh(new T.CylinderGeometry(r,r,h*.62,36),M.white);lower.position.y=.4+h*.31;root.add(lower);
      const upper=new T.Mesh(new T.CylinderGeometry(r*.68,r*.68,h*.38,36),M.alum);upper.position.y=.4+h*.81;root.add(upper);
      const hatch=new T.Mesh(new T.CylinderGeometry(r*.32,r*.32,.14,24),M.dark);hatch.rotation.x=Math.PI/2;hatch.position.set(0,.4+h*.35,r+.02);root.add(hatch);
    }else{
      const body=new T.Mesh(new T.CylinderGeometry(r,r,h,56),p.id==='telescope'?M.gold:matP);body.position.y=h/2+.4;root.add(body);
      addBoltRing(root,r*1.01,.45,20,.06,M.amberBolt);addBoltRing(root,r*1.01,h+.35,20,.06,M.amberBolt);
      const rw=new T.Mesh(new T.BoxGeometry(.09,h*.9,.14),M.dark);rw.position.set(r+.02,h/2+.4,0);root.add(rw);
      if(p.id==='lab'){for(const s of[-1,1]){const wp=new T.Mesh(new T.TorusGeometry(.16,.03,8,20),M.dark);wp.position.set(s*r*.98,h*.55+.4,0);wp.rotation.y=Math.PI/2;root.add(wp);const wg=new T.Mesh(new T.CircleGeometry(.15,16),M.glass);wg.position.set(s*(r+.01),h*.55+.4,0);wg.rotation.y=s*Math.PI/2;root.add(wg);}}
      if(p.id==='telescope'){const bafMat=M.black.clone();bafMat.side=T.DoubleSide;const baffle=new T.Mesh(new T.CylinderGeometry(r*.88,r*.88,.6,32,1,true),bafMat);baffle.position.y=h+.55;root.add(baffle);}
    }
  }else if(k==='tk'){
    if(p.id==='tkSph'){
      // True spherical cryogenic tank + equatorial girth ring + 4 truss legs
      const sp=new T.Mesh(new T.SphereGeometry(r*.98,40,32),M.sofi);sp.position.y=r+0.5;root.add(sp);
      const rg=new T.Mesh(new T.TorusGeometry(r*1.01,.05,8,48),M.dark);rg.rotation.x=Math.PI/2;rg.position.y=r+0.5;root.add(rg);
      for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;root.add(makeStrut(new T.Vector3(Math.cos(a)*r*.92,r+0.5,Math.sin(a)*r*.92),new T.Vector3(Math.cos(a)*r*.75,.1,Math.sin(a)*r*.75),.04,M.alum));}
    }else{
      const isHex=p.id==='tkHex',isX=p.id==='tkXenon';
      const body=new T.Mesh(new T.CylinderGeometry(r,r,h,isHex?6:56),isX?M.white:p.c==='#1a1e26'?M.carbon:matP);body.position.y=h/2+.4;root.add(body);
      addBoltRing(root,r*1.01,.45,isHex?6:18,.06,M.amberBolt);addBoltRing(root,r*1.01,h+.35,isHex?6:18,.06,M.amberBolt);
      if(isX){for(let i=0;i<5;i++){const band=new T.Mesh(new T.TorusGeometry(r*1.02,.04,8,40),M.copper);band.rotation.x=Math.PI/2;band.position.y=.6+i*(h-.4)/4;root.add(band);}}
      const rw=new T.Mesh(new T.BoxGeometry(.08,h*.92,.14),M.dark);rw.position.set(r+.02,h/2+.4,0);root.add(rw);
      const rv=new T.Mesh(new T.CylinderGeometry(.05,.05,.22,10),M.redValve);rv.position.set(-r*.5,h+.48,r*.5);root.add(rv);
    }
  }else if(k==='sb'){
    const body=new T.Mesh(new T.CylinderGeometry(r,r,h,48),M.srb);body.position.y=h/2+.68;root.add(body);
    const segs=p.id==='sbFive'?5:p.id==='sXL'?5:p.id==='sB'?4:3;
    for(let i=1;i<segs;i++){const jy=.68+(h*i)/segs;const jt=new T.Mesh(new T.TorusGeometry(r*1.018,Math.max(.022,r*.042),8,48),M.dark);jt.rotation.x=Math.PI/2;jt.position.y=jy;root.add(jt);}
    const aftSkirt=new T.Mesh(new T.CylinderGeometry(r*1.02,r*1.12,Math.min(.85,h*.14),40),M.white);aftSkirt.position.y=.72;root.add(aftSkirt);
    const fwdSkirt=new T.Mesh(new T.CylinderGeometry(r*.98,r*1.02,Math.min(.6,h*.1),40),M.white);fwdSkirt.position.y=h+.58;root.add(fwdSkirt);
    if(p.n==='r'){const cone=new T.Mesh(new T.ConeGeometry(r*.98,r*1.75,40),M.white);cone.position.y=h+.86+r*.86;root.add(cone);}
    else{const topRing=new T.Mesh(new T.TorusGeometry(r*.99,.055,10,48),M.dark);topRing.rotation.x=Math.PI/2;topRing.position.y=h+.66;root.add(topRing);}
    const sbNzMat=M.carbon.clone();sbNzMat.side=T.DoubleSide;const nz=new T.Mesh(new T.ConeGeometry(r*.72,r*1.02,32,1,true),sbNzMat);nz.position.y=.42;root.add(nz);
    const throatRg=new T.Mesh(new T.TorusGeometry(r*.46,.045,8,32),M.dark);throatRg.rotation.x=Math.PI/2;throatRg.position.y=.62;root.add(throatRg);
    const pl=makeShaderPlume(r*.62,r*.30,4.8,'srb',1.22);pl.position.y=-.08;root.add(pl);
  }else if(k==='dc'||k==='rw'||k==='rd'||k==='st'){
    if(p.id==='dcXL2'){
      for(const dy of[.4,h+.4]){const rg=new T.Mesh(new T.TorusGeometry(r,.08,10,48),M.dark);rg.rotation.x=Math.PI/2;rg.position.y=dy;root.add(rg);}
      const inner=new T.Mesh(new T.CylinderGeometry(r*.88,r*.88,h,36),M.carbon);inner.position.y=h/2+.4;root.add(inner);
      for(let i=0;i<24;i++){const a=i*Math.PI*2/24,post=new T.Mesh(new T.BoxGeometry(.06,h,.06),M.ti);post.position.set(Math.cos(a)*r,h/2+.4,Math.sin(a)*r);post.rotation.y=-a;root.add(post);}
    }else if(p.id==='dcQuad'||p.id==='truss'){
      addBoltRing(root,r,.45,16,.07,M.amberBolt);addBoltRing(root,r,h+.45,16,.07,M.amberBolt);
      const nBays=p.id==='truss'?3:1;
      for(let b=0;b<nBays;b++){
        const y0=.45+b*(h/nBays),y1=.45+(b+1)*(h/nBays);
        for(let i=0;i<8;i++){const a=i*Math.PI/4;root.add(makeStrut(new T.Vector3(Math.cos(a)*r,y0,Math.sin(a)*r),new T.Vector3(Math.cos(a+Math.PI/4)*r,y1,Math.sin(a+Math.PI/4)*r),.042,M.alum));root.add(makeStrut(new T.Vector3(Math.cos(a)*r,y0,Math.sin(a)*r),new T.Vector3(Math.cos(a)*r,y1,Math.sin(a)*r),.038,M.ti));}
      }
    }else if(k==='rd'){
      // Horizontal radial decoupler hydraulic pylon
      const wall=new T.Mesh(new T.BoxGeometry(.18,h,.42),M.dark);wall.position.set(-.32,1.2,0);root.add(wall);
      const arm=new T.Mesh(new T.BoxGeometry(.65,.18,.26),M.alum);arm.position.set(0,1.2,0);root.add(arm);
      const clamp=new T.Mesh(new T.BoxGeometry(.14,h*.85,.36),M.redValve);clamp.position.set(.32,1.2,0);root.add(clamp);
    }else if(p.id.startsWith('ad')||p.id.startsWith('paf')){
      // True conical tapered interstage adapter / payload adapter cone
      const cone=new T.Mesh(new T.CylinderGeometry(r*.68,r,h,48),M.white);cone.position.y=h/2+.5;root.add(cone);
      addBoltRing(root,r*1.01,.52,16,.06,M.amberBolt);addBoltRing(root,r*.69,h+.48,16,.05,M.amberBolt);
    }else if(p.id==='espa'){
      const ring=new T.Mesh(new T.CylinderGeometry(r,r,h,40),M.alum);ring.position.y=h/2+.5;root.add(ring);
      for(let i=0;i<4;i++){const a=i*Math.PI/2;const fl=new T.Mesh(new T.CylinderGeometry(.24,.28,.18,20),M.dark);fl.rotation.z=Math.PI/2;fl.rotation.y=a;fl.position.set(Math.cos(a)*(r+.10),h/2+.5,Math.sin(a)*(r+.10));root.add(fl);}
    }else if(p.id==='dockActive'||p.id==='dockPassive'){
      const collar=new T.Mesh(new T.CylinderGeometry(r*.94,r,h,40),M.white);collar.position.y=h/2+.5;root.add(collar);
      const port=new T.Mesh(new T.TorusGeometry(r*.72,.08,10,36),M.dark);port.rotation.x=Math.PI/2;port.position.y=h+.52;root.add(port);
      if(p.id==='dockActive'){for(let i=0;i<3;i++){const a=i*Math.PI*2/3;const pet=new T.Mesh(new T.ConeGeometry(.14,.28,4),M.alum);pet.position.set(Math.cos(a)*r*.72,h+.66,Math.sin(a)*r*.72);root.add(pet);}}
    }else if(p.id==='sasBox'){
      const oct=new T.Mesh(new T.CylinderGeometry(r,r,h,8),M.gold);oct.position.y=h/2+.5;root.add(oct);
      addBoltRing(root,r*1.02,h+.48,8,.06,M.dark);
    }else if(k==='rw'){
      const rim=new T.Mesh(new T.CylinderGeometry(r,r,h,40),M.dark);rim.position.y=h/2+.5;root.add(rim);
      const gyro=new T.Mesh(new T.TorusGeometry(r*.72,.12,12,40),M.copper);gyro.rotation.x=Math.PI/2;gyro.position.y=h/2+.5;root.add(gyro);
      addBoltRing(root,r*1.02,h+.48,14,.05,M.amberBolt);
    }else{
      const body=new T.Mesh(new T.CylinderGeometry(r,r,h,40),M.alum);body.position.y=h/2+.5;root.add(body);
      addBoltRing(root,r*1.02,.52,16,.06,M.amberBolt);addBoltRing(root,r*1.02,h+.48,16,.06,M.amberBolt);
    }
  }else if(k==='nos'){
    if(p.id==='isF'){
      // SFS ribbed interstage ring (was wrongly a nose cone!)
      const ring=new T.Mesh(new T.CylinderGeometry(r,r,h,48),M.carbon);ring.position.y=h/2+.4;root.add(ring);
      for(let i=0;i<16;i++){const a=i*Math.PI/8;const rib=new T.Mesh(new T.BoxGeometry(.06,h*.96,.08),M.alum);rib.position.set(Math.cos(a)*(r+.02),h/2+.4,Math.sin(a)*(r+.02));rib.rotation.y=-a;root.add(rib);}
      addBoltRing(root,r*1.02,.44,24,.06,M.amberBolt);addBoltRing(root,r*1.02,h+.36,24,.06,M.amberBolt);
    }else if(p.id==='f5'){
      // 5.2 m SFS payload fairing: two independent clamshell halves.
      const pts=[];for(let i=0;i<=24;i++){const u=i/24,y=u*h,rr=r*Math.pow(Math.cos(u*Math.PI/2),.76);pts.push(new T.Vector2(Math.max(.02,rr),y));}
      for(const side of [0,1]){const half=new T.Mesh(new T.LatheGeometry(pts,32,side*Math.PI,Math.PI),M.white);half.position.y=.5;root.add(half);}
      for(const sx of[-1,1]){const seam=new T.Mesh(new T.BoxGeometry(.045,h*.9,.07),M.dark);seam.position.set(sx*r*.93,.5+h*.45,0);root.add(seam);}
      addBoltRing(root,r*.72,.55,16,.045,M.amberBolt);
    }else{
      const pts=[];for(let i=0;i<=24;i++){const u=i/24,y=u*h,rr=r*Math.pow(Math.cos(u*Math.PI/2),.76);pts.push(new T.Vector2(Math.max(.02,rr),y));}
      const mesh=new T.Mesh(new T.LatheGeometry(pts,48),matP);mesh.position.y=.5;root.add(mesh);
      if(p.id.startsWith('f')){for(const s of[-1,1]){const seam=new T.Mesh(new T.BoxGeometry(.04,h*.92,.06),M.dark);seam.position.set(s*r*.99,.5+h*.46,0);root.add(seam);}}
      addBoltRing(root,r*1.01,.52,16,.05,M.amberBolt);
    }
  }else if(k==='hs'){
    if(p.id==='inflatableDecel'){
      // Wide LOFTID-style inflatable hypersonic decelerator skirt
      const skirt=new T.Mesh(new T.CylinderGeometry(r*.45,r*1.35,h*.85,48),M.sofi);skirt.position.y=.9;root.add(skirt);
      const rim=new T.Mesh(new T.TorusGeometry(r*1.35,.12,12,48),M.white);rim.rotation.x=Math.PI/2;rim.position.y=.9-h*.42;root.add(rim);
    }else{
      // Blunt conical Apollo/Orion ablative heat shield
      const hs=new T.Mesh(new T.CylinderGeometry(r*1.04,r*.78,h*.75,48),M.tps);hs.position.y=.72;root.add(hs);
      addBoltRing(root,r*1.04,.72+h*.36,20,.05,M.amberBolt);
    }
  }else if(k==='pc'){
    if(p.id==='pcQuad'){
      for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;const pk=new T.Mesh(new T.CylinderGeometry(.22,.26,.48,20),matP);pk.position.set(Math.cos(a)*.28,1.0,Math.sin(a)*.28);root.add(pk);}
    }else{
      const pk=new T.Mesh(new T.CylinderGeometry(r*.92,r,h,36),matP);pk.position.y=.85;root.add(pk);
      const cap=new T.Mesh(new T.CylinderGeometry(r*.42,r*.42,.12,20),M.redValve);cap.position.y=.85+h/2+.06;root.add(cap);
    }
  }else if(k==='sp'){
    if(p.id==='dishDeep'){
      // Parabolic Deep Space high-gain dish antenna (was wrongly a solar panel!)
      const mast=new T.Mesh(new T.CylinderGeometry(.08,.10,1.1,16),M.alum);mast.position.y=.95;root.add(mast);
      const dMat=M.white.clone();dMat.side=T.DoubleSide;
      const dish=new T.Mesh(new T.ConeGeometry(1.15,.36,40,1,true),dMat);dish.position.y=1.65;dish.rotation.x=Math.PI;root.add(dish);
      for(let i=0;i<3;i++){const a=i*Math.PI*2/3;root.add(makeStrut(new T.Vector3(Math.cos(a)*.85,1.68,Math.sin(a)*.85),new T.Vector3(0,2.45,0),.022,M.dark));}
      const feed=new T.Mesh(new T.CylinderGeometry(.08,.12,.18,16),M.gold);feed.position.y=2.48;root.add(feed);
    }else if(p.id==='radPanel'){
      // White ammonia thermal radiator wing (was wrongly a blue solar panel!)
      const mast=new T.Mesh(new T.CylinderGeometry(.05,.05,h*1.1,12),M.alum);mast.rotation.z=Math.PI/2;mast.position.y=1.6;root.add(mast);
      for(const s of[-1,1]){const pan=new T.Mesh(new T.BoxGeometry(1.45,.04,.82),M.white);pan.position.set(s*.88,1.6,0);root.add(pan);}
    }else{
      const mast=new T.Mesh(new T.CylinderGeometry(.06,.06,h*1.1,12),M.alum);mast.rotation.z=Math.PI/2;mast.position.y=1.6;root.add(mast);
      for(const s of[-1,1]){const pan=new T.Mesh(new T.BoxGeometry(Math.max(.85,r*1.8),.05,Math.max(.48,r*.95)),M.solar);pan.position.set(s*Math.max(.55,r*1.08),1.6,0);root.add(pan);}
    }
  }else if(k==='rc'){
    const rcsNozMat=M.alum.clone();rcsNozMat.side=T.DoubleSide;
    if(p.id==='gridFin'){
      const base=new T.Mesh(new T.CylinderGeometry(.24,.28,.45,20),M.dark);base.position.set(-.42,1.2,0);base.rotation.z=Math.PI/2;root.add(base);
      const gf=makeGridFin(1.15,.92,.14,M.ti);gf.position.set(.38,1.2,0);root.add(gf);
    }else if(p.id==='sepMotor'){
      const body=new T.Mesh(new T.CylinderGeometry(.15,.15,.68,24),M.white);body.position.y=1.35;body.rotation.z=-.24;root.add(body);
      const cap=new T.Mesh(new T.ConeGeometry(.15,.26,20),M.redValve);cap.position.set(-.09,1.78,0);cap.rotation.z=-.24;root.add(cap);
      const nz=new T.Mesh(new T.ConeGeometry(.13,.22,20,1,true),rcsNozMat);nz.position.set(.09,.96,0);nz.rotation.z=-.24;root.add(nz);
    }else if(p.id==='ullageMotor'){
      const fair=new T.Mesh(new T.BoxGeometry(.38,.88,.54),M.white);fair.position.y=1.32;root.add(fair);
      for(const sz of[-.14,.14]){const b=new T.Mesh(new T.CylinderGeometry(.09,.09,.78,18),M.dark);b.position.set(.06,1.28,sz);root.add(b);const nz=new T.Mesh(new T.ConeGeometry(.10,.20,18,1,true),rcsNozMat);nz.position.set(.06,.82,sz);root.add(nz);}
    }else if(p.id==='coldGas'){
      const copv=new T.Mesh(new T.SphereGeometry(.26,24,18),M.carbon);copv.position.y=1.38;root.add(copv);
      const collar=new T.Mesh(new T.TorusGeometry(.26,.03,8,28),M.alum);collar.rotation.x=Math.PI/2;collar.position.y=1.38;root.add(collar);
      for(const s of[-1,1]){const n=new T.Mesh(new T.ConeGeometry(.07,.20,14,1,true),rcsNozMat);n.position.set(s*.36,1.38,0);n.rotation.z=s*Math.PI/2;root.add(n);}
    }else{
      const pod=new T.Mesh(new T.BoxGeometry(.54,.44,.54),M.dark);pod.position.y=1.4;root.add(pod);
      addBoltRing(root,.32,1.62,8,.04,M.amberBolt);
      [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dz])=>{const n=new T.Mesh(new T.ConeGeometry(.095,.26,18,1,true),rcsNozMat);n.position.set(dx*.37,1.4,dz*.37);n.rotation.z=dx*Math.PI/2;n.rotation.x=-dz*Math.PI/2;root.add(n);});
    }
  }else if(k==='lg'){
    if(p.id==='airbag'){
      // Clustered spherical Mars landing airbags (was wrongly a leg strut!)
      for(const [x,y,z] of [[0,.95,0],[.46,.72,.28],[-.46,.72,.28],[.46,.72,-.28],[-.46,.72,-.28],[0,.72,.52]]){
        const b=new T.Mesh(new T.SphereGeometry(.38,24,18),M.insulW);b.position.set(x,y,z);root.add(b);
      }
    }else{
      const p1=new T.Vector3(-.6,2.2,0),p2=new T.Vector3(.9,.18,0);root.add(makeStrut(p1,p2,.09,M.carbon));
      root.add(makeStrut(new T.Vector3(-.5,1.0,0),new T.Vector3(.22,1.15,0),.05,M.alum));
      const pad=new T.Mesh(new T.CylinderGeometry(.32,.38,.09,24),M.ti);pad.position.copy(p2);root.add(pad);
    }
  }else if(k==='whl'){
    if(p.id==='rvBogie'){
      // 6-wheel rocker-bogie rover suspension (was wrongly 1 wheel!)
      for(const sz of[-.58,.58]){
        for(const wx of[-.88,0,.88]){
          const rim=new T.Mesh(new T.TorusGeometry(.24,.07,10,24),M.dark);rim.position.set(wx,.42,sz);root.add(rim);
          const hub=new T.Mesh(new T.CylinderGeometry(.08,.08,.12,14),M.gold);hub.rotation.x=Math.PI/2;hub.position.set(wx,.42,sz);root.add(hub);
        }
        root.add(makeStrut(new T.Vector3(-.88,.42,sz),new T.Vector3(0,.92,sz),.035,M.ti));
        root.add(makeStrut(new T.Vector3(.88,.42,sz),new T.Vector3(0,.92,sz),.035,M.ti));
        root.add(makeStrut(new T.Vector3(0,.42,sz),new T.Vector3(0,.92,sz),.035,M.alum));
      }
    }else{
      const rim=new T.Mesh(new T.TorusGeometry(r*.78,r*.18,16,40),M.dark);rim.position.y=1.2;root.add(rim);
      const hub=new T.Mesh(new T.CylinderGeometry(r*.24,r*.24,.32,20),M.gold);hub.rotation.x=Math.PI/2;hub.position.y=1.2;root.add(hub);
      for(let i=0;i<8;i++){const a=i*Math.PI/4;root.add(makeStrut(new T.Vector3(0,1.2,0),new T.Vector3(Math.cos(a)*r*.74,1.2+Math.sin(a)*r*.74,0),.03,M.ti));}
    }
  }else if(k==='sci'){
    const base=new T.Mesh(new T.CylinderGeometry(.32,.36,.52,20),M.gold);base.position.y=.8;root.add(base);
    if(p.id==='magBoom'){root.add(makeStrut(new T.Vector3(0,1.0,0),new T.Vector3(0,2.8,0),.045,M.alum));const s=new T.Mesh(new T.SphereGeometry(.18,16,12),M.copper);s.position.y=2.9;root.add(s);}
    else if(p.id==='drillArm'){root.add(makeStrut(new T.Vector3(0,1.0,0),new T.Vector3(.8,1.9,0),.055,M.alum));const bit=new T.Mesh(new T.ConeGeometry(.09,.65,12),M.chrome);bit.position.set(.8,1.4,0);bit.rotation.x=Math.PI;root.add(bit);}
    else{const camB=new T.Mesh(new T.BoxGeometry(.65,.42,.48),M.dark);camB.position.y=1.25;root.add(camB);const lens=new T.Mesh(new T.CylinderGeometry(.14,.16,.18,20),M.glass);lens.rotation.x=Math.PI/2;lens.position.set(0,1.25,.28);root.add(lens);}
  }else if(k==='pw'){
    if(p.id==='rtg'){
      const core=new T.Mesh(new T.CylinderGeometry(.32,.32,1.65,24),M.gold);core.position.y=1.25;root.add(core);
      for(let i=0;i<8;i++){const a=i*Math.PI/4,f=new T.Mesh(new T.BoxGeometry(.42,1.4,.04),M.dark);f.position.set(Math.cos(a)*.48,1.25,Math.sin(a)*.48);f.rotation.y=-a;root.add(f);}
      addBoltRing(root,.34,2.08,10,.04,M.redValve);
    }else{
      const box=new T.Mesh(new T.BoxGeometry(1.15,.95,.75),M.alum);box.position.y=1.1;root.add(box);
      const tR=new T.Mesh(new T.CylinderGeometry(.08,.08,.22,12),M.redValve);tR.position.set(-.32,1.66,0);root.add(tR);
      const tB=new T.Mesh(new T.CylinderGeometry(.08,.08,.22,12),M.black);tB.position.set(.32,1.66,0);root.add(tB);
    }
  }
  mergeV5StaticMeshes(root);normalizeV5Part(root,p);g.add(root);return g;
}


function disposeRocket(g){if(!g)return;const seen=new Set();g.traverse(o=>{if(o.geometry&&!seen.has(o.geometry)){seen.add(o.geometry);try{o.geometry.dispose()}catch(_){}}});}
const V5_IDS=new Set(["pod", "crewDrag", "probe", "roverPod", "cargoBay", "telescope", "lab", "dockNode", "habRing", "nos", "nosOrb", "nosL", "hS", "hM", "hL", "hX", "hsX2", "tT", "tS", "tM", "tM2", "tkHex", "tkXenon", "tL", "tL2", "tkCryoL", "tX", "tX2", "tkCryoXL", "tkSteel", "tkSph", "rT", "rTL", "tkDrop", "dc", "dL", "dcQuad", "dX", "dcXL2", "eT", "ePuff", "eIon", "eVasimr", "eV", "eD", "eA", "eNuc", "eNucQuad", "eAer", "eAeroL", "eM", "eL", "eRS25", "eX", "eRaptor", "rd", "rdL", "sb", "sB", "sbFive", "sXL", "srM", "srL", "srXL_c", "lg", "lgL", "lgHeavy", "rvWheel", "rvBogie", "rvWheelL", "sp", "spL", "spMega", "radPanel", "dishDeep", "rc", "gridFin", "rw", "sasBox", "rwL", "rwX", "pc", "pcD", "pcM", "pcL", "pcR", "pcQuad", "fM", "fL", "fX", "f5", "isF", "lm", "nsC", "nsT", "be3", "adS", "adM", "adL", "adXL", "espa", "truss", "dockActive", "dockPassive", "pafS", "pafM", "pafL", "rtg", "battery", "magBoom", "specCam", "drillArm", "airlock", "beamHab", "airbag", "inflatableDecel", "sepMotor", "ullageMotor", "coldGas", "star48"]);
root.RocketModelV5={buildPart:buildPartV5,hasPart:id=>V5_IDS.has(id),disposeRocket,PARTS_BY_ID:Object.fromEntries(["pod", "crewDrag", "probe", "roverPod", "cargoBay", "telescope", "lab", "dockNode", "habRing", "nos", "nosOrb", "nosL", "hS", "hM", "hL", "hX", "hsX2", "tT", "tS", "tM", "tM2", "tkHex", "tkXenon", "tL", "tL2", "tkCryoL", "tX", "tX2", "tkCryoXL", "tkSteel", "tkSph", "rT", "rTL", "tkDrop", "dc", "dL", "dcQuad", "dX", "dcXL2", "eT", "ePuff", "eIon", "eVasimr", "eV", "eD", "eA", "eNuc", "eNucQuad", "eAer", "eAeroL", "eM", "eL", "eRS25", "eX", "eRaptor", "rd", "rdL", "sb", "sB", "sbFive", "sXL", "srM", "srL", "srXL_c", "lg", "lgL", "lgHeavy", "rvWheel", "rvBogie", "rvWheelL", "sp", "spL", "spMega", "radPanel", "dishDeep", "rc", "gridFin", "rw", "sasBox", "rwL", "rwX", "pc", "pcD", "pcM", "pcL", "pcR", "pcQuad", "fM", "fL", "fX", "f5", "isF", "lm", "nsC", "nsT", "be3", "adS", "adM", "adL", "adXL", "espa", "truss", "dockActive", "dockPassive", "pafS", "pafM", "pafL", "rtg", "battery", "magBoom", "specCam", "drillArm", "airlock", "beamHab", "airbag", "inflatableDecel", "sepMotor", "ullageMotor", "coldGas", "star48"].map(id=>[id,{id}]))};
})(typeof self!=='undefined'?self:this);

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../src/rocket/RocketComponentSystem.js',import.meta.url),'utf8');
const context={};vm.runInNewContext(source,context);
const RCS=context.RocketComponentSystem;
const catalog={tank:{id:'tank',k:'tk',n:'tb',r:1,h:4,m:500},pod:{id:'pod',k:'pod',n:'tb',r:1,h:2,m:300},engine:{id:'engine',k:'en',n:'tb',r:1,h:2,m:200},booster:{id:'booster',k:'sb',n:'r',r:.5,h:5,m:400},wheel:{id:'wheel',k:'whl',n:'r',r:.3,h:.8,m:50}};
test('component connector contracts preserve supported radial and axial fits',()=>{
 assert.equal(RCS.canRadialAttach(catalog.booster,catalog.tank),true);
 assert.equal(RCS.canRadialAttach(catalog.wheel,catalog.pod),true);
 assert.equal(RCS.canRadialAttach(catalog.wheel,catalog.tank),false);
 assert.equal(RCS.canAxialAttach(catalog.pod,catalog.tank),true);
 assert.equal(RCS.canAxialAttach(catalog.engine,catalog.tank),true);
 assert.equal(RCS.canAxialAttach({k:'tk',r:2},{k:'tk',r:1}),false);
});
test('assembly validation rejects corrupt references, cycles and multiple roots',()=>{
 const good=[{id:'tank',x:0,y:2,z:0,th:0,par:-1,rel:''},{id:'pod',x:0,y:5,z:0,th:0,par:0,rel:'u'}];
 assert.equal(RCS.validateAssembly(good,catalog).ok,true);
 assert.equal(RCS.validateAssembly([{...good[0],id:'missing'}],catalog).reason,'unknown-part');
 assert.equal(RCS.validateAssembly([good[0],{...good[1],par:9}],catalog).reason,'parent');
 assert.equal(RCS.validateAssembly([good[0],{...good[1],par:1}],catalog).reason,'cycle');
 assert.equal(RCS.validateAssembly([good[0],{...good[1],par:-1,rel:''}],catalog).reason,'root-count');
 assert.equal(RCS.validateAssembly([good[0],{...good[1],x:Infinity}],catalog).reason,'transform');
 const badFit=[good[0],{...good[1],id:'booster',par:0,rel:'u'}];
 assert.equal(RCS.validateAssembly(badFit,catalog).reason,'incompatible-interface');
 const badRadial=[good[0],{...good[1],id:'wheel',par:0,rel:'r'}];
 assert.equal(RCS.validateAssembly(badRadial,catalog).reason,'incompatible-interface');
});
test('legacy tuple saves remain valid and subtree traversal/remapping are stable',()=>{
 const legacy=[['tank',0,2,0,0,-1,''],['pod',0,5,0,0,0,'u']];
 assert.equal(RCS.validateAssembly(legacy,catalog).ok,true);
 const parts=[{par:-1},{par:0},{par:1},{par:0}];
 assert.deepEqual(Array.from(RCS.collectSubtree(parts,1)),[1,2]);
 const kept=RCS.remapParents(parts,[1,2]);
 assert.equal(kept.length,2);assert.equal(kept[1].par,0);
});

test('live v3 rocket catalog contains 166 unique, dimensioned component definitions',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const start=html.indexOf('const D=['),end=html.indexOf('function brushed()',start);
 assert.ok(start>=0&&end>start,'Rocket catalog and interface map must exist');
 const catalogSource=html.slice(start,end)+'\nthis.catalog=DM;';
 const ctx={PI:Math.PI};vm.runInNewContext(catalogSource,ctx);
 const parts=Object.values(ctx.catalog);
 assert.equal(parts.length,166,'Catalog count must match the documented 166 parts');
 const ids=parts.map(p=>p.id);
 assert.equal(new Set(ids).size,ids.length,'Part IDs must be unique');
 for(const p of parts){
  assert.ok(p.id&&p.nm&&p.k&&p.n,'Every part needs identity, category and connector metadata');
  assert.ok(Number.isFinite(p.r)&&p.r>0,'Every part needs a positive radius: '+p.id);
  assert.ok(Number.isFinite(p.h)&&p.h>0,'Every part needs a positive height: '+p.id);
  assert.ok(Number.isFinite(p.m)&&p.m>=0,'Every part needs a valid dry mass: '+p.id);
 }
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 for(const k of ['tk','pod','nos','hs','dc','en','sb','st','pw','sci'])assert.ok(model.includes("d.k === '"+k+"'"),'Missing dedicated model builder for category '+k);
 assert.ok(model.includes('function makeMisc('),'Unclassified component families need a complete fallback builder');
 for(const api of ['function addP(','function load(','function stats2(','function cands(','function commit('])assert.ok(html.includes(api),'Legacy VAB API must remain: '+api);
 assert.ok(model.includes('function portRadius(d, port)'),'Model needs port-specific radius lookup');
 assert.ok(model.includes('portRadius(a, parentPort)')&&model.includes('portRadius(b, childPort)'),'Connector checks must use the selected ports');
 assert.ok(model.includes('topDiameter: topR * 2')&&model.includes('bottomDiameter: bottomR * 2'),'Built parts must expose real top/bottom interface diameters');
 assert.ok(model.includes('tank-top-interface-transition')&&model.includes('tank-bottom-interface-transition'),'Tank connector necks must blend into the barrel');
 assert.ok(html.includes('interface_transition_')&&!html.includes('addInterfaceRing='),'Fallback connector geometry must be integrated, not a floating torus');
});;

test('all shipped rocket presets use compatible modular interfaces',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const catStart=html.indexOf('const D=['),catEnd=html.indexOf('function brushed()',catStart);
 const catCtx={PI:Math.PI};vm.runInNewContext(html.slice(catStart,catEnd)+'\nthis.catalog=DM;',catCtx);
 const catalog=catCtx.catalog;
 const preStart=html.indexOf('const PRE=['),preEnd=html.indexOf('function preset(',preStart);
 assert.ok(preStart>=0&&preEnd>preStart,'Rocket presets must exist');
 const preCtx={};vm.runInNewContext(html.slice(preStart,preEnd)+'\nthis.presets=PRE;',preCtx);
 const presets=preCtx.presets;
 assert.equal(presets.length,18,'Expected all 18 documented rocket presets');
 const failures=[];
 for(const preset of presets){
  for(let i=1;i<preset.p.length;i++){
   const row=preset.p[i],id=row[0],rel=row[1],parentIndex=row[2],child=catalog[id],parentRow=preset.p[parentIndex],parent=parentRow&&catalog[parentRow[0]];
   if(!child||!parent){failures.push(preset.n+': missing part/parent '+id);continue}
   const ok=rel==='u'?RCS.canAxialAttach(child,parent):rel==='d'?RCS.canAxialAttach(parent,child):rel==='p'?RCS.canPayloadFairingAttach(child,parent):rel==='w'?RCS.canInterstageAttach(child,parent):RCS.canRadialAttach(child,parent);
   if(!ok)failures.push(preset.n+': '+id+' '+rel+' -> '+parent.id);
  }
 }
 assert.deepEqual(failures,[],'Preset connector mismatches: '+failures.join('; '));
});
test('engine cluster nozzle bells maintain geometric clearance',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf('function enginePositions('),end=model.indexOf('function makeEngine(',start);
 assert.ok(start>=0&&end>start,'Engine layout helpers must be available');
 const ctx={PI:Math.PI};
 vm.runInNewContext(model.slice(start,end)+'\nthis.enginePositions=enginePositions;this.engineNozzleRadius=engineNozzleRadius;',ctx);
 for(const [id,nb] of [['single',1],['rap33',33],['cluster2',2],['cluster4',4],['cluster5',5],['cluster9',9]]){
  const d={id,r:1,nb},positions=ctx.enginePositions(d),radius=ctx.engineNozzleRadius(d,positions);
  assert.equal(positions.length,nb,'Unexpected nozzle count for '+id);
  assert.ok(radius>0&&Number.isFinite(radius),'Invalid nozzle radius for '+id);
  for(let i=0;i<positions.length;i++)for(let j=i+1;j<positions.length;j++){
   const gap=Math.hypot(positions[i][0]-positions[j][0],positions[i][1]-positions[j][1]);
   assert.ok(radius*2<=gap*.92+1e-9,'Nozzle bells overlap in '+id+' at '+i+'/'+j);
  }
 }
});
test('decoupler uses separated collars and discrete separation fittings',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf('function makeDecoupler('),end=model.indexOf('function makeMisc(',start);
 const block=model.slice(start,end);
 assert.ok(block.includes('h * .58'),'Decoupler sleeve should remain a thin structural shell');
 assert.ok(block.includes('side * h * .34'),'Upper and lower collars must be distinct');
 assert.ok(block.includes('i < 8'),'Separation fittings should be discrete and evenly distributed');
 assert.ok(!block.includes('h * .34, 0, 0, 0'),'Legacy full-height gold sleeve must not return');
});

test('expanded nozzle bells retain clearance for every engine profile',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf('function enginePositions('),end=model.indexOf('function makeEngine(',start);
 const ctx={PI:Math.PI};
 vm.runInNewContext(model.slice(start,end)+'\nthis.enginePositions=enginePositions;this.engineNozzleRadius=engineNozzleRadius;this.engineNozzleProfile=engineNozzleProfile;',ctx);
 for(const id of ['rap33','eVac','be3','eRS25','eMerlin','eAer']){
  const d={id,r:1,nb:9},positions=ctx.enginePositions(d),radius=ctx.engineNozzleRadius(d,positions);
  const profile=ctx.engineNozzleProfile(d,radius,1),outer=Math.max(...profile.map(p=>p[0]));
  for(let i=0;i<positions.length;i++)for(let j=i+1;j<positions.length;j++){
   const gap=Math.hypot(positions[i][0]-positions[j][0],positions[i][1]-positions[j][1]);
   assert.ok(outer*2<=gap*.92+1e-9,'Expanded nozzle bells overlap for '+id);
  }
 }
 const profiles=['eVac','be3','eRS25','eMerlin','eAer'].map(id=>ctx.engineNozzleProfile({id},1,1));
 assert.ok(new Set(profiles.map(p=>Math.max(...p.map(v=>v[0]).map(v=>v.toFixed(4))))).size>=4,'Engine families should have visibly distinct expansion profiles');
});
test('spherical pressure vessels include structural top and bottom ports',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf("if (d.id === 'tkSph')"),end=model.indexOf("lathe(g, tankProfile",start);
 const sphere=model.slice(start,end);
 assert.ok(sphere.includes("portRadius(d, 'top')")&&sphere.includes("portRadius(d, 'bottom')"),'Spherical tank needs explicit top and bottom ports');
 assert.ok(sphere.includes('spherical-tank-top-port')&&sphere.includes('spherical-tank-bottom-port'),'Spherical tank ports need integrated connector necks');
 assert.ok(sphere.includes("h * .5")&&sphere.includes("-h * .5"),'Port end planes must align with declared tank height');
});

test('rocket plume updater processes every engine effect without leaking loop state',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf('function updateRocketEffects('),end=model.indexOf('function disposeRocket(',start);
 const code=model.slice(start,end);
 assert.ok(code.includes('effect = entry.effect'),'Each cached entry must use its own ground effect');
 assert.ok(!code.includes('const effect = effects && effects[index]'),'Updater must use the cached entry effect, not an out-of-scope variable');
 assert.ok(code.includes('effect.visible = false; continue;'),'Missing ground contact must not abort later engine updates');
 class Vec3 {
  constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this}
  copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this}
  clone(){return new Vec3(this.x,this.y,this.z)}
 }
 const ctx={T:{Vector3:Vec3},PI:Math.PI,cl:(v,a,b)=>Math.max(a,Math.min(b,v))};
 vm.runInNewContext(code+'\nthis.updateRocketEffects=updateRocketEffects;',ctx);
 const makeEffect=()=>({visible:false,position:new Vec3(),userData:{scale:2,ring:{scale:{setScalar(){}},material:{opacity:0}},inner:{scale:{setScalar(){}},material:{opacity:0}},dust:[]}});
 const makePlume=()=>({visible:false,userData:{L:10,u:{uTm:{value:0},uThr:{value:0},uSl:{value:0},uVac:{value:0}},glow:{material:{opacity:0}}},getWorldPosition(v){return v.set(0,.5,0)}});
 const plumes=[makePlume(),makePlume()],effects=[makeEffect(),makeEffect()];
 const engine={userData:{plumes,groundEffects:effects},worldToLocal(v){return v}};
 const root={userData:{},traverse(fn){fn(engine)},updateMatrixWorld(){},worldToLocal(v){return v},localToWorld(v){return v}};
 ctx.updateRocketEffects(root,{throttle:.8,time:2,groundY:0});
 assert.ok(plumes.every(p=>p.visible),'All engine plumes should activate');
 assert.ok(effects.every(e=>e.visible),'All corresponding ground effects should activate');
 assert.ok(plumes.every(p=>p.userData.u.uThr.value===.8),'Throttle must propagate to every plume');
 ctx.updateRocketEffects(root,{throttle:0,time:3});
 assert.ok(effects.every(e=>!e.visible),'Ground effects must hide when ground contact is not evaluated');
});

test('each physical engine nozzle owns an aligned plume while ground particles stay clustered',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf('function makeEngine('),end=model.indexOf('function makeSolidBooster',start);
 const engine=model.slice(start,end);
 assert.ok(engine.includes('const nozzles = [], gimbals = [], plumes = [];'),'Engine must collect individual nozzle plumes');
 assert.ok(engine.includes('makePlume(pivot, -len * .62, rr * 1.42, plumeProfile(d))'),'Every nozzle plume must originate at its own nozzle exit');
 assert.ok(engine.includes('g.userData.plumes = plumes'),'All nozzle plumes must be exposed to the runtime updater');
 assert.ok(engine.includes('const groundEffect = makeGroundEffect(g'),'Ground dust should use one cluster-level particle system');
 assert.ok(!engine.includes('makePlume(g, -h * .5'),'Legacy single central exhaust column must not return');
});
test('all stage couplers receive a closed aerodynamic interstage skin',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const mkStart=model.indexOf('function mk('),mkEnd=model.indexOf('function syncPartSolarPose',mkStart);
 const mk=model.slice(mkStart,mkEnd);
 assert.ok(mk.includes("else if (d.k === 'dc') makeInterstage(d, g)"),'Every decoupler size must use the interstage fairing model');
 const start=model.indexOf('function makeInterstage('),end=model.indexOf('function enginePositions',start);
 const interstage=model.slice(start,end);
 assert.ok(interstage.includes('const lowerR = r * 1.075, upperR = r * .995'),'Interstage skirt must have a visible aerodynamic taper');
 assert.ok(interstage.includes("'tapered-interstage-aeroshell'"),'Interstage needs a closed tapered aerodynamic shell');
 assert.ok(interstage.includes("'tapered-interstage-aeroshell'"),'Interstage shell needs a stable identifiable mesh');
 assert.ok(interstage.includes('Internal axial load posts'),'Structural load paths must remain represented inside the shell');
 assert.ok(interstage.includes('g.userData.interstage'),'Interstage mating geometry must expose its interface dimensions');
});
test('exhaust shader includes turbulent edges and altitude-aware intensity',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf('const PLUME_FS'),end=model.indexOf('const PLUME_GEO',start);
 const shader=model.slice(start,end);
 assert.ok(shader.includes('float wave='),'Plume edge should have non-uniform turbulent motion');
 assert.ok(shader.includes('atmosphericFade'),'Exhaust brightness should respond to atmospheric density');
 assert.ok(shader.includes('float tail=pow(1.0-y,.34)'),'Plume should taper into a soft exhaust tail');
});

test('payload fairings are built as two aerodynamic longitudinal shell halves',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf('function makeNoseOrFairing('),end=model.indexOf('function makeHeatShield',start);
 const fairing=model.slice(start,end);
 assert.ok(fairing.includes('new T.LatheGeometry(points, 96, half * PI, PI)'),'Payload fairing must have two longitudinal shell halves');
 assert.ok(fairing.includes('payload-fairing-left-shell-half')&&fairing.includes('payload-fairing-right-shell-half'),'Both shell halves need stable names');
 assert.ok(fairing.includes('separableShell = true'),'Shell halves must be independently identifiable for future jettison animation');
 for(const id of ['fM','fL','fX'])assert.ok(model.includes("id:'"+id+"'"),'Missing fairing size '+id);
});
test('fuel tank heads use compact profiles and retain flush axial mating planes',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf('function tankProfile('),end=model.indexOf('function addTankDetails',start);
 const profile=model.slice(start,end);
 assert.ok(profile.includes('domeRatio = .085'),'Default tank head must be compact rather than deeply rounded');
 assert.ok(profile.includes('radius * .62, -height / 2'),'Bottom interface land must reach the declared end plane');
 assert.ok(profile.includes('height / 2], [.006, height / 2]'),'Top interface land must reach the declared end plane');
 assert.ok(profile.includes('height / 2 - cap - land'),'Top barrel must have a short cylindrical land');
});
test('liquid engine plumes have a wider multi-layer high-energy envelope',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf('function makePlume('),end=model.indexOf('function makeGroundEffect',start);
 const plume=model.slice(start,end);
 assert.ok(plume.includes('type===3?12.5:type===4?20.0:type===1?32.0:type===2?27.0:25.0'),'Chemical/solid/vacuum exhaust lengths should be extended for a dramatic trail');
 assert.ok(plume.includes("'plume-outer',type===3?.48:1.85"),'Outer exhaust envelope must be substantially wider');
 assert.ok(plume.includes("'plume-mid',type===3?.30:1.18"),'Mid flame layer must remain visible');
 assert.ok(plume.includes('scale*4.2'),'Nozzle glow should have a wider luminous envelope');
 const engineStart=model.indexOf('function makeEngine('),engineEnd=model.indexOf('function makeSolidBooster',engineStart);
 assert.ok(model.slice(engineStart,engineEnd).includes('rr * 1.42'),'Each nozzle plume must be wider than its nozzle exit');
});
test('KSP-style payload fairings attach around payloads and separate independently',()=>{
 const fair={id:'fM',k:'nos',n:'b',r:.9,h:3.2},payload={id:'probe',k:'pod',n:'tb',r:.45,h:.55};
 assert.equal(RCS.canPayloadFairingAttach(fair,payload),true);
 const tankSmall={id:'tankSmall',k:'tk',n:'tb',r:.45,h:4,m:200};
 const nodes=[{id:'tankSmall',x:0,y:2,z:0,th:0,par:-1,rel:''},{id:'probe',x:0,y:4,z:0,th:0,par:0,rel:'u'},{id:'fM',x:0,y:5.3,z:0,th:0,par:1,rel:'p'}];
 const cat={...catalog,tankSmall,probe:payload,fM:fair};
 assert.equal(RCS.validateAssembly(nodes,cat).ok,true);
 assert.deepEqual(Array.from(RCS.collectSubtree(nodes,2)),[2],'Jettisoning the fairing must not remove its payload parent');
 assert.equal(RCS.validateAssembly([{...nodes[0]},{...nodes[1]},{...nodes[2],id:'fL'}],cat).reason,'unknown-part');
 assert.equal(RCS.canPayloadFairingAttach({id:'fM',k:'nos',r:.9,h:3.2},{id:'wide',k:'pod',r:1.0,h:1.2}),false);
});
test('VAB auto-attach places fairing around a payload pod instead of stacking it above',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.ok(html.includes("RCS.canPayloadFairingAttach(d,a.d)"),'Fairing snap candidate must validate a payload enclosure');
 assert.ok(html.includes("rel:'p'"),'Fairing must use the dedicated payload-enclosure relation');
 assert.ok(html.includes("if(isFairingId(d.id)){const roots=fairingRoots(d)"),'Tap-to-add must prefer wrapping the upper payload');
});
test('fairing jettison separates both longitudinal shell halves from the payload',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.ok(html.includes("if(Xfair(p)){const halves=[];p.g.traverse(o=>{if(o.userData&&o.userData.separableShell)halves.push(o)});"),'Fairing ejection must locate the two separable shell panels');
 assert.ok(html.includes("mesh.position.x+=side*p.d.r*.14;mesh.rotation.z+=side*.10;"),'The two fairing halves must visibly move apart on jettison');
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 assert.ok(model.includes("panel.userData.separableShell = true"),'Fairing geometry must expose its two shell panels');
});
test('diameter adapters, PAF payload rings and new KSP-style modules fit through proper stack and radial nodes',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const start=html.indexOf('const D=['),end=html.indexOf('function brushed()',start);
 const ctx={PI:Math.PI};vm.runInNewContext(html.slice(start,end)+'\nthis.catalog=DM;',ctx);
 const c=ctx.catalog;
 assert.equal(c.adS.topR,.7);assert.equal(c.adS.bottomR,.9);
 assert.equal(RCS.canAxialAttach(c.tS,c.adS),true,'0.7 m tank must mate above the S adapter');
 assert.equal(RCS.canAxialAttach(c.adS,c.eM),true,'S adapter must mate to a 0.9 m engine mount below');
 assert.equal(RCS.canAxialAttach(c.tM,c.adM),true,'M tank bottom 0.9 must mate above the M adapter');
 assert.equal(RCS.canAxialAttach(c.adM,c.tL),true,'M adapter must mate to a 1.25 m tank top below');
 assert.equal(RCS.canAxialAttach(c.tS,c.tM),false,'Direct 0.7 to 1.2 axial mating must stay rejected without an adapter');
 assert.equal(RCS.canAxialAttach(c.pafS,c.tS),true,'PAF S must mate to a 0.7 m tank top');
 assert.equal(RCS.canAxialAttach(c.probe,c.pafS),true,'PAF S must accept a probe-class payload above');
 assert.equal(RCS.canAxialAttach(c.pafL,c.tX),true,'PAF L must mate to a 1.9 m tank top');
 assert.equal(RCS.canPayloadFairingAttach(c.fL,c.specCam),true,'A science payload must be enclosable by a fairing');
 assert.equal(RCS.canRadialAttach(c.magBoom,c.truss),true);
 assert.equal(RCS.canRadialAttach(c.rtg,c.truss),true);
 assert.equal(RCS.canRadialAttach(c.magBoom,c.espa),true);
 assert.equal(c.f5.r,2.6);assert.equal(c.f5.h,13.1);assert.equal(c.f5.m,1900);
 assert.equal(c.isF.r,1.86);assert.equal(c.isF.h,4.7);
 assert.equal(RCS.canPayloadFairingAttach(c.f5,c.dcXL2),true,'F9 5.2 m fairing must wrap a multi-part lander root');
 assert.equal(RCS.canPayloadFairingAttach(c.fM,c.dcXL2),false,'Small fairing must not wrap a 1.9 m lander root');
});
test('all 24 new parts plus the two SFS fairings are wired through catalog metadata, VAB tabs, descriptions and the preview gallery',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const gallery=fs.readFileSync(new URL('../preview/parts.html',import.meta.url),'utf8');
 const start=html.indexOf('const D=['),end=html.indexOf('function brushed()',start);
 const ctx={PI:Math.PI};vm.runInNewContext(html.slice(start,end)+'\nthis.catalog=DM;',ctx);
 const c=ctx.catalog;
 const catsM=html.match(/const CATS=(\[[\s\S]*?\]),catOf=(.*?);/);
 assert.ok(catsM,'CATS and catOf must exist');
 const uiCtx={exports:null};vm.runInNewContext(`const CATS=${catsM[1]};const catOf=${catsM[2]};this.out={CATS,catOf};`,uiCtx);
 const {CATS,catOf}=uiCtx.out;
 const visible=new Set(CATS.map(x=>x[1]));
 const di=html.indexOf('const DESC={');let dd=0,de=-1,instr=null,esc=false;
 for(let i=di;i<html.length;i++){const ch=html[i];if(instr){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch===instr)instr=null;continue}if(ch==="'"||ch==='"'||ch==='`'){instr=ch;continue}if(ch==='{')dd++;else if(ch==='}'){dd--;if(dd===0){de=i+1;break}}}
 assert.ok(de>di,'DESC object must exist');
 const descCtx={exports:null};vm.runInNewContext(html.slice(di,de)+';this.out=DESC;',descCtx);
 const DESC=descCtx.out;
 const newIds=['adS','adM','adL','adXL','espa','truss','dockActive','dockPassive','pafS','pafM','pafL','rtg','battery','magBoom','specCam','drillArm','airlock','beamHab','airbag','inflatableDecel','sepMotor','ullageMotor','coldGas','star48','f5','isF'];
 assert.equal(newIds.length,26);
 for(const id of newIds){
  const d=c[id];
  assert.ok(d,'Missing catalog entry for '+id);
  assert.equal(d.hid,undefined,'New part must be visible in VAB: '+id);
  assert.ok(visible.has(catOf(d)),'No visible VAB tab for '+id+' ('+catOf(d)+')');
  assert.ok(DESC[d.k],'Missing DESC for '+id+' kind '+d.k);
  assert.ok(model.includes("id:'"+id+"'"),'Missing vendor model catalog entry for '+id);
  assert.ok(gallery.includes("'"+id+"'"),'Missing preview gallery entry for '+id);
 }
 for(const side of ['sepMotor','ullageMotor','coldGas','star48']){
  assert.ok(html.includes(side),'Flight logic must reference '+side);
 }
 for(const id of ['rtg','battery','magBoom','drillArm','airbag','sepMotor','ullageMotor','coldGas']){
  const d=c[id];
  assert.ok(d.mountR>0&&d.mountR<=.05,'New radial part must sit flush on its host (small mountR): '+id+' mountR='+d.mountR);
  assert.ok(d.r>d.mountR,'Radial part physical radius must exceed its mount offset: '+id);
 }
});

test('F9 5.2 m fairing and 3.7 m interstage wrap the stock rover payload and engine bay',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const start=html.indexOf('function isFairingId('),end=html.indexOf('function fairingRoots(',start);
 assert.ok(start>=0&&end>start,'fairingStackFit must exist');
 const ctx={Math,exports:null};vm.runInNewContext(html.slice(start,end)+';this.fit=fairingStackFit;',ctx);
 const fit=ctx.fit;
 const parts=[];
 const push=(id,r,h,y,par,rel)=>{parts.push({d:{id,r,h,k:'x'},x:0,z:0,y,par,rel})};
 push('roverPod',.85,1.3,0.7,-1,'');            // 0 root
 push('dc',.9,.25,-.1,0,'d');                  // 1
 push('tM',.9,2.5,-1.7,1,'d');                 // 2
 push('eD',.55,1.2,-3.6,2,'d');                // 3
 push('dcXL2',1.9,1.05,-4.7,3,'d');            // 4 payload root (bottom of lander)
 push('f9T2',1.83,12.4,-11.4,4,'d');           // 5 lower stage (not enclosed)
 parts.push({d:{id:'lgL',r:.2,h:2.2,k:'lg'},x:1.5,y:-3.0,z:0,par:2,rel:'r'}); // radial leg outside root
 const f5={id:'f5',k:'nos',r:2.6,h:13.1};
 const okFit=fit(f5,parts,4);
 assert.equal(okFit.ok,true,'5 m fairing must enclose the 6.6 m lander stack');
 assert.ok(okFit.height>6&&okFit.radial>=1.7,'Envelope must include radial legs');
 const small={id:'fM',k:'nos',r:.9,h:3.2};
 assert.equal(fit(small,parts,4).ok,false,'Small fairing must not enclose the whole lander stack');
 assert.ok(html.includes("['f5','p',5]"),'Stock rover preset must mount the F9 fairing on the lander stack');
 assert.ok(html.includes("['isF','w',9]"),'Stock rover preset must mount the interstage on the booster top node (f9T1)');
 assert.ok(html.includes("const _fAlt=bd.atm?Math.min(70000,bd.atm[2]*.7):2500".replace('bd','_sbd')) || html.includes('_fAlt=_sbd&&_sbd.atm?Math.min(70000,_sbd.atm[2]*.7):2500'),'Fairing jettison must wait until high altitude, not 3 km');
 assert.ok(!html.includes("p.d.id==='f5'||p.d.id==='isF'"),'Interstage must stay with the booster, not be jettisoned with the payload fairing');
 assert.ok(html.includes("function fairingRoots(")&&html.includes("isFairingId(d.id)"),'VAB fairing candidates must use the multi-part envelope');
});


test('free placement and interstage shroud relations validate in the component contract',()=>{
 const isF={id:'isF',k:'nos',n:'b',r:1.86,h:4.7};
 const f9T2={id:'f9T2',k:'tk',n:'tb',r:1.83,h:12.4},f9T1={id:'f9T1',k:'tk',n:'tb',r:1.83,h:38};
 assert.equal(RCS.canInterstageAttach(isF,f9T1),true,'Interstage mounts on the booster top node');
 assert.equal(RCS.canInterstageAttach(isF,{id:'low',k:'tk',n:'b',r:1.83,h:10}),false,'Interstage needs a top node on the lower stage');
 assert.equal(RCS.canInterstageAttach({...isF,id:'f5'},f9T1),false);
 const cat={...catalog,f9T2,f9T1,isF,f5:{id:'f5',k:'nos',n:'b',r:2.6,h:13.1},mvac:{id:'mvac',k:'en',n:'tb',r:1.1,h:2.8,topR:1.83,bottomR:1.83},dcF:{id:'dcF',k:'dc',n:'tb',r:1.83,h:1.2,topR:1.83,bottomR:1.83}};
 const nodes=[{id:'f9T2',x:0,y:10,z:0,th:0,par:-1,rel:''},{id:'mvac',x:0,y:0,z:0,th:0,par:0,rel:'d'},{id:'dcF',x:0,y:-3,z:0,th:0,par:1,rel:'d'},{id:'f9T1',x:0,y:-8,z:0,th:0,par:2,rel:'d'},{id:'isF',x:0,y:-4.5,z:0,th:0,par:3,rel:'w'}];
 assert.equal(RCS.validateAssembly(nodes,cat).ok,true,'Interstage shroud relation must validate on the booster');
 const freeNodes=[{id:'tank',x:0,y:2,z:0,th:0,par:-1,rel:''},{id:'pod',x:2,y:4,z:1,th:0,par:0,rel:'f'}];
 assert.equal(RCS.validateAssembly(freeNodes,catalog).ok,true,'Free placement relation must validate');
 const freeFair=[{id:'tank',x:0,y:2,z:0,th:0,par:-1,rel:''},{id:'f5',x:2,y:4,z:1,th:0,par:0,rel:'f'}];
 assert.equal(RCS.validateAssembly(freeFair,cat).reason,'incompatible-interface','Fairings must not be free-placed without an enclosure');
 assert.equal(RCS.validateAssembly([{...freeNodes[0]},{...freeNodes[1],rel:'x'}],catalog).reason,'relation');
});

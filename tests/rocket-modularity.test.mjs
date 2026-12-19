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
 assert.ok(interstage.includes('Number.isFinite(d.lowerR) && d.lowerR > 0 ? d.lowerR : r * 1.075'),'Interstage lower radius must use the measured interface or tapered fallback');
 assert.ok(interstage.includes('Number.isFinite(d.upperR) && d.upperR > 0 ? d.upperR : r * .995'),'Interstage upper radius must use the measured interface or tapered fallback');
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
 assert.ok(html.includes('if(Xfair(p)){\n   const halves=[];p.g.traverse(o=>{if(o.userData&&o.userData.separableShell)halves.push(o)});'),'Fairing ejection must locate the two separable shell panels');
 assert.ok(html.includes('hg.position.set(-side*r*.50,0,0);'),'The two fairing halves must be offset apart on jettison');
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 assert.ok(model.includes('hg.userData.fairingHalf = half; hg.userData.separableShell = true;'),'Fairing geometry must expose both shell halves with stable identities');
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

test('separation mass properties use fuel-loaded mass-weighted center of mass',()=>{
 const props=RCS.massProperties([
  {x:0,y:0,z:0,d:{m:100},f:100},
  {x:10,y:0,z:0,d:{m:100},f:0},
  {x:999,y:0,z:0,d:{m:0},f:0}
 ]);
 assert.equal(props.mass,300);
 assert.ok(Math.abs(props.center[0]-(10/3))<1e-12);
 assert.deepEqual(Array.from(props.center.slice(1)),[0,0]);
});
test('separation impulse conserves linear momentum for unequal stages',()=>{
 const result=RCS.balanceSeparationImpulse(1200,8800,[2.5,-1.2,.4]);
 assert.equal(result.ok,true);
 for(let axis=0;axis<3;axis++){
  const momentum=1200*result.separatedDeltaV[axis]+8800*result.remainingDeltaV[axis];
  assert.ok(Math.abs(momentum)<1e-9,'Momentum drift on axis '+axis);
 }
});
test('separation impulse rejects invalid masses and non-finite vectors',()=>{
 assert.equal(RCS.balanceSeparationImpulse(0,100,[1,0,0]).ok,false);
 assert.equal(RCS.balanceSeparationImpulse(10,-1,[1,0,0]).ok,false);
 assert.equal(RCS.balanceSeparationImpulse(10,100,[1,NaN,0]).ok,false);
 assert.deepEqual(Array.from(RCS.balanceSeparationImpulse(10,0,[1,2,3]).remainingDeltaV),[0,0,0]);
});

test('off-axis separation produces finite angular response on both bodies',()=>{
 const response=RCS.separationAngularResponse(1000,9000,[0,2,0],[0,-.222222,0],[0,0,1],2,4);
 assert.equal(response.ok,true);
 assert.ok(response.separatedDeltaW.every(Number.isFinite));
 assert.ok(response.remainingDeltaW.every(Number.isFinite));
 assert.ok(Math.abs(response.separatedDeltaW[0])>0);
 assert.ok(Math.abs(response.remainingDeltaW[0])>0);
});
test('angular separation response rejects malformed lever arms',()=>{
 const response=RCS.separationAngularResponse(100,900,[0,NaN,0],[0,0,0],[1,0,0],1,2);
 assert.equal(response.ok,false);
});

test('adaptive fairings and interstages expose parameter-driven geometry contracts',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 assert.ok(model.includes('function resolveAdaptivePartSpec(id, options)'),'Adaptive resolver must exist');
 assert.ok(model.includes('function buildAdaptivePart(id, options)'),'Adaptive builder must exist');
 assert.ok(model.includes('payloadDiameter * 0.5 * clearance'),'Fairing radius must derive from payload diameter');
 assert.ok(model.includes('payloadHeight + endClearance * 2'),'Fairing height must enclose payload plus axial clearance');
 assert.ok(model.includes('d.lowerR = lowerDiameter * 0.5'),'Interstage lower interface must use the lower-stage diameter');
 assert.ok(model.includes('d.upperR = upperDiameter * 0.5'),'Interstage upper interface must use the upper-stage diameter');
 assert.ok(model.includes('Number.isFinite(d.lowerR) && d.lowerR > 0 ? d.lowerR : r * 1.075'),'Interstage mesh must consume resolved lower radius');
 assert.ok(model.includes('Number.isFinite(d.upperR) && d.upperR > 0 ? d.upperR : r * .995'),'Interstage mesh must consume resolved upper radius');
 assert.ok(model.includes('buildAdaptivePart, resolveAdaptivePartSpec'),'Adaptive API must be exported');
});
test('adaptive geometry rejects missing or unsupported interface dimensions',()=>{
 const model=fs.readFileSync(new URL('../assets/vendor/rocket-model-v3.js',import.meta.url),'utf8');
 const start=model.indexOf('function resolveAdaptivePartSpec('),end=model.indexOf('function buildAdaptivePart(',start);
 const resolver=model.slice(start,end);
 assert.ok(resolver.includes("reason: 'payload-dimensions-required'"),'Fairing needs measured payload dimensions');
 assert.ok(resolver.includes("reason: 'stage-interface-diameters-required'"),'Interstage needs both mating diameters');
 assert.ok(resolver.includes("reason: 'unsupported-adaptive-part'"),'Unrelated parts must not enter adaptive builder');
});

test('vessel system preserves independent craft states and active selection',()=>{
 const source=fs.readFileSync(new URL('../src/flight/VesselSystem.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const VS=ctx.VesselSystem;
 const a=VS.createVessel({id:'booster',state:{position:[1,2,3],velocity:[4,5,6],fuel:20}});
 const b=VS.createVessel({id:'orbiter',state:{position:[10,20,30],velocity:[1,2,3],fuel:8}});
 assert.equal(a.ok,true);assert.equal(b.ok,true);
 const world=VS.createWorld([a.vessel,b.vessel],'booster');assert.equal(world.ok,true);
 assert.equal(VS.setActiveVessel(world.world,'orbiter').ok,true);
 assert.deepEqual(Array.from(world.world.vessels[0].position),[1,2,3]);
 assert.deepEqual(Array.from(world.world.vessels[1].position),[10,20,30]);
 assert.equal(world.world.activeVesselId,'orbiter');
});
test('vessel world serialization validates identity and retains all vessel state',()=>{
 const source=fs.readFileSync(new URL('../src/flight/VesselSystem.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const VS=ctx.VesselSystem;
 const v=VS.createVessel({id:'sat-1',state:{position:[7000,0,0],velocity:[0,7.5,0],attitude:[0,0,0,1],angularVelocity:[0,.01,0],fuel:120,parts:[{id:'bus'}]}});
 const w=VS.createWorld([v.vessel],'sat-1');const saved=VS.serializeWorld(w.world);
 assert.equal(saved.ok,true);const loaded=VS.restoreWorld(saved.data);
 assert.equal(loaded.ok,true);assert.equal(loaded.world.vessels.length,1);
 assert.equal(loaded.world.vessels[0].fuel,120);assert.deepEqual(Array.from(loaded.world.vessels[0].position),[7000,0,0]);
 assert.equal(VS.restoreWorld('{bad').reason,'json');
 assert.equal(VS.createWorld([v.vessel,v.vessel]).reason,'duplicate-id');
});
test('vessel simulation mode changes do not mutate vessel kinematic state',()=>{
 const source=fs.readFileSync(new URL('../src/flight/VesselSystem.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const VS=ctx.VesselSystem;
 const v=VS.createVessel({id:'probe',state:{position:[2,3,4],velocity:[5,6,7]}});
 const before=JSON.stringify(v.vessel);
 assert.equal(VS.classifySimulationMode(1000),'near');
 assert.equal(VS.classifySimulationMode(80000),'regional');
 assert.equal(VS.classifySimulationMode(2000000),'orbital');
 assert.equal(JSON.stringify(v.vessel),before);
});

test('detached vessel system gives every separated body a durable independent identity',()=>{
 const source=fs.readFileSync(new URL('../src/flight/DetachedVesselSystem.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const DS=ctx.DetachedVesselSystem;
 const a=DS.create({id:'stage-1',type:'spent-stage',state:{bodyId:1,position:[700000,0,0],velocity:[0,7500,0],mass:1200,radius:2,parts:[{id:'tank'}]}});
 const b=DS.create({id:'fairing-left',type:'fairing-half',state:{bodyId:1,position:[700002,0,0],velocity:[1,7500,0],mass:90,radius:1,parts:[{id:'f5'}]}});
 assert.equal(a.ok,true);assert.equal(b.ok,true);
 const w=DS.createWorld([a.vessel,b.vessel],'stage-1');assert.equal(w.ok,true);
 assert.equal(DS.setActive(w.world,'fairing-left').ok,true);
 assert.equal(w.world.vessels.length,2);assert.equal(w.world.vessels[0].id,'stage-1');
 assert.equal(DS.remove(w.world,'stage-1').ok,true);
 assert.equal(w.world.activeVesselId,'fairing-left');
});
test('detached vessel propagation preserves finite orbital state and serializes the full world',()=>{
 const source=fs.readFileSync(new URL('../src/flight/DetachedVesselSystem.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const DS=ctx.DetachedVesselSystem;
 const v=DS.create({id:'probe',state:{bodyId:0,position:[7000000,0,0],velocity:[0,7546,0],attitude:[0,0,0,1],angularVelocity:[0,0,.01],mass:500,radius:1,parts:[{id:'bus'}]}});
 const moved=DS.propagate(v.vessel,60,3.986004418e14);assert.equal(moved.ok,true);
 assert.ok(moved.vessel.position.every(Number.isFinite));assert.ok(moved.vessel.velocity.every(Number.isFinite));
 assert.notDeepEqual(Array.from(moved.vessel.position),[7000000,0,0]);
 const w=DS.createWorld([moved.vessel],'probe'),saved=DS.serialize(w.world),loaded=DS.restore(saved.data);
 assert.equal(saved.ok,true);assert.equal(loaded.ok,true);assert.equal(loaded.world.vessels[0].id,'probe');
 assert.equal(loaded.world.vessels[0].parts[0].id,'bus');
});
test('detached vessel validation rejects malformed state and duplicate identities',()=>{
 const source=fs.readFileSync(new URL('../src/flight/DetachedVesselSystem.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const DS=ctx.DetachedVesselSystem;
 assert.equal(DS.create({id:'bad',state:{position:[NaN,0,0]}}).ok,false);
 const v=DS.create({id:'one',state:{mass:1}}).vessel;
 assert.equal(DS.createWorld([v,v]).reason,'duplicate-id');
 assert.equal(DS.propagate(v,-1,10).reason,'time-or-mu');
});


test('detached world clock advances monotonically and never double-propagates a timestamp',()=>{
 const source=fs.readFileSync(new URL('../src/flight/DetachedVesselSystem.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const DS=ctx.DetachedVesselSystem;
 const v=DS.create({id:'clock-probe',state:{bodyId:0,position:[7000000,0,0],velocity:[0,7546,0],mass:100,radius:1,updatedAt:0}}).vessel;
 const w=DS.createWorld([v],'clock-probe',1000).world;
 const a=DS.advanceTo(w,1060,{0:3.986004418e14});assert.equal(a.ok,true);assert.equal(a.dt,60);
 const p=a.world.vessels[0].position.slice();
 const same=DS.advanceTo(a.world,1060,{0:3.986004418e14});assert.equal(same.ok,true);assert.equal(same.dt,0);
 assert.deepEqual(Array.from(same.world.vessels[0].position),Array.from(p));
 assert.equal(DS.advanceTo(a.world,1059,{0:3.986004418e14}).reason,'time-reversal');
 assert.equal(DS.advanceTo(a.world,206001,{0:3.986004418e14}).reason,'catch-up-limit');
 const restored=DS.restore(DS.serialize(a.world).data);assert.equal(restored.world.simulationTime,1060);
});

test('detached world propagation skips landed entities but advances the shared clock',()=>{
 const source=fs.readFileSync(new URL('../src/flight/DetachedVesselSystem.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const DS=ctx.DetachedVesselSystem;
 const landed=DS.create({id:'landed',state:{bodyId:0,position:[7000000,0,0],velocity:[0,0,0],mass:10,radius:1}}).vessel;
 landed.simulationMode='landed';
 const w=DS.createWorld([landed],'landed',20).world;
 const next=DS.advanceTo(w,80,{0:3.986004418e14});
 assert.equal(next.ok,true);assert.equal(next.world.simulationTime,80);
 assert.deepEqual(Array.from(next.world.vessels[0].position),[7000000,0,0]);
});


test('detached vessel persistence validates and clones complete kinematic state',()=>{
 const source=fs.readFileSync(new URL('../src/flight/DetachedVesselPersistence.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const P=ctx.DetachedVesselPersistence;
 const base={id:'sep-1',b:0,r:[1,2,3],v:[4,5,6],q:[0,0,0,1],w:[0,0,0],m:120,t:4,rad:2,fair:false,gnd:false,parts:[{id:'tank',x:0,y:1,z:0,rx:0,ry:0,rz:0}]};
 const r=P.validate([base],{tank:{}});assert.equal(r.ok,true);r.records[0].r[0]=99;assert.equal(base.r[0],1);
});

test('detached vessel persistence rejects duplicate identities and malformed transforms',()=>{
 const source=fs.readFileSync(new URL('../src/flight/DetachedVesselPersistence.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const P=ctx.DetachedVesselPersistence;
 const base={id:'sep-1',b:0,r:[1,2,3],v:[4,5,6],q:[0,0,0,1],w:[0,0,0],m:120,t:4,rad:2,parts:[{id:'tank',x:0,y:1,z:0,rx:0,ry:0,rz:0}]};
 assert.equal(P.validate([base,base],{tank:{}}).reason,'detached-id');
 assert.equal(P.validate([{...base,parts:[{...base.parts[0],x:NaN}]}],{tank:{}}).reason,'detached-part-transform');
});

test('detached vessel persistence preserves fairing half identity and capture filters transient debris',()=>{
 const source=fs.readFileSync(new URL('../src/flight/DetachedVesselPersistence.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const P=ctx.DetachedVesselPersistence;
 const base={id:'sep-1',b:0,r:[1,2,3],v:[4,5,6],q:[0,0,0,1],w:[0,0,0],m:120,t:4,rad:2,parts:[{id:'fairing',x:0,y:0,z:0,rx:0,ry:0,rz:0,fairingHalf:-1}]};
 const valid=P.validate([base],{fairing:{}});assert.equal(valid.ok,true);assert.equal(valid.records[0].parts[0].fairingHalf,-1);
 const q={x:0,y:0,z:0,w:1},w={x:0,y:0,z:0};
 assert.equal(P.capture([{...base,persistent:true,q,w},{...base,id:'temp',persistent:false,q,w}]).length,1);
});

test('flight snapshot integrates detached part serialization, fairing reconstruction, and preserves detached vessels on relaunch',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/detached:DetachedVesselPersistence\.capture\(DB\)/);
 assert.match(html,/restoreDetachedVessels\(snap\.detached\)/);
 assert.match(html,/fairingHalf:side/);
 const launch=html.slice(html.indexOf('function launch(){'),html.indexOf('function launch(){')+1800);
 assert.doesNotMatch(launch,/DB=\[\]/);
 assert.match(html,/if\(d\.q&&d\.q\.copy\)d\.q\.copy\(d\.g\.quaternion\)/);
});


test('detached vessel loop advances inactive-body entities instead of freezing them',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/if\(d\.b!==S\.b\)\{d\._rc=Math\.max\(0,\(d\._rc\|\|0\)-dbDt\);const ob=BD\[d\.b\];if\(ob\)\{stepDetachedEntity\(d,ob,dbDt,S\)/);
 assert.match(html,/if\(d\.q&&d\.q\.copy\)d\.q\.copy\(d\.g\.quaternion\)/);
});


test('detached stage persistence retains fuel, staging, parent links and engine state',()=>{
 const source=fs.readFileSync(new URL('../src/flight/DetachedVesselPersistence.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(source,ctx);const P=ctx.DetachedVesselPersistence;
 const record={id:'stage-1',b:0,r:[1,2,3],v:[4,5,6],q:[0,0,0,1],w:[0,0,0],m:120,t:4,rad:2,parts:[{id:'tank',x:0,y:1,z:0,rx:0,ry:0,rz:0,par:-1,stg:2,f:450,ab:1,enOn:2,lit:1,spOpen:0}]};
 const out=P.validate([record],{tank:{}});assert.equal(out.ok,true);
 assert.equal(out.records[0].parts[0].f,450);assert.equal(out.records[0].parts[0].stg,2);
 assert.equal(out.records[0].parts[0].enOn,2);assert.equal(out.records[0].parts[0].par,-1);
});

test('active spacecraft are preserved on relaunch and can be handed back control', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /if\(rkg&&FP\.some\(p=>p&&p\.alive\)&&!persistActiveVesselForSwitch\(\)\)return/);
  assert.match(html, /function persistActiveVesselForSwitch\(\)/);
  assert.match(html, /function switchDetachedVessel\(id\)/);
  assert.match(html, /id="vesselRows"/);
  assert.match(html, /function renderFsvPanel\(\)[\s\S]*?vesselRows/);
  assert.match(html, /S\.q\.set\(selected\.q\.x,selected\.q\.y,selected\.q\.z,selected\.q\.w\)/);
});

test('detached vessels use near-field integration, analytic far-field propagation and spatial collision broadphase', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /function stepDetachedEntity\(d,b,dt,active\)/);
  assert.match(html, /OrbitalPropagator\.propagate\(d\.r,d\.v,b\.mu,dt\)/);
  assert.match(html, /OrbitalPropagator\.periapsis\(d\.r,d\.v,b\.mu\)/);
  assert.match(html, /function updateDebrisPairCollisions\(\)/);
  assert.match(html, /updateDebrisPairCollisions\(\);/);
  assert.ok(html.includes("const prefix=String(a.b)+'|'"));
  assert.match(html, /if\(d\.b!==S\.b\)\{d\._rc=Math\.max\(0,\(d\._rc\|\|0\)-dbDt\)/);
  assert.match(html, /if\(!ph\|\|a\.b!==S\.b\)continue/);
  assert.match(html, /soi\(d,S\.t\)/);
});

test('persistent vessels share the active world clock and constrain warp near sensitive trajectories', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /const worldTimeStart=S\.t/);
  assert.match(html, /dbDt=Math\.max\(0,S\.t-worldTimeStart\)/);
  assert.match(html, /function hasPersistentNearFieldEntity\(\)/);
  assert.match(html, /peri-body\.R<20000/);
  assert.match(html, /typeof hasPersistentNearFieldEntity==='function'&&hasPersistentNearFieldEntity\(\)/);
  assert.match(html, /T0=\(DB\.some\(d=>d&&d\.persistent\)\|\|CRAFTS\.length\)\?S\.t:lt0\(\)/);
});

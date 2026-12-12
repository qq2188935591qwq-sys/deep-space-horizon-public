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
});
test('legacy tuple saves remain valid and subtree traversal/remapping are stable',()=>{
 const legacy=[['tank',0,2,0,0,-1,''],['pod',0,5,0,0,0,'u']];
 assert.equal(RCS.validateAssembly(legacy,catalog).ok,true);
 const parts=[{par:-1},{par:0},{par:1},{par:0}];
 assert.deepEqual(Array.from(RCS.collectSubtree(parts,1)),[1,2]);
 const kept=RCS.remapParents(parts,[1,2]);
 assert.equal(kept.length,2);assert.equal(kept[1].par,0);
});

test('live v3 rocket catalog contains 140 unique, dimensioned component definitions',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const start=html.indexOf('const D=['),end=html.indexOf('const IFACE=',start);
 assert.ok(start>=0&&end>start,'Rocket catalog and interface map must exist');
 const catalogSource=html.slice(start,end)+'\nthis.catalog=D;';
 const ctx={};vm.runInNewContext(catalogSource,ctx);
 const parts=ctx.catalog;
 for(const p of parts)if(p.k==='tk'&&!p.fx){const v=Math.PI*p.r*p.r*p.h;p.f=v*1350;p.m=v*65;}
 assert.equal(parts.length,140,'Catalog count must match the documented 140 parts');
 const ids=parts.map(p=>p.id);
 assert.equal(new Set(ids).size,ids.length,'Part IDs must be unique');
 for(const p of parts){
  assert.ok(p.id&&p.nm&&p.k&&p.n,'Every part needs identity, category and connector metadata');
  assert.ok(Number.isFinite(p.r)&&p.r>0,'Every part needs a positive radius: '+p.id);
  assert.ok(Number.isFinite(p.h)&&p.h>0,'Every part needs a positive height: '+p.id);
  assert.ok(Number.isFinite(p.m)&&p.m>=0,'Every part needs a valid dry mass: '+p.id);
 }
 const kinds=new Set(parts.map(p=>p.k));
 for(const k of kinds)assert.ok(html.includes("if(d.k==='"+k+"')"),'Missing component geometry branch: '+k);
 for(const api of ['function addP(','function load(','function stats2(','function cands(','function commit('])assert.ok(html.includes(api),'Legacy VAB API must remain: '+api);
 assert.ok(html.includes('interface_'),'Axial interface rings must remain in the component builder');
});

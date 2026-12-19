/* Deep Space: Horizon v3 — persistent multi-vessel state contracts. */
(function(root){
 'use strict';
 const finite=n=>typeof n==='number'&&Number.isFinite(n);
 let nextId=1;
 const clone=v=>JSON.parse(JSON.stringify(v));
 function createVessel(input){
  const o=input||{},id=typeof o.id==='string'&&o.id?o.id:'vessel-'+(nextId++);
  const state=o.state||{};
  const v={id,name:typeof o.name==='string'&&o.name?o.name:'未命名航天器',
   type:typeof o.type==='string'?o.type:'spacecraft',bodyId:Number.isInteger(state.bodyId)?state.bodyId:0,
   position:Array.isArray(state.position)?state.position.slice():[0,0,0],
   velocity:Array.isArray(state.velocity)?state.velocity.slice():[0,0,0],
   attitude:Array.isArray(state.attitude)?state.attitude.slice():[0,0,0,1],
   angularVelocity:Array.isArray(state.angularVelocity)?state.angularVelocity.slice():[0,0,0],
   fuel:finite(state.fuel)?state.fuel:0,engineState:state.engineState||{},
   orbit:state.orbit||null,parts:Array.isArray(state.parts)?clone(state.parts):[],
   status:state.status||'active',simulationMode:'near',lastUpdated:finite(state.lastUpdated)?state.lastUpdated:0};
  const check=validateVessel(v);return check.ok?{ok:true,vessel:v}:{ok:false,reason:check.reason};
 }
 function validateVessel(v){
  if(!v||typeof v!=='object'||typeof v.id!=='string'||!v.id)return{ok:false,reason:'id'};
  for(const key of ['position','velocity','angularVelocity'])if(!Array.isArray(v[key])||v[key].length!==3||!v[key].every(finite))return{ok:false,reason:key};
  if(!Array.isArray(v.attitude)||v.attitude.length!==4||!v.attitude.every(finite))return{ok:false,reason:'attitude'};
  if(!finite(v.fuel)||v.fuel<0)return{ok:false,reason:'fuel'};
  if(!Array.isArray(v.parts))return{ok:false,reason:'parts'};
  return{ok:true};
 }
 function createWorld(vessels,activeId){
  const list=Array.isArray(vessels)?vessels.map(clone):[],ids=new Set();
  for(const v of list){const c=validateVessel(v);if(!c.ok)return{ok:false,reason:c.reason};if(ids.has(v.id))return{ok:false,reason:'duplicate-id'};ids.add(v.id)}
  const active=list.some(v=>v.id===activeId)?activeId:(list[0]?list[0].id:null);
  return{ok:true,world:{schemaVersion:1,activeVesselId:active,vessels:list}};
 }
 function setActiveVessel(world,id){
  if(!world||!Array.isArray(world.vessels))return{ok:false,reason:'world'};
  if(!world.vessels.some(v=>v.id===id))return{ok:false,reason:'unknown-vessel'};
  world.activeVesselId=id;return{ok:true,activeVesselId:id};
 }
 function upsertVessel(world,vessel){
  if(!world||!Array.isArray(world.vessels))return{ok:false,reason:'world'};
  const check=validateVessel(vessel);if(!check.ok)return check;
  const i=world.vessels.findIndex(v=>v.id===vessel.id);
  if(i<0)world.vessels.push(clone(vessel));else world.vessels[i]=clone(vessel);
  if(!world.activeVesselId)world.activeVesselId=vessel.id;
  return{ok:true,index:i<0?world.vessels.length-1:i};
 }
 function classifySimulationMode(distance,nearRadius,farRadius){
  if(!finite(distance)||distance<0)return'near';
  const near=finite(nearRadius)&&nearRadius>0?nearRadius:50000;
  const far=finite(farRadius)&&farRadius>near?farRadius:1000000;
  return distance<=near?'near':distance<=far?'regional':'orbital';
 }
 function serializeWorld(world){
  const built=createWorld(world&&world.vessels,world&&world.activeVesselId);
  if(!built.ok)return built;
  return{ok:true,data:JSON.stringify(built.world)};
 }
 function restoreWorld(serialized){
  let parsed;try{parsed=typeof serialized==='string'?JSON.parse(serialized):serialized}catch(_){return{ok:false,reason:'json'}};
  if(!parsed||parsed.schemaVersion!==1||!Array.isArray(parsed.vessels))return{ok:false,reason:'schema'};
  return createWorld(parsed.vessels,parsed.activeVesselId);
 }
 root.VesselSystem={createVessel,validateVessel,createWorld,setActiveVessel,upsertVessel,classifySimulationMode,serializeWorld,restoreWorld};
})(globalThis);

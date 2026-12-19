/* Deep Space: Horizon v3 — persistent detached-vessel state and propagation. */
(function(root){
 'use strict';
 const finite=n=>typeof n==='number'&&Number.isFinite(n);
 const vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(finite);
 const clone=v=>JSON.parse(JSON.stringify(v));
 let sequence=1;
 function create(input){
  const o=input||{},s=o.state||o;
  const id=typeof o.id==='string'&&o.id.trim()?o.id:'detached-'+(sequence++);
  const v={
   id,name:typeof o.name==='string'&&o.name?o.name:'分离组件',
   type:typeof o.type==='string'?o.type:'debris',
   bodyId:Number.isInteger(s.bodyId)?s.bodyId:0,
   position:s.position===undefined?[0,0,0]:(Array.isArray(s.position)?s.position.slice():s.position),
   velocity:s.velocity===undefined?[0,0,0]:(Array.isArray(s.velocity)?s.velocity.slice():s.velocity),
   attitude:s.attitude===undefined?[0,0,0,1]:(Array.isArray(s.attitude)?s.attitude.slice():s.attitude),
   angularVelocity:s.angularVelocity===undefined?[0,0,0]:(Array.isArray(s.angularVelocity)?s.angularVelocity.slice():s.angularVelocity),
   mass:s.mass===undefined?0:s.mass,
   radius:s.radius===undefined?0.5:s.radius,
   parts:Array.isArray(s.parts)?clone(s.parts):[],
   parentId:typeof s.parentId==='string'?s.parentId:null,
   createdAt:finite(s.createdAt)?s.createdAt:0,
   updatedAt:finite(s.updatedAt)?s.updatedAt:0,
   status:typeof s.status==='string'?s.status:'active',
   simulationMode:'orbital'
  };
  const check=validate(v);return check.ok?{ok:true,vessel:v}:check;
 }
 function validate(v){
  if(!v||typeof v!=='object'||typeof v.id!=='string'||!v.id)return{ok:false,reason:'id'};
  if(!Number.isInteger(v.bodyId)||v.bodyId<0)return{ok:false,reason:'bodyId'};
  for(const k of ['position','velocity','angularVelocity'])if(!vec(v[k],3))return{ok:false,reason:k};
  if(!vec(v.attitude,4))return{ok:false,reason:'attitude'};
  if(!finite(v.mass)||v.mass<0||!finite(v.radius)||v.radius<=0)return{ok:false,reason:'mass-or-radius'};
  if(!Array.isArray(v.parts))return{ok:false,reason:'parts'};
  return{ok:true};
 }
 function createWorld(vessels,activeId,simulationTime){
  const list=Array.isArray(vessels)?vessels.map(clone):[],ids=new Set();
  for(const v of list){const c=validate(v);if(!c.ok)return c;if(ids.has(v.id))return{ok:false,reason:'duplicate-id'};ids.add(v.id)}
  const clock=finite(simulationTime)?simulationTime:0;
  if(clock<0)return{ok:false,reason:'simulation-time'};
  return{ok:true,world:{schemaVersion:1,simulationTime:clock,activeVesselId:list.some(v=>v.id===activeId)?activeId:(list[0]?list[0].id:null),vessels:list}};
 }
 function upsert(world,vessel){
  if(!world||!Array.isArray(world.vessels))return{ok:false,reason:'world'};
  const c=validate(vessel);if(!c.ok)return c;
  const i=world.vessels.findIndex(v=>v.id===vessel.id);
  if(i<0)world.vessels.push(clone(vessel));else world.vessels[i]=clone(vessel);
  if(!world.activeVesselId)world.activeVesselId=vessel.id;
  return{ok:true,index:i<0?world.vessels.length-1:i};
 }
 function remove(world,id){
  if(!world||!Array.isArray(world.vessels))return{ok:false,reason:'world'};
  const i=world.vessels.findIndex(v=>v.id===id);if(i<0)return{ok:false,reason:'unknown-vessel'};
  world.vessels.splice(i,1);if(world.activeVesselId===id)world.activeVesselId=world.vessels[0]?world.vessels[0].id:null;
  return{ok:true};
 }
 function setActive(world,id){
  if(!world||!Array.isArray(world.vessels))return{ok:false,reason:'world'};
  if(!world.vessels.some(v=>v.id===id))return{ok:false,reason:'unknown-vessel'};
  world.activeVesselId=id;return{ok:true,activeVesselId:id};
 }
 function acceleration(position,mu){
  const r2=position[0]**2+position[1]**2+position[2]**2;
  if(!(r2>1)||!finite(mu)||mu<=0)return[0,0,0];
  const k=-mu/(r2*Math.sqrt(r2));return position.map(x=>x*k);
 }
 function propagate(v,dt,mu){
  const c=validate(v);if(!c.ok)return c;
  if(!finite(dt)||dt<0||!finite(mu)||mu<=0)return{ok:false,reason:'time-or-mu'};
  if(dt===0)return{ok:true,vessel:clone(v)};
  const steps=Math.max(1,Math.ceil(dt/10)),h=dt/steps;
  if(steps>20000)return{ok:false,reason:'step-limit'};
  const out=clone(v);
  for(let i=0;i<steps;i++){
   const a0=acceleration(out.position,mu);
   const nextP=out.position.map((x,k)=>x+out.velocity[k]*h+.5*a0[k]*h*h);
   const a1=acceleration(nextP,mu);
   out.velocity=out.velocity.map((x,k)=>x+.5*(a0[k]+a1[k])*h);
   out.position=nextP;
  }
  const w=out.angularVelocity,mag=Math.hypot(w[0],w[1],w[2]);
  if(mag>1e-12){
   const half=mag*dt*.5,s=Math.sin(half)/mag,dq=[w[0]*s,w[1]*s,w[2]*s,Math.cos(half)],q=out.attitude;
   out.attitude=[
    q[3]*dq[0]+q[0]*dq[3]+q[1]*dq[2]-q[2]*dq[1],
    q[3]*dq[1]-q[0]*dq[2]+q[1]*dq[3]+q[2]*dq[0],
    q[3]*dq[2]+q[0]*dq[1]-q[1]*dq[0]+q[2]*dq[3],
    q[3]*dq[3]-q[0]*dq[0]-q[1]*dq[1]-q[2]*dq[2]
   ];
   const qn=Math.hypot(...out.attitude)||1;out.attitude=out.attitude.map(x=>x/qn);
  }
  out.updatedAt=(finite(out.updatedAt)?out.updatedAt:0)+dt;
  return{ok:true,vessel:out};
 }
 function propagateWorld(world,dt,muByBody){
  if(!finite(dt)||dt<0)return{ok:false,reason:'time-or-mu'};
  const built=createWorld(world&&world.vessels,world&&world.activeVesselId,world&&world.simulationTime);if(!built.ok)return built;
  const next=built.world;
  for(let i=0;i<next.vessels.length;i++){
   const v=next.vessels[i],mu=muByBody&&muByBody[v.bodyId];
   if(v.status!=='active'||v.simulationMode==='landed'||!finite(mu)||mu<=0)continue;
   const p=propagate(v,dt,mu);if(!p.ok)return p;next.vessels[i]=p.vessel;
  }
  next.simulationTime+=dt;
  return{ok:true,world:next};
 }
 function advanceTo(world,targetTime,muByBody){
  if(!finite(targetTime)||targetTime<0)return{ok:false,reason:'simulation-time'};
  const current=finite(world&&world.simulationTime)?world.simulationTime:0;
  if(targetTime<current)return{ok:false,reason:'time-reversal'};
  const dt=targetTime-current;
  if(dt===0){const same=createWorld(world&&world.vessels,world&&world.activeVesselId,current);return same.ok?{ok:true,world:same.world,dt:0}:same;}
  if(dt>200000)return{ok:false,reason:'catch-up-limit',maxDelta:200000};
  const moved=propagateWorld(world,dt,muByBody);
  if(!moved.ok)return moved;
  moved.world.simulationTime=targetTime;
  return{ok:true,world:moved.world,dt};
 }
 function serialize(world){
  const built=createWorld(world&&world.vessels,world&&world.activeVesselId,world&&world.simulationTime);if(!built.ok)return built;
  return{ok:true,data:JSON.stringify(built.world)};
 }
 function restore(value){
  let parsed;try{parsed=typeof value==='string'?JSON.parse(value):value}catch(_){return{ok:false,reason:'json'}}
  if(!parsed||parsed.schemaVersion!==1||!Array.isArray(parsed.vessels))return{ok:false,reason:'schema'};
  return createWorld(parsed.vessels,parsed.activeVesselId,parsed.simulationTime);
 }
 root.DetachedVesselSystem={create,validate,createWorld,upsert,remove,setActive,propagate,propagateWorld,advanceTo,serialize,restore};
})(globalThis);

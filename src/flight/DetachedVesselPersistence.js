(function(root){
 'use strict';
 const finite=Number.isFinite,vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(finite);
 function validate(records,partMap){
  if(records==null)return{ok:true,records:[]};
  if(!Array.isArray(records))return{ok:false,reason:'detached-list'};
  const ids=new Set(),out=[];
  for(const r of records){
   if(!r||typeof r.id!=='string'||!r.id||ids.has(r.id))return{ok:false,reason:'detached-id'};ids.add(r.id);
   if(!Number.isInteger(r.b)||r.b<0||!vec(r.r,3)||!vec(r.v,3)||!vec(r.q,4)||Math.hypot(...r.q)<1e-8||!vec(r.w,3))return{ok:false,reason:'detached-state'};
   if(!finite(r.m)||r.m<0||!finite(r.t)||r.t<0||!finite(r.rad)||r.rad<=0||!Array.isArray(r.parts)||!r.parts.length||r.parts.length>512)return{ok:false,reason:'detached-parts'};
   if(r.simTime!==undefined&&(!finite(r.simTime)||r.simTime<0))return{ok:false,reason:'detached-time'};
   if(r.name!==undefined&&(typeof r.name!=='string'||r.name.length>96))return{ok:false,reason:'detached-name'};
   if(r.type!==undefined&&typeof r.type!=='string')return{ok:false,reason:'detached-type'};
   if(r.controllable!==undefined&&typeof r.controllable!=='boolean')return{ok:false,reason:'detached-control-flag'};
   let control;
   if(r.control!==undefined){
    const c=r.control;if(!c||typeof c!=='object'||Array.isArray(c))return{ok:false,reason:'detached-control'};
    if(c.thr!==undefined&&(!finite(c.thr)||c.thr<0||c.thr>1))return{ok:false,reason:'detached-control-throttle'};
    if(c.sas!==undefined&&(!Number.isInteger(c.sas)||c.sas<0||c.sas>6))return{ok:false,reason:'detached-control-sas'};
    if(c.st!==undefined&&(!Number.isInteger(c.st)||c.st<0))return{ok:false,reason:'detached-control-stage'};
    for(const k of ['ig','rcs','lgOn','pcOn','pcDep','al'])if(c[k]!==undefined&&typeof c[k]!=='boolean')return{ok:false,reason:'detached-control-flag'};
    if(c.fm!==undefined&&(!Array.isArray(c.fm)||c.fm.length>128||!c.fm.every(x=>finite(x)&&x>=0)))return{ok:false,reason:'detached-control-fuel'};
    if(c.fm0!==undefined&&(!c.fm0||typeof c.fm0!=='object'||!finite(c.fm0.liq)||c.fm0.liq<0||!finite(c.fm0.sol)||c.fm0.sol<0))return{ok:false,reason:'detached-control-fuel'};
    control={};for(const k of ['thr','sas','st','ig','rcs','lgOn','pcOn','pcDep','al'])if(c[k]!==undefined)control[k]=c[k];
    if(c.fm!==undefined)control.fm=c.fm.slice();if(c.fm0!==undefined)control.fm0={liq:c.fm0.liq,sol:c.fm0.sol};
   }
   const parts=[];
   for(let i=0;i<r.parts.length;i++){
    const p=r.parts[i];
    if(!p||typeof p.id!=='string'||(partMap&&!partMap[p.id]))return{ok:false,reason:'detached-part-id'};
    if(![p.x,p.y,p.z,p.rx,p.ry,p.rz].every(finite))return{ok:false,reason:'detached-part-transform'};
    if(p.fairingHalf!==undefined&&p.fairingHalf!==-1&&p.fairingHalf!==1)return{ok:false,reason:'detached-fairing-half'};
    const state={};
    for(const k of ['th','stg','f','ab','dk','tLim','spAnim'])if(p[k]!==undefined){if(!finite(p[k]))return{ok:false,reason:'detached-part-state'};state[k]=p[k]}
    if(p.par!==undefined&&(!Number.isInteger(p.par)||p.par< -1||p.par>=r.parts.length||p.par===i))return{ok:false,reason:'detached-part-parent'};
    if(p.enOn!==undefined&&![0,1,2].includes(p.enOn))return{ok:false,reason:'detached-part-engine'};
    for(const k of ['lit','dep','spOpen','spBroken','cut'])if(p[k]!==undefined&&p[k]!==0&&p[k]!==1&&p[k]!==false&&p[k]!==true)return{ok:false,reason:'detached-part-flag'};
    parts.push({id:p.id,x:p.x,y:p.y,z:p.z,rx:p.rx,ry:p.ry,rz:p.rz,...state,...(p.par===undefined?{}:{par:p.par}),...(p.enOn===undefined?{}:{enOn:p.enOn}),...['lit','dep','spOpen','spBroken','cut'].reduce((a,k)=>{if(p[k]!==undefined)a[k]=p[k];return a},{}),...(p.fairingHalf===undefined?{}:{fairingHalf:p.fairingHalf})});
   }
   for(let i=0;i<parts.length;i++){const seen=new Set([i]);let parent=parts[i].par;while(Number.isInteger(parent)&&parent>=0){if(seen.has(parent))return{ok:false,reason:'detached-part-cycle'};seen.add(parent);parent=parts[parent].par}}
   out.push({id:r.id,b:r.b,r:r.r.slice(),v:r.v.slice(),q:r.q.slice(),w:r.w.slice(),m:r.m,t:r.t,rad:r.rad,fair:!!r.fair,gnd:!!r.gnd,bounces:Math.max(0,r.bounces|0),parts,name:r.name||'',type:r.type||'detached',controllable:!!r.controllable,...(r.simTime===undefined?{}:{simTime:r.simTime}),...(control?{control}:{})});
  }
  return{ok:true,records:out};
 }
 function capture(db){
  if(!Array.isArray(db))return[];
  return db.filter(d=>d&&d.persistent).map(d=>({
   id:d.id,name:d.name||'',type:d.type||'detached',controllable:!!d.controllable,
   simTime:Number.isFinite(d.simTime)?d.simTime:undefined,control:d.control?JSON.parse(JSON.stringify(d.control)):undefined,
   b:d.b,r:Array.isArray(d.r)?d.r.slice():d.r,v:Array.isArray(d.v)?d.v.slice():d.v,
   q:d.q&&[d.q.x,d.q.y,d.q.z,d.q.w],w:d.w&&[d.w.x,d.w.y,d.w.z],
   m:d.m,t:d.t||0,rad:d.rad,fair:!!d.fair,gnd:!!d.gnd,bounces:d._bounces||0,
   parts:Array.isArray(d.parts)?d.parts.map(p=>p&&Object.assign({},p)):d.parts
  }));
 }
 root.DetachedVesselPersistence={validate,capture};
})(typeof globalThis!=='undefined'?globalThis:this);

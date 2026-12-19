/* Deep Space: Horizon v3 — isolated rocket component/assembly contracts. */
(function(root){
  'use strict';
  const finite=n=>typeof n==='number'&&Number.isFinite(n);
  const radius=d=>Math.max(.01,finite(d&&d.r)?d.r:0);
  function massProperties(parts){
    let mass=0,x=0,y=0,z=0;
    if(!Array.isArray(parts))return {mass:0,center:[0,0,0]};
    for(const p of parts){
      if(!p||!p.d)continue;
      const m=(finite(p.d.m)?p.d.m:0)+(finite(p.f)?p.f:0);
      if(!(m>0))continue;
      const px=finite(p.x)?p.x:0,py=finite(p.y)?p.y:0,pz=finite(p.z)?p.z:0;
      mass+=m;x+=px*m;y+=py*m;z+=pz*m;
    }
    return {mass,center:mass>0?[x/mass,y/mass,z/mass]:[0,0,0]};
  }
  function balanceSeparationImpulse(separatedMass,remainingMass,deltaV){
    const ms=Number(separatedMass),mr=Number(remainingMass);
    const dv=Array.isArray(deltaV)?deltaV:[0,0,0];
    if(!finite(ms)||!finite(mr)||ms<=0||mr<0||dv.length!==3||!dv.every(finite))
      return {ok:false,separatedDeltaV:[0,0,0],remainingDeltaV:[0,0,0]};
    const recoil=mr>0?-ms/mr:0;
    return {ok:true,separatedDeltaV:dv.slice(),remainingDeltaV:dv.map(v=>v*recoil)};
  }

  function separationAngularResponse(separatedMass,remainingMass,separatedOffset,remainingOffset,impulseDeltaV,separatedRadius,remainingRadius){
    const ms=Number(separatedMass),mr=Number(remainingMass),rs=separatedOffset,rr=remainingOffset,dv=impulseDeltaV;
    const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
    if(!finite(ms)||!finite(mr)||ms<=0||mr<=0||!vec(rs)||!vec(rr)||!vec(dv))
      return {ok:false,separatedDeltaW:[0,0,0],remainingDeltaW:[0,0,0]};
    const J=dv.map(v=>v*ms),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const Is=Math.max(1e-6,.4*ms*Math.max(1e-4,Number(separatedRadius)||.1)**2);
    const Ir=Math.max(1e-6,.4*mr*Math.max(1e-4,Number(remainingRadius)||.1)**2);
    const ts=cross(rs,J),tr=cross(rr,J.map(v=>-v));
    return {ok:true,separatedDeltaW:ts.map(v=>v/Is),remainingDeltaW:tr.map(v=>v/Ir)};
  }
  function canRadialAttach(part,host){
    if(!part||!host)return false;
    const hk=host.k,pk=part.k;
    if(pk==='sb'||(pk==='tk'&&part.n==='r'))return hk==='tk'||hk==='rd'||hk==='dc';
    if(pk==='rd')return hk==='tk';
    if(pk==='whl')return hk==='pod';
    if(pk==='lg')return hk==='pod'||hk==='tk'||hk==='st';
    if(pk==='pc')return hk==='pod'||hk==='tk'||hk==='dc';
    if(pk==='sp')return hk==='pod'||hk==='tk'||hk==='dc'||hk==='rw'||hk==='en'||hk==='st';
    if(pk==='rc')return hk==='pod'||hk==='tk'||hk==='dc'||hk==='hs'||hk==='en'||hk==='st';
    if(pk==='sci'||pk==='pw')return hk==='pod'||hk==='tk'||hk==='dc'||hk==='rw'||hk==='en'||hk==='st';
    return hk==='pod'||hk==='tk';
  }
  function canPayloadFairingAttach(fairing,payload){
    if(!fairing||!payload)return false;
    const isFair=['fM','fL','fX','f5','czF'].includes(fairing.id);
    if(!isFair)return false;
    const big=fairing.id==='f5'||fairing.id==='czF';
    if(!big&&payload.k!=='pod'&&payload.k!=='sci')return false;
    if(['fM','fL','fX','f5','czF'].includes(payload.id))return false;
    const fr=radius(fairing),pr=radius(payload);
    return fr>=pr*1.08&&fairing.h>=payload.h+1.0;
  }
  function canInterstageAttach(shroud,parent){
    if(!shroud||!parent)return false;
    if(shroud.id!=='isF')return false;
    // F9-style interstage belongs to the booster: it sits on the LOWER stage's top node and wraps upward around the engine bay.
    if(!parent.n||!parent.n.includes('t'))return false;
    if(['fM','fL','fX','f5','czF','isF'].includes(parent.id))return false;
    const sr=radius(shroud),pr=radius(parent);
    return sr>=pr*.94&&sr<=pr*1.12;
  }
  function canAxialAttach(upper,lower){
    if(!upper||!lower)return false;
    if(upper.k==='pc'&&lower.k==='pod')return true;
    const ar=Math.max(.01,finite(upper.bottomR)?upper.bottomR:radius(upper));
    const br=Math.max(.01,finite(lower.topR)?lower.topR:radius(lower));
    const delta=Math.abs(ar-br),small=Math.min(ar,br);
    if(upper.k==='pc'||lower.k==='pc')return Math.max(ar,br)/small<=4.2;
    if(upper.k==='pod'||lower.k==='pod')return delta<=Math.max(.22,small*.22);
    if(upper.k==='en'||lower.k==='en'||upper.k==='sb'||lower.k==='sb')return delta<=Math.max(.12,small*.12);
    return delta<=Math.max(.055,small*.06);
  }
  function normalizeNode(node,index,count){
    const q=Array.isArray(node)?{id:node[0],x:node[1],y:node[2],z:node[3],th:node[4],par:node[5],rel:node[6]}:node;
    if(!q||typeof q!=='object')return {ok:false,reason:'node'};
    const id=q.id||(q.d&&q.d.id),par=q.par;
    if(typeof id!=='string'||!id)return {ok:false,reason:'id'};
    if(!finite(q.x)||!finite(q.y)||!finite(q.z)||!finite(q.th))return {ok:false,reason:'transform'};
    if(!Number.isInteger(par)||par< -1||par>=count)return {ok:false,reason:'parent'};
    if(par===index)return {ok:false,reason:'cycle',index};
    const rel=q.rel==null?'':q.rel;
    if(par===-1&&rel!==''&&rel!=='root')return {ok:false,reason:'root-relation'};
    if(par!==-1&&!['u','d','r','p','w','f'].includes(rel))return {ok:false,reason:'relation'};
    return {ok:true,id,par,rel};
  }
  function validateAssembly(nodes,catalog){
    if(!Array.isArray(nodes))return {ok:false,reason:'not-array',index:-1};
    if(!nodes.length)return {ok:true,count:0,root:-1};
    const ids=new Set(Object.keys(catalog||{})),parsed=[];
    for(let i=0;i<nodes.length;i++){
      const n=normalizeNode(nodes[i],i,nodes.length);
      if(!n.ok)return {ok:false,reason:n.reason,index:i};
      if(ids.size&&!ids.has(n.id))return {ok:false,reason:'unknown-part',index:i,id:n.id};
      parsed.push(n);
    }
    const roots=parsed.map((n,i)=>n.par===-1?i:-1).filter(i=>i>=0);
    if(roots.length!==1)return {ok:false,reason:'root-count',index:-1};
    for(let i=0;i<parsed.length;i++){
      const n=parsed[i];if(n.par<0)continue;
      const child=catalog[n.id],parent=catalog[parsed[n.par].id];
      const compatible=n.rel==='r'?canRadialAttach(child,parent):n.rel==='p'?canPayloadFairingAttach(child,parent):n.rel==='w'?canInterstageAttach(child,parent):n.rel==='f'?!['fM','fL','fX','f5','czF','isF'].includes(child.id):n.rel==='u'?canAxialAttach(child,parent):canAxialAttach(parent,child);
      if(!compatible)return {ok:false,reason:'incompatible-interface',index:i,parent:n.par,relation:n.rel};
    }
    const state=new Uint8Array(parsed.length);
    function visit(i){if(state[i]===1)return false;if(state[i]===2)return true;state[i]=1;const p=parsed[i].par;if(p>=0&&!visit(p))return false;state[i]=2;return true}
    for(let i=0;i<parsed.length;i++)if(!visit(i))return {ok:false,reason:'cycle',index:i};
    return {ok:true,count:parsed.length,root:roots[0]};
  }
  function collectSubtree(parts,index){
    if(!Array.isArray(parts)||!Number.isInteger(index)||index<0||index>=parts.length)return [];
    const children=Array.from({length:parts.length},()=>[]);
    for(let i=0;i<parts.length;i++){const p=parts[i]&&parts[i].par;if(Number.isInteger(p)&&p>=0&&p<parts.length)children[p].push(i)}
    const out=[],seen=new Set(),stack=[index];
    while(stack.length){const i=stack.pop();if(seen.has(i))continue;seen.add(i);out.push(i);for(let j=children[i].length-1;j>=0;j--)stack.push(children[i][j])}
    return out;
  }
  function remapParents(parts,removed){
    const drop=new Set(removed||[]),map=new Map(),kept=[];
    for(let i=0;i<parts.length;i++)if(!drop.has(i)){map.set(i,kept.length);kept.push(parts[i])}
    for(const p of kept)if(p.par>=0)p.par=map.has(p.par)?map.get(p.par):-1;
    return kept;
  }
  root.RocketComponentSystem={canRadialAttach,canAxialAttach,canPayloadFairingAttach,canInterstageAttach,validateAssembly,collectSubtree,remapParents,massProperties,balanceSeparationImpulse,separationAngularResponse};
})(globalThis);

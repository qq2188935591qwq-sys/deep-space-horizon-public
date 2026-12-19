/* Deep Space: Horizon v3 — universal-variable two-body propagation for far-field vessels. */
(function(root){
 'use strict';
 const finite=Number.isFinite,dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],norm=a=>Math.hypot(a[0],a[1],a[2]);
 function stumpffC(z){
  if(z>1e-7){const x=Math.sqrt(z);return(1-Math.cos(x))/z}
  if(z< -1e-7){const x=Math.sqrt(-z);if(x>50)return Infinity;return(Math.cosh(x)-1)/(-z)}
  return .5-z/24+z*z/720-z*z*z/40320;
 }
 function stumpffS(z){
  if(z>1e-7){const x=Math.sqrt(z);return(x-Math.sin(x))/(x*x*x)}
  if(z< -1e-7){const x=Math.sqrt(-z);if(x>50)return Infinity;return(Math.sinh(x)-x)/(x*x*x)}
  return 1/6-z/120+z*z/5040-z*z*z/362880;
 }
 function periapsis(position,velocity,mu){
  if(!Array.isArray(position)||position.length!==3||!position.every(finite)||!Array.isArray(velocity)||velocity.length!==3||!velocity.every(finite)||!finite(mu)||mu<=0)return NaN;
  const r=norm(position);if(!(r>1e-8))return NaN;
  const hvec=[position[1]*velocity[2]-position[2]*velocity[1],position[2]*velocity[0]-position[0]*velocity[2],position[0]*velocity[1]-position[1]*velocity[0]];
  const h=norm(hvec),energy=dot(velocity,velocity)*.5-mu/r,e2=1+2*energy*h*h/(mu*mu);
  if(!finite(e2))return NaN;
  const e=Math.sqrt(Math.max(0,e2)),rp=h*h/(mu*(1+e));
  return finite(rp)?rp:NaN;
 }
 function propagate(position,velocity,mu,dt){
  if(!Array.isArray(position)||position.length!==3||!position.every(finite)||!Array.isArray(velocity)||velocity.length!==3||!velocity.every(finite)||!finite(mu)||mu<=0||!finite(dt))return{ok:false,reason:'state'};
  const r0=norm(position);if(!(r0>1e-8))return{ok:false,reason:'radius'};
  if(dt===0)return{ok:true,position:position.slice(),velocity:velocity.slice(),iterations:0};
  const sqrtMu=Math.sqrt(mu),v2=dot(velocity,velocity),rv=dot(position,velocity),alpha=2/r0-v2/mu;
  let chi=Math.abs(alpha)>1e-8?sqrtMu*Math.abs(alpha)*dt:sqrtMu*dt/r0;
  if(!finite(chi)||Math.abs(chi)<1e-12)chi=sqrtMu*dt/r0;
  let converged=false,iterations=0;
  for(let i=0;i<64;i++){
   iterations=i+1;const z=alpha*chi*chi,C=stumpffC(z),S=stumpffS(z);
   if(!finite(C)||!finite(S))return{ok:false,reason:'hyperbolic-overflow'};
   const F=rv/sqrtMu*chi*chi*C+(1-alpha*r0)*chi*chi*chi*S+r0*chi-sqrtMu*dt;
   const dF=rv/sqrtMu*chi*(1-z*S)+(1-alpha*r0)*chi*chi*C+r0;
   if(!finite(F)||!finite(dF)||Math.abs(dF)<1e-14)return{ok:false,reason:'solver'};
   const delta=F/dF;chi-=delta;
   if(!finite(chi))return{ok:false,reason:'solver'};
   if(Math.abs(delta)<=1e-10*Math.max(1,Math.abs(chi))){converged=true;break}
  }
  if(!converged)return{ok:false,reason:'no-convergence',iterations};
  const z=alpha*chi*chi,C=stumpffC(z),S=stumpffS(z);
  const f=1-chi*chi/r0*C,g=dt-chi*chi*chi/sqrtMu*S;
  const nextR=position.map((x,i)=>f*x+g*velocity[i]),rn=norm(nextR);
  if(!(rn>1e-8)||!finite(rn))return{ok:false,reason:'radius'};
  const fdot=sqrtMu/(rn*r0)*(alpha*chi*chi*chi*S-chi),gdot=1-chi*chi/rn*C;
  const nextV=velocity.map((x,i)=>fdot*position[i]+gdot*x);
  if(!nextR.every(finite)||!nextV.every(finite))return{ok:false,reason:'non-finite-result'};
  return{ok:true,position:nextR,velocity:nextV,iterations};
 }
 root.OrbitalPropagator={propagate,periapsis,stumpffC,stumpffS};
})(typeof globalThis!=='undefined'?globalThis:this);

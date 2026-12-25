import * as T from 'three'
const V=(...p)=>new T.Vector3(...p)
import {viewport,portrait,scaleFor} from './viewport.js'
export {portrait,scaleFor}
export {dual} from './viewport.js'

// Both feeds share a single simulation, exhaust, planet and lighting state.
// Viewport sizes are given in CSS pixels. Three applies pixel ratio once.
export function makeFeed(renderer,scene,ship,rocket/*@desktop*/,booster/*@end*/){
 const eye=new T.PerspectiveCamera(54,1,.18,52000)
 const mounted=(x,y,z)=>V(x,y,z).applyQuaternion(ship.quaternion).add(ship.position).applyQuaternion(rocket.quaternion).add(rocket.position)
 return function feeds(w,h,s,post,touch){
   const {slim:small,q}=viewport(w,h)
   const rim=0,gutter=Math.max(1,Math.round(q*2))
   const width=small?w:Math.ceil((w-gutter)/2)
   const panel=small?Math.ceil((h-gutter)/2):h
   const elapsed=s.t-s.eventT+post
   renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);renderer.clear()
   renderer.setScissorTest(true)
   eye.aspect=width/panel
   eye.setViewOffset(width,panel,0,panel*(small?.036:.072),width,panel)
   for(let i=0;i<2;i++){
     const x=rim+(small?0:i*(width+gutter)),y=h-rim-panel-(small?i*(panel+gutter):0)
     renderer.setViewport(x,y,width,panel);renderer.setScissor(x,y,width,panel)
     if(i===0){
       const d=(141+Math.min(6,elapsed)*7)*Math.max(1.03,1.086/eye.aspect)
       const center=V(0,-4+ship.position.y*.23,0).applyQuaternion(rocket.quaternion)
       eye.position.copy(center).add(V(-.37,.37,1).normalize().multiplyScalar(d))
       eye.up.set(0,1,0);eye.lookAt(center);eye.rotateZ(-.18)
       eye.fov=42
     }else{
       eye.up.copy(V(0,0,1).applyQuaternion(ship.quaternion).applyQuaternion(rocket.quaternion))
       eye.position.copy(mounted(6.08,3.15,3.12))
       eye.lookAt(mounted(-.14,18.7,small?4.9:6.2))
       eye.rotateZ(.306+elapsed*.011)
       eye.fov=small?79:85
     }
/*@desktop*/     if(globalThis.spaceuVisuals&&!small){
       if(i===0)globalThis.spaceuVisuals.frameStages(eye,rocket,ship,booster)
       else globalThis.spaceuVisuals.hullCamera(eye,ship,rocket,2,eye.aspect)
     }
/*@end*/     eye.updateProjectionMatrix()
     // Meter the mounted camera for specular sunlight on the ceramic.
     const exposure=renderer.toneMappingExposure
     if(i===1)renderer.toneMappingExposure=.596
     try{renderer.render(scene,eye)}finally{renderer.toneMappingExposure=exposure}
   }
   renderer.setScissorTest(false)
   renderer.setViewport(0,0,w,h)
 }
}

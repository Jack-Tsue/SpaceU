import {viewport} from './viewport.js'
import {host,embedded} from './tap.js'
import {launchCamera} from './launch-camera.js'
import {retried} from './pack.js'

const script='scene.js'
function loadLocal(){
 if(globalThis.SpaceUScene)return Promise.resolve(globalThis.SpaceUScene)
 return new Promise((resolve,reject)=>{
   const tag=document.createElement('script')
   tag.src=script
   tag.onload=()=>resolve(globalThis.SpaceUScene)
   tag.onerror=()=>reject(Object.assign(new Error('Scene unavailable'),{asset:script}))
   document.head.appendChild(tag)
 })
}
function dims(){
 const w=innerWidth,h=innerHeight,p=viewport(w,h)
 return {dim:[w,h,devicePixelRatio||1],port:embedded?[p.left,p.top,p.right,p.bottom].map(x=>Math.round(x*p.q)):null}
}
export async function setup(scene,fault){
 const lift=document.getElementById('lift')
 const camera=await launchCamera(lift)
 lift.hidden=false
 let worker,local,output,started=false,ready=false,active=false,pending=null,shown=false
 let preset,delta=0,detail=false,done,job,discard=false,latest,expired=false,mainThread=false
 const pause=()=>!host.running||document.hidden
 const fail=e=>{expired=true;worker?.terminate();fault(e)}
 const reveal=()=>{
   if(shown)return
   shown=true
   lift.style.opacity='0'
   setTimeout(()=>{lift.hidden=true;lift.width=lift.height=1},310)
 }
 function sharpen(){
   if(!ready||!detail||pause()||!shown)return
   detail=false
   if(local)Promise.resolve(local.upgrade()).then(done,done)
   else worker.postMessage({type:'detail'})
 }
 function draw(){
   if(!ready||!latest||pause()||expired)return
   if(active){pending=latest;return}
   pending=null
   if(local){local.adapt(delta);local.frame(...latest.args);reveal();sharpen();return}
   active=true
   worker.postMessage(latest)
 }
 function loaded(){
   ready=true
   if(preset!=null)setPreset(preset)
   draw()
 }
 function setPreset(index){
   preset=index
   if(local)local.preset(index)
   else if(ready)worker.postMessage({type:'preset',index})
 }
 async function compatible(){
   if(expired||mainThread)return
   mainThread=true
   worker?.terminate();worker=null
   active=false;ready=false
   try{
     const boot=await retried(loadLocal,script)
     local=await boot(scene)
     loaded()
   }catch(e){fail(e)}
 }
 function receive({data:d}){
   if(expired||mainThread){d.bitmap?.close();return}
   if(d.type==='error'){
     // A worker-only decode failure also carries an asset name. Try the
     // document's image loader before interrupting the player's session.
     if(!shown)return compatible()
     return fail(Object.assign(new Error(d.message),{asset:d.asset}))
   }
   if(d.type==='loaded'){loaded();return}
   if(d.type==='detail'){done?.();return}
   if(d.type!=='draw')return
   active=false
   // Throw away the compilation frame when it is already out of date.
   if(pause()||!shown&&pending&&!discard){
     discard=true;d.bitmap.close()
   }else{
     const bitmap=d.bitmap
     if(scene.width!==bitmap.width||scene.height!==bitmap.height){scene.width=bitmap.width;scene.height=bitmap.height}
     if(!output)output=scene.getContext('bitmaprenderer')||scene.getContext('2d')
     if(output.transferFromImageBitmap)output.transferFromImageBitmap(bitmap)
     else{output.drawImage(bitmap,0,0);bitmap.close()}
     reveal();sharpen()
   }
   if(pending)draw()
 }
 async function start(){
   if(started||pause())return
   started=true
   // In a sandboxed TapTap frame, WebKit can fetch the WebP successfully
   // but reject the worker's blob:null URL during createImageBitmap().
   if(embedded&&globalThis.origin==='null'&&navigator.vendor?.startsWith('Apple'))return compatible()
   if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap!=='function')return compatible()
   try{
     const res=await fetch(script)
     if(!res.ok)throw Error('Scene unavailable')
     const url=URL.createObjectURL(new Blob([await res.arrayBuffer()],{type:'text/javascript'}))
     try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
     worker.onmessage=receive
     worker.onerror=e=>{e.preventDefault();if(!shown)compatible();else fail(new Error(e.message))}
     worker.postMessage({type:'init',base:new URL('.',document.baseURI).href,points:navigator.maxTouchPoints||0,...dims()})
   }catch{return compatible()}
 }
 for(const name of ['pointerdown','pointerup','lostpointercapture','pointercancel','pointermove','wheel']){
   scene.addEventListener(name,e=>{
     if(!ready||!worker||document.body.dataset.play!=='explore')return
     if(name==='pointerdown')scene.setPointerCapture?.(e.pointerId)
     if(name==='wheel')e.preventDefault()
     const {pointerId,clientX,clientY,deltaY,deltaMode}=e
     worker.postMessage({type:'pointer',event:{name,pointerId,clientX,clientY,deltaY,deltaMode}})
   },{passive:false})
 }
 return {
   frame(...args){
     if(!shown)camera(...args)
     if(pause())return
     latest={type:'draw',args,delta,screen:document.body.dataset.play,...dims()}
     if(!started)requestAnimationFrame(start)
     draw()
   },
   adapt(d){delta=d},preset:setPreset,
   upgrade(){
     if(!job){job=new Promise(resolve=>done=resolve);detail=true;sharpen()}
     return job
   }
 }
}

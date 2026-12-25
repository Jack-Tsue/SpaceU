// This file is a separate payload. It can also run in browsers that lack
// worker WebGL. Only immutable game snapshots cross the thread boundary.
import {setup} from './world.js'
import {safeArea} from './viewport.js'
import * as T from 'three'

if(typeof document!=='undefined'){
 globalThis.SpaceUScene=setup
}else{
 const scope=globalThis,read=scope.fetch.bind(scope)
 let world,canvas,bounds='',port='',base
 scope.window=scope
 scope.document={body:{dataset:{}},createElement:()=>new OffscreenCanvas(1,1)}
 scope.fetch=(path,options)=>read(new URL(path,base).href,options)
 scope.requestAnimationFrame=fn=>setTimeout(()=>fn(performance.now()),16)
 T.TextureLoader.prototype.loadAsync=async function(path){
   const res=await fetch(path)
   if(!res.ok)throw Error('Texture '+path)
   const image=await createImageBitmap(await res.blob(),{imageOrientation:'none',colorSpaceConversion:'none',premultiplyAlpha:'none'})
   const tex=new T.Texture(image)
   tex.needsUpdate=true
   return tex
 }
 function size(d){
   const [w,h,r]=d.dim,k=d.dim.join()
   if(k!==bounds){
     bounds=k;scope.innerWidth=w;scope.innerHeight=h;scope.devicePixelRatio=r
     scope.dispatchEvent(new Event('resize'))
   }
   if(d.port&&port!==d.port.join()){
     port=d.port.join()
     const [left,top,right,bottom]=d.port
     safeArea({left,top,right,bottom})
   }
 }
 scope.onmessage=async({data:d})=>{
   try{
     switch(d.type){
       case 'init':
         base=d.base
         size(d)
         Object.defineProperty(navigator,'maxTouchPoints',{value:d.points,configurable:true})
         canvas=new OffscreenCanvas(1,1)
         canvas.setPointerCapture=()=>{}
         canvas.addEventListener('webglcontextlost',()=>scope.postMessage({type:'error',message:'WebGL context lost'}))
         world=await setup(canvas)
         scope.postMessage({type:'loaded'})
         return
       case 'preset':world.preset(d.index);return
       case 'detail':await world.upgrade();scope.postMessage({type:'detail'});return
       case 'pointer':{
         const {name,...fields}=d.event
         canvas.dispatchEvent(Object.assign(new Event(name,{cancelable:true}),fields))
         return
       }
       case 'draw':{
         size(d)
         document.body.dataset.play=d.screen
         world.adapt(d.delta)
         world.frame(...d.args)
         const bitmap=canvas.transferToImageBitmap()
         scope.postMessage({type:'draw',bitmap},[bitmap])
       }
     }
   }catch(error){scope.postMessage({type:'error',message:error.message,asset:error.asset})}
 }
}

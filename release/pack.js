import {inflateFallback} from './fallback.js'
// One bounded retry for a failed request or interrupted decode.
export async function retried(read,path){
 try{return await read()}catch{
   await new Promise(resolve=>setTimeout(resolve,180))
   try{return await read()}catch(cause){
     const e=new Error('Asset load failed: '+path)
     e.asset=path;e.cause=cause;throw e
   }
 }
}
export async function inflate(path){
 return retried(async()=>{
   const res=await fetch(path)
   if(!res.ok)throw Error('Asset missing: '+path)
   if(typeof DecompressionStream!=='function'||!res.body?.pipeThrough)
     return inflateFallback(await res.arrayBuffer())
   return new Response(res.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()
 },path)
}

// Standalone build. All map, elevation and mesh data is bundled in index.html.
// release/build.mjs substitutes only this adapter for streamed TapTap assets.
import * as T from 'three'
import * as upperStage from './block3data.js'
import * as superHeavy from './superheavyData.js'
import {tiles} from './surveyData.js'

const models={...upperStage,...superHeavy}
function bytes(source){
 const s=atob(source),out=new Uint8Array(s.length)
 for(let i=0;i<s.length;i++)out[i]=s.charCodeAt(i)
 return out
}
export function meshBuffer(key){return bytes(models[key]).buffer}
export const closeupsReady=()=>true
export const loadTexture=source=>new T.TextureLoader().loadAsync(source)
export const bootModels=null,loadCloseups=null,upgradeMaps=null

// Keep the full survey available for arbitrary coordinates, including after
// the ground has been meshed. Both mesh sizes use the same pair of DEMs.
let raw
export async function unpack(){
 if(!raw)raw=await Promise.all(tiles.map(async t=>{
   const stream=new Blob([bytes(t.data)]).stream().pipeThrough(new DecompressionStream('deflate'))
   const out=new Uint8Array(await new Response(stream).arrayBuffer())
   if(out.length!==t.nx*t.nz)throw new Error('地形数据不完整')
   for(let j=0;j<out.length;j+=t.nx)for(let i=j+1;i<j+t.nx;i++)out[i]+=out[i-1]
   return out
 }))
}
export function readCorners(k,i,j,out){
 const {nx,nz}=tiles[k],a=raw[k],off=i+j*nx
 if(i<0||j<0||i>=nx-1||j>=nz-1)return false
 out[0]=a[off];out[1]=a[off+1];out[2]=a[off+nx];out[3]=a[off+nx+1]
 return !!(out[0]&&out[1]&&out[2]&&out[3])
}
export function endSurvey(){}/*@desktop*/
export const closeElevation=()=>raw[0]/*@end*/

export function downloadPhoto(canvas,selected){
/*@desktop*/ if(globalThis.spaceuVisuals&&globalThis.webkit?.messageHandlers?.saveImage){
   globalThis.spaceuVisuals.save(canvas,'SpaceU-Starbase-'+(selected+1)+'-V3-'+Date.now()+'.jpg','image/jpeg')
     .catch(()=>console.warn('Photo export failed'))
   return
 }
/*@end*/ canvas.toBlob(blob=>{
   if(!blob)return
   const a=document.createElement('a')
   a.href=URL.createObjectURL(blob)
   a.download='SpaceU-Starbase-'+(selected+1)+'-V3-'+Date.now()+'.jpg'
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),15000)
 },'image/jpeg',.959)
}

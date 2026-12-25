// TapTap counterpart of src/graphics.js. Only the delivery format changes.
import * as T from 'three'
import {meshBytes} from './meshPack.js'
import {inflate,retried} from './pack.js'
import {axes} from './axes.js'
export {bootModels,loadCloseups} from './meshPack.js'
export const meshBuffer=key=>meshBytes[key]
export const closeupsReady=()=>!!meshBytes.vac
export const downloadPhoto=null
export const loadTexture=source=>retried(()=>new T.TextureLoader().loadAsync(source),source)

export async function upgradeMaps(maps){
 const sources=['packs/noaa.jpg','packs/detail.jpg','packs/space.jpg','packs/iss.jpg']
 // Decode one at a time and avoid replacing a working texture until HD is ready.
 for(let i=0;i<maps.length;i++){
   try{
     const hd=await loadTexture(sources[i])
     await new Promise(resolve=>requestAnimationFrame(()=>resolve()))
     // WebGL 2 texture storage cannot be resized in place.
     maps[i].dispose()
     maps[i].image=hd.image
     maps[i].needsUpdate=true
   }catch{/* Keep the playable preview if a device runs out of memory. */}
 }
}

// dem.mjs emits the four original 5 cm samples in grid traversal order.
let values,n,at
export async function unpack(small){
 const table=await inflate(small?'marsh.bin':'coast.bin')
 const {axis,beachGrid}=axes(small)
 const v=new DataView(table)
 if(v.getUint32(0,true)!==beachGrid.length||v.getUint32(4,true)!==axis.length)throw Error('Unexpected terrain grid')
 values=new Uint8Array(table,8);n=values.length/4;at=0
 if(n%1||n<axis.length*beachGrid.length)throw Error('Truncated terrain data')
 for(let i=1;i<n;i++)values[i]+=values[i-1]
}
export function readCorners(k,i,j,out){
 const p=at++,a=values[p]
 if(!a)return false
 out[0]=a
 out[1]=values[p+n]+a
 out[2]=values[p+2*n]+a
 out[3]=values[p+3*n]+out[1]+out[2]-a
 return true
}
export function endSurvey(){
 if(at!==n)throw Error('Terrain and geometry differ')
 values=null
}

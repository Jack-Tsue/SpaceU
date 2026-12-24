import {tiles,shore} from './surveyData.js'
import {sitePolygons} from './site.js'
const {min,max,abs,cos,sin,floor}=Math
const mix=(a,b,t)=>a+(b-a)*t
const bound=x=>min(1,max(0,x))
function smooth(lo,hi,x){const t=bound((x-lo)/(hi-lo));return t*t*(3-2*t)}
export const tide=-2.415
export const curvature=(x,z)=>-(x*x+z*z)/12742000
const raw=[]
export async function unpack(){
 if(raw.length)return
 const arr=await Promise.all(tiles.map(async t=>{
  const s=atob(t.data),z=new Uint8Array(s.length)
  for(let i=0;i<s.length;i++)z[i]=s.charCodeAt(i)
  const stream=new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))
  const out=new Uint8Array(await new Response(stream).arrayBuffer())
  if(out.length!==t.nx*t.nz)throw new Error('地形数据不完整')
  for(let j=0;j<out.length;j+=t.nx)for(let i=j+1;i<j+t.nx;i++)out[i]+=out[i-1]
  return out
 }))
 raw.push(...arr)
}
function sample(k,x,z){
 const {x0,z0,nx,nz,dx}=tiles[k],a=raw[k]
 const u=(x-x0)/dx,v=(z-z0)/dx,i=floor(u),j=floor(v),off=i+j*nx
 if(i<0||j<0||i>=nx-1||j>=nz-1)return NaN
 const A=a[off],B=a[off+1],C=a[off+nx],D=a[off+nx+1]
 if(!(A&&B&&C&&D))return NaN
 return (mix(mix(A,B,u-i),mix(C,D,u-i),v-j)-24)*.05
}
const ca=cos(.078),sa=sin(.078)
export function measured(x,z){
 const e=ca*x+sa*z,s=ca*z-sa*x
 const t=max(abs(e),abs(s))
 if(t<1023){
   const a=sample(0,e,s)
   if(t<972)return a
   const b=sample(1,e,s)
   return isNaN(b)?a:mix(a,b,smooth(972,1023,t))
 }
 return sample(1,e,s)
}
export function shoreAt(z){
 const s=ca*z-sa*790
 const u=min(shore.length-2.01,max(0,(s+3328)*.25)),i=floor(u)
 return (mix(shore[i],shore[i+1],u-i)-sa*z)/ca
}
// Signed grading mask. Coordinates follow the January 2026 image axes.
export function padRange(x,z){
 if(x < -85||x>560||z < -235||z>207)return 30
 let best=900
 for(const polygon of sitePolygons){
   let inside=false
   for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
     const [a,b]=polygon[i],[c,d]=polygon[j]
     if((b>z)!=(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
     const X=x-a,Z=z-b,dx=c-a,dz=d-b
     const q=bound((X*dx+Z*dz)/(dx*dx+dz*dz))
     best=min(best,(X-dx*q)**2+(Z-dz*q)**2)
   }
   if(inside)return -1
 }
 return Math.sqrt(best)
}
export function roadRange(x,z){
 const bend=x<0?-.20*x+.00014*x*x:0
 return abs(z-(-153+.278*max(0,x-28)+bend))
}
export function relief(x,z){
 const beach=shoreAt(z)-x,bowl=curvature(x,z)
 const rawHeight=measured(x,z)
 let h=rawHeight-2.45
 // NoData never enters the sampled heights. Extrapolate a submerged shelf
 // seaward only. The undulating horizon is a separate, low-detail skirt.
 if(!Number.isFinite(h))h=tide+(beach<0?max(-9,beach*.049-.32):.39)
 const paved=1-smooth(2,17,padRange(x,z))
 h=mix(h,-.12,paved)
 const edge=min(4320+ca*x+sa*z,3328+ca*z-sa*x,6592-ca*z+sa*x)
 if(edge<240&&beach>0)h=mix(tide+.39,h,smooth(0,240,edge))
 return [h+bowl*(1-paved),beach,Number.isFinite(rawHeight)?1:0,paved]
}


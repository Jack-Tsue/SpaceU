import {inflateSync,deflateSync} from 'node:zlib'
import {axes} from '../src/axes.js'
import {tiles} from '../src/surveyData.js'
// Preserve the four ORIGINAL samples under every rendered vertex. Never
// rescale the survey. Omit samples neither of the two meshes can reference.
export function terrain(small){
 const {axis,beachGrid}=axes(small)
 const fields=tiles.map(t=>{
   const a=inflateSync(Buffer.from(t.data,'base64'))
   if(a.length!==t.nx*t.nz)throw Error('Invalid DEM')
   for(let j=0;j<a.length;j+=t.nx)for(let i=j+1;i<j+t.nx;i++)a[i]+=a[i-1]
   return a
 })
 const ca=Math.cos(.078),sa=Math.sin(.078)
 const data=[],stride=beachGrid.length
 function add(k,e,s){
   const {x0,z0,dx,nx,nz}=tiles[k],a=fields[k]
   const i=Math.floor((e-x0)/dx),j=Math.floor((s-z0)/dx),o=i+j*nx
   if(i<0||j<0||i>=nx-1||j>=nz-1||!(a[o]&&a[o+1]&&a[o+nx]&&a[o+nx+1]))data.push(0,0,0,0)
   else data.push(a[o],a[o+1]-a[o],a[o+nx]-a[o],a[o+nx+1]-a[o+nx]-a[o+1]+a[o])
 }
 for(const z of axis)for(const x of beachGrid){
   const e=ca*x+sa*z,s=ca*z-sa*x,t=Math.max(Math.abs(e),Math.abs(s))
   if(t<1023)add(0,e,s)
   if(t>=972)add(1,e,s)
 }
 const n=data.length/4,bytes=Buffer.alloc(8+n*4)
 bytes.writeUInt32LE(stride,0);bytes.writeUInt32LE(axis.length,4)
 for(let i=0;i<n;i++)for(let j=0;j<4;j++)bytes[8+n*j+i]=data[4*i+j]-(i&&j===0?data[4*i-4]:0)
 return deflateSync(bytes,{level:9})
}

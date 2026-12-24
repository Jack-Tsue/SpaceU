// Geometry from the supplied Starship Block 3 V4 and Superheavy-V3 models.
// The full and reduced engine sets share identical mounting transforms.
import * as T from 'three'
import * as upperStage from './block3data.js'
import * as superHeavy from './superheavyData.js'
const data={...upperStage,...superHeavy}
const cache=new Map()
function unpack(key){
 if(cache.has(key))return cache.get(key)
 const str=atob(data[key])
 const buf=new ArrayBuffer(str.length),bytes=new Uint8Array(buf)
 for(let j=0;j<bytes.length;j++)bytes[j]=str.charCodeAt(j)
 const view=new DataView(buf),count=view.getUint16(0,true),scale=view.getUint16(2,true)
 const g=new T.BufferGeometry(),p=new Float32Array(3*count),n=new Float32Array(3*count),c=new Float32Array(3*count),tint=new T.Color()
 for(let i=0,k=4;i<count;i++,k+=12){
   for(let j=0;j<3;j++){
     p[3*i+j]=view.getInt16(k+2*j,true)/scale
     n[3*i+j]=view.getInt8(k+6+j)/127
   }
   tint.setRGB(bytes[k+9]/255,bytes[k+10]/255,bytes[k+11]/255,T.SRGBColorSpace).toArray(c,i*3)
 }
 for(const [a,b] of Object.entries({position:p,normal:n,color:c}))g.setAttribute(a,new T.BufferAttribute(b,3))
 g.setIndex(new T.BufferAttribute(new Uint16Array(buf,4+12*count),1))
 g.computeBoundingSphere()
 cache.set(key,g)
 return g
}
const plumbing=new T.MeshStandardMaterial({name:'Block 3 • stainless steel & nickel',metalness:.68,
 roughness:.32,vertexColors:true,side:T.DoubleSide,envMapIntensity:1.38})
export function powerpacks(rocket,isShip=false){
 const banks=[]
 const d=new T.Object3D(),pi=Math.PI
 const install=(vac,rings)=>{
   const key=!isShip?'boosterSL':vac?'vac':'sea',count=rings.reduce((n,q)=>n+q[0],0)
   const pieces=new T.InstancedMesh(unpack(key+'Low'),plumbing,count)
   pieces.name=vac?'Raptor 3 • vacuum':'Raptor 3 • sea level'
   let i=0
   for(const [number,radius,phase,exit,scale,vertical] of rings){
     for(let j=0;j<number;j++){
       const angle=phase+2*pi*j/number
       d.position.set(radius*Math.sin(angle),exit,radius*Math.cos(angle))
       d.rotation.y=angle
       d.scale.set(scale,vertical,scale)
       d.updateMatrix()
       pieces.setMatrixAt(i++,d.matrix)
     }
   }
   pieces.castShadow=false;pieces.receiveShadow=true
   rocket.add(pieces);banks.push({key,pieces})
 }
 if(isShip){
   install(false,[[3,.86,0,.077,.948,1]])
   install(true,[[3,2.875,pi/3,.124,.973,.927]])
   const details=new T.Mesh(unpack('fittings'),plumbing)
   details.name='Block 3 • raceways, service panels and approach cones'
   details.castShadow=details.receiveShadow=true;rocket.add(details)
 }else{
   const shell=new T.Mesh(unpack('boosterHardware'),plumbing)
   shell.name='Super Heavy V3 • chines and service lines'
   shell.castShadow=shell.receiveShadow=true
   rocket.add(shell)
   // Preserve the visible step at the outer ring and the table clearance.
   install(false,[[3,.82,0,-66,.855,1],[10,2.19,pi/10,-66,.855,1],[20,3.628,0,-65.888,.844,1]])
 }
 let high=false
 rocket.userData.engineDetail=full=>{
   if(high===full)return
   high=full
   for(const {key,pieces} of banks){
     pieces.geometry=unpack(key+(high?'':'Low'))
     pieces.boundingSphere=null;pieces.boundingBox=null
   }
 }
}

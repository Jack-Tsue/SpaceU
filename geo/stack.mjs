/** Three scene -> binary indexed mesh bridge for Blender. Run from project root. */
import {mkdirSync,writeFileSync,openSync,writeSync,closeSync} from 'node:fs'
import * as T from 'three'
import {makeRocket} from '../src/rocket.js'
import {makeStarship} from '../src/starship.js'
import {makeSatellite} from '../src/starlink.js'
import {makeMount} from '../src/mount.js'
import {makeTower} from '../src/tower.js'
import {addHardscape} from '../src/hardscape.js'
import {addSite} from '../src/site.js'
const root=(process.env.B23_BUILD||'/tmp/shipshow')+'/'
mkdirSync(root,{recursive:true})
const rows=[],fd=openSync(root+'scene.bin','w'),files=new Map()
const R=new T.Matrix4().makeRotationZ(.69825).multiply(new T.Matrix4().makeRotationX(Math.PI/2))
R.setPosition(0,0,2.45)
function tex(map,label){
 if(!map||!map.image?.data)return null
 if(!files.has(map)){
   const file='map'+files.size
   files.set(map,[file,map.image.width,map.image.height,map.colorSpace==='srgb',label])
   writeFileSync(root+file,map.image.data)
 }
 return files.get(map)
}
function out(group,node,basis=R){
 node.updateMatrixWorld(true)
 node.traverseVisible(o=>{
   if(!o.isMesh)return
   const g=o.geometry,attrs=g.attributes
   const model=new T.Matrix4().multiplyMatrices(basis,o.matrixWorld)
   // Keep each fin centred on its bearing, X along the radial control shaft.
   let pivot=null
   if(o.userData.axis){
     const axis=o.userData.axis.clone().transformDirection(model)
     const centre=new T.Vector3().setFromMatrixPosition(model).addScaledVector(axis,4.8)
     const yaw=Math.atan2(axis.y,axis.x)
     model.premultiply(new T.Matrix4().makeRotationZ(yaw).setPosition(centre).invert())
     pivot=[...centre.toArray(),yaw]
   }
   for(const sub of (Array.isArray(o.material)?g.groups:[null])){
   const m=sub?o.material[sub.materialIndex]:o.material
   if(!m||m.transparent)continue
   const {position:p,normal:n,color:c,uv}=attrs
   // Non-indexed flap caps and rims share one source buffer. Export only the
   // part each material references so there are no unconnected copies.
   // Keep every Raptor individually selectable while sharing its high LOD.
   const mounts=o.isInstancedMesh&&o.name.startsWith('Raptor 3')?
     Array.from({length:o.count},(_,i)=>{
       const local=new T.Matrix4()
       o.getMatrixAt(i,local)
       return model.clone().multiply(local).toArray()
     }):null
   const start=sub?.start||0,U=sub?sub.count:g.index?.count||p.count,V=g.index?p.count:U,J=mounts?1:o.isInstancedMesh?o.count:1
   const P=new Float32Array(3*V*J),N=new Float32Array(3*V*J),C=new Float32Array(4*V*J),UV=new Float32Array(2*V*J),I=new Uint32Array(U*J)
   const M=new T.Matrix4(),it=new T.Matrix4(),nm=new T.Matrix3(),v=new T.Vector3(),tint=new T.Color()
   for(let i=0;i<J;i++){
     M.copy(model)
     if(mounts)M.identity()
     else if(o.isInstancedMesh){o.getMatrixAt(i,it);M.multiply(it)}
     if(o.instanceColor)o.getColorAt(i,tint);else tint.setRGB(1,1,1)
     if(m.color)tint.multiply(m.color)
     nm.getNormalMatrix(M)
     for(let k=0;k<V;k++){
       const id=i*V+k,j=g.index?k:k+start
       v.fromBufferAttribute(p,j).applyMatrix4(M).toArray(P,3*id)
       if(n)v.fromBufferAttribute(n,j).applyNormalMatrix(nm).toArray(N,3*id)
       C[4*id]=tint.r*(c?c.getX(j):1);C[4*id+1]=tint.g*(c?c.getY(j):1);C[4*id+2]=tint.b*(c?c.getZ(j):1);C[4*id+3]=1
       if(uv){UV[2*id]=uv.getX(j);UV[2*id+1]=uv.getY(j)}
     }
     for(let j=0;j<U;j++)I[i*U+j]=V*i+(g.index?g.index.getX(j+start):j)
   }
   for(const a of [P,N,C,UV,I])writeSync(fd,a)
   const name=o.name||m.name||o.parent.name||'Steelwork'
   const label=m.name||group.slice(4)
   const maps=[tex(m.map,label+' · base'),tex(m.normalMap,label+' · normal'),
     tex(m.roughnessMap,label+(m.roughnessMap===m.metalnessMap?' · roughness + metal':' · roughness')),tex(m.metalnessMap,label+' · metal'),tex(m.bumpMap,label+' · height')]
   rows.push([group,name,V*J,U*J,m.roughness??.45,m.metalness??.34,!!m.isMeshBasicMaterial,maps,pivot,m.bumpScale||0,mounts])
   }
 })
}
const tower=makeTower();tower.userData.close(0);tower.userData.park(true);out('D   Catch tower',tower)
out('E   Orbital mount',makeMount())
const b=makeRocket()
b.userData.engineDetail(true); b.position.y=80.6
out('B   Super Heavy V3  ·  3 fins',b)
const s=makeStarship();s.userData.engineDetail(true);s.rotation.y=-Math.PI/2;s.position.y=86.1;out('A   Ship 43',s)
// The separate inspection model uses its own origin and is hidden at launch.
out('C   Starlink V3  ·  single satellite',makeSatellite(),new T.Matrix4().makeRotationX(Math.PI/2))
const district=new T.Group();district.rotation.y=-.62025
addSite(district);addHardscape(district)
const first=makeTower();first.position.set(332,0,90);first.scale.y=.933
first.children.forEach(child=>{if(child.name.endsWith('stabilizer'))child.visible=false})
district.add(first)
out('F   Ground support and second tower',district)
closeSync(fd)
writeFileSync(root+'scene.json',JSON.stringify(rows))
console.log(rows.length,'meshes',rows.reduce((s,o)=>s+o[3]/3*(o[10]?.length||1),0),'triangles')

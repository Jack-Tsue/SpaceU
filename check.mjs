import assert from 'node:assert/strict'
import {step,initial,measures,lesson,modes} from './src/flight.js'
import {makeRocket} from './src/rocket.js'
import {makeStarship,HEIGHT,PIN} from './src/starship.js'
import {makeMount} from './src/mount.js'
import {makeTower} from './src/tower.js'
import * as T from 'three'
import {makeCoast} from './src/coast.js'
import {addSite} from './src/site.js'
import {addHardscape} from './src/hardscape.js'
import {unpack,relief,tide,curvature,measured,padRange,shoreAt} from './src/survey.js'
function fly(level,action,isShip=false){
 const s=initial(level,isShip)
 assert.equal(s.isShip,isShip)
 for(let i=0;!s.done&&i<4200;i++) {
   step(s,action(i))
   assert.ok(Number.isFinite(s.h+s.x+s.z+s.v+s.ax+s.az)&&s.fuel>=0&&s.power>=0&&s.power<=1)
 }
 assert.ok(s.done)
 return s
}
for(const isShip of [false,true]){
 const vehicle=isShip?'S43':'B23'
 for(const level of [0,1,2]){
   const trial=()=>fly(level,i=>lesson(level,i,isShip),isShip),s=trial(),m=modes[level]
   console.log(vehicle,m.name,s.done,s.score,s.t.toFixed(2),measures(s).error.toFixed(2),(-s.v).toFixed(2),s.fuel.toFixed(2))
   assert.equal(s.done,'caught')
   assert.equal(s.arm,1)
   assert.ok(measures(s).aligned&&Math.abs(s.v)<=m.sink)
   assert.deepEqual(s,trial())
   assert.notEqual(fly(level,i=>({}),isShip).done,'caught')
 }
 const holds=isShip?[[0,'miss'],[3.37,'caught'],[4,'miss'],[7,'tower']]:[[0,'miss'],[4,'caught'],[5,'miss'],[7,'tower']]
 for(const [hold,status] of holds){
   const s=fly(0,i=>({x:i/120<hold?1:0}),isShip)
   assert.equal(s.done,status,vehicle+' holding D for '+hold+' s')
 }
 const tilt=Object.assign(initial(1,isShip),{ax:.01,az:-.02,rx:.005,rz:.015})
 const p=measures(tilt),pin=isShip?14:30
 approx(p.px,tilt.x+pin*.01,1e-6,vehicle+' pin offset X')
 approx(p.pz,tilt.z-pin*.02,1e-6,vehicle+' pin offset Z')
 approx(p.dx,tilt.vx+pin*.005,1e-6,vehicle+' pin velocity X')
 approx(p.dz,tilt.vz+pin*.015,1e-6,vehicle+' pin velocity Z')
 // At +46 m the long booster passes the arm plane, the shorter ship clears it.
 const crossing=Object.assign(initial(1,isShip),{h:46,x:0,z:6})
 step(crossing,{})
 assert.equal(crossing.done,isShip?'':'arm')
 const tally={}
 for(let j=0;j<100;j++){
   const s=fly(j%3,i=>({x:Math.sin(j*.144+i/101),z:Math.cos(i/130+j),gas:j%3===1?Math.sin(i/40):0,fire:i>180}),isShip)
   tally[s.done]=(tally[s.done]||0)+1
 }
 console.log(vehicle,'100 varied flights',tally)
}
const tower=makeTower(),booster=makeRocket()
for(const k of [0,.5,1]){tower.userData.close(k);tower.updateMatrixWorld(true)}
const b=new T.Box3().setFromObject(booster)
assert.ok(Math.abs(b.min.y+66)<.3&&b.max.y>4.5)
console.log('Booster bounds',b.min.toArray(),b.max.toArray())

// Exercise real CPU meshes and camera projection without a DOM or a WebGL context.
function geometryStats(root){
 const checked=new Set()
 let triangles=0,draws=0
 root.traverse(o=>{
   if(!o.isMesh)return
   const g=o.geometry,p=g.getAttribute('position'),index=g.getIndex()
   const name=o.name||g.type
   assert.ok(p?.count>0&&p.itemSize===3,name+' positions')
   for(const attr of Object.values(g.attributes)){
     assert.equal(attr.count,p.count,name+' vertex count')
     if(checked.has(attr))continue
     checked.add(attr)
     assert.ok(attr.array.every(Number.isFinite),name+' invalid vertex data')
   }
   if(index&&!checked.has(index)){
     checked.add(index)
     assert.ok(index.array.every(i=>i>=0&&i<p.count),name+' invalid triangle index')
   }
   if(o.isInstancedMesh){
     assert.ok(o.count>0&&o.instanceMatrix.array.every(Number.isFinite),name+' invalid transforms')
     if(o.instanceColor)assert.ok(o.instanceColor.array.every(Number.isFinite),name+' invalid colors')
   }
   const count=index?.count??p.count
   assert.equal(count%3,0,name+' incomplete triangle')
   triangles+=count/3*(o.isInstancedMesh?o.count:1)
   draws++
 })
 assert.ok(triangles>0,'empty mesh')
 return {triangles,draws}
}
const down=new T.Vector3(0,-1,0)
function surfacePoint(root,x,z){
 const hit=new T.Raycaster(new T.Vector3(x,250,z),down).intersectObject(root,true)[0]
 assert.ok(hit,'no surface at '+x+','+z+' on '+root.name)
 return hit.point
}
const site=new T.Scene(),district=new T.Group()
district.rotation.y=-.62025
site.add(district,tower)
const works=addSite(district),first=makeTower()
first.position.set(358-26,0,90)
first.scale.y=.933
district.add(first)
site.updateMatrixWorld(true)
geometryStats(booster);geometryStats(site)
const V=(...p)=>new T.Vector3(...p)
const loc=p=>district.worldToLocal(p.clone())
const near=tower.localToWorld(V(26,0,0)),far=first.localToWorld(V(26,0,0))
function approx(value,expected,tolerance,name){
 assert.ok(Math.abs(value-expected)<=tolerance,name+': '+value+' vs '+expected)
}
// Sample the actual meshes, including the individual nozzles under the stand.
const up=V(0,1,0),mount=makeMount(),ship=makeStarship()
const bounds=o=>new T.Box3().setFromObject(o,true)
const stand=80.6
mount.updateMatrixWorld(true)
const mb=bounds(mount)
approx(mb.min.y,-.12,.25,'mount feet')
approx(mb.max.y,17.2,.1,'mount clamps')
console.log('Launch table',geometryStats(mount))
function engineRing(objects,n,r,phase,y){
 return Array.from({length:n},(_,i)=>{
   const a=phase+2*Math.PI*i/n
   const hit=new T.Raycaster(V(r*Math.sin(a)+.05,y,r*Math.cos(a)),up).intersectObjects(objects,true)[0]
   assert.ok(hit,'missing nozzle '+i+' in ring of '+n)
   return hit
 })
}
{
 const unit=booster,count=3
 const fins=unit.children.filter(o=>o.userData.axis)
 assert.equal(unit.userData.finCount,count)
 assert.equal(fins.length,count)
 const axes=fins.map(f=>f.userData.axis)
 for(const [i,axis] of axes.entries()){
   approx(axis.length(),1,1e-6,'fin axis length')
   const center=bounds(fins[i]).getCenter(V()).setY(0)
   assert.ok(center.length()>7&&center.normalize().dot(axis)>.99,'fin placement')
   for(let k=0;k<i;k++)assert.ok(axis.dot(axes[k])<.001,'overlapping fins')
 }
 for(const angle of [0,Math.PI,-Math.PI/2]){
   const expected=V(Math.sin(angle),0,Math.cos(angle))
   assert.ok(axes.some(axis=>axis.distanceTo(expected)<1e-6),'missing V3 fin at '+angle)
 }
 unit.userData.setFins(.16,-.09)
 for(const f of fins){
   const axis=f.userData.axis
   assert.ok(Math.abs(f.quaternion.w)<.99999,'fin did not actuate')
   approx(axis.clone().applyQuaternion(f.quaternion).distanceTo(axis),0,1e-6,'fin hinge')
 }
 unit.userData.setFins()
 for(const f of fins)approx(f.quaternion.w,1,1e-6,'fin return')
 for(const z of [-4.75,4.75]){
   const hit=new T.Raycaster(V(.05,-1.5,z),up).intersectObjects(fins,true)[0]
   assert.ok(hit,'V3 grid shoe missing over rail')
   approx(hit.point.y,0,.012,'V3 fin contact plane')
 }
 const pins=unit.getObjectByName('Interstage coupling actuators')
 const height=pins.position.y
 unit.userData.retract(1)
 assert.ok(pins.position.y<height-.2)
 unit.userData.retract(0);approx(pins.position.y,height,.001,'interstage reset')
 unit.position.y=stand
 unit.updateMatrixWorld(true)
 approx(bounds(unit).min.y,14.6,.02,'engine exit height')
 const array=[unit,mount]
 const bells=[...engineRing(array,3,.82,0,7),...engineRing(array,10,2.19,Math.PI/10,7),...engineRing(array,20,3.628,0,7)]
 assert.equal(bells.length,33)
 for(const hit of bells){
   assert.equal(hit.object.name,'Raptor 3 • sea level','launch table blocking engine view')
   approx(hit.point.y,hit.instanceId>=13?16.105:15.994,.025,'Superheavy-V3 nozzle throat')
 }
 console.log(unit.name,geometryStats(unit),count,'grid fins, 33 clear nozzles')
 unit.position.y=0
 unit.updateMatrixWorld(true)
}
for(const [root,name,n,faces] of [[booster,'sea level',33,20115],[ship,'sea level',3,20142],[ship,'vacuum',3,21130]]){
 const bank=root.getObjectByName('Raptor 3 • '+name)
 assert.equal(bank.count,n)
 const low=bank.geometry
 const poses=bank.instanceMatrix.array.slice()
 root.userData.engineDetail(true)
 assert.equal(bank.geometry.index.count,faces*3)
 assert.ok(bank.geometry.index.count>low.index.count*3)
 assert.deepEqual(bank.instanceMatrix.array,poses)
 root.userData.engineDetail(false)
 assert.equal(bank.geometry,low)
}
assert.ok(ship.getObjectByName('Block 3 • raceways, service panels and approach cones'))
const sb=bounds(ship)
approx(sb.min.y,0,.01,'ship skirt')
approx(sb.max.y,HEIGHT,.1,'ship nose')
approx(b.max.y-b.min.y+sb.max.y,123.6,.45,'visible stacked height')
assert.ok(sb.max.x>8&&sb.min.x< -8,'missing aft flaps')
const tiles=ship.getObjectByName('Windward · ceramic tiles')
assert.ok(ship.userData.tileCount>10000&&tiles.geometry.index.count===ship.userData.tileCount*18,'heat shield')
const pivots=['Fore L','Fore R','Aft L','Aft R'].map(n=>ship.getObjectByName(n))
const rest=pivots.map(p=>p.rotation.y)
ship.userData.setFlaps(.04,.02,.76)
pivots.forEach((p,i)=>assert.ok(Math.abs(p.rotation.y-rest[i])>.15&&Math.abs(p.rotation.y)<=1.42,'flap stow'))
assert.ok(bounds(ship).max.x<sb.max.x-.5,'flaps must fold for catch')
ship.userData.setFlaps()
pivots.forEach((p,i)=>approx(p.rotation.y,rest[i],1e-6,'flap return'))
ship.updateMatrixWorld(true)
assert.equal(ship.userData.engines,6)
for(const hit of engineRing([ship],3,.86,0,-5))approx(hit.point.y,1.09,.035,'ship sea-level bell')
for(const hit of engineRing([ship],3,2.875,Math.PI/3,-5))approx(hit.point.y,2.62,.035,'ship vacuum bell')
ship.rotation.y=-Math.PI*.5
ship.position.y=100-PIN
ship.userData.setFlaps(0,0,.76)
ship.updateMatrixWorld(true)
for(const side of [-1,1]){
 const cap=ship.getObjectByName('Catch fairing '+side)
 assert.ok(cap,'Missing heat-shielded catch point')
 const ext=new T.Box3().setFromObject(cap)
 assert.ok(Math.abs(ext.getCenter(V()).z)>4.5&&Math.max(Math.abs(ext.min.z),Math.abs(ext.max.z))<5.04,'catch point too long')
}
for(const z of [-4.75,4.75]){
 const hit=new T.Raycaster(V(.1,98,z),up).intersectObject(ship,true)[0]
 assert.ok(hit,'missing ship catch pin')
 approx(hit.point.y,100,.01,'pin underside and arm plane')
}
console.log(ship.name,geometryStats(ship),ship.userData.tileCount,'tiles, four flaps, six engines')
assert.ok(loc(near).distanceTo(V(21,0,-15))<.5&&loc(far).distanceTo(V(358,0,90))<.01,'tower registration')
approx(near.distanceTo(far),353,2,'tower spacing')
for(const t of [tower,first]){
 const box=new T.Box3().setFromObject(t)
 assert.ok(box.max.y>135&&box.max.y<165,'tower height')
 approx(box.min.y,-.12,.15,'tower footing')
}
works.traverse(o=>{
 if(!o.isInstancedMesh)return
 const m=new T.Matrix4()
 for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,m)
   const {x,z}=loc(V().setFromMatrixPosition(m).applyMatrix4(o.matrixWorld))
   assert.ok(padRange(x,z)<=2,'facility off graded site at '+x+','+z)
 }
})
const tank=district.localToWorld(V(243,0,-3))
assert.ok(surfacePoint(works,tank.x,tank.z).y>5,'missing tank farm')
console.log('Launch site',geometryStats(works),'tower spacing (m)',near.distanceTo(far).toFixed(1))

// Check DEM decoding, resolution transition, and land/ocean NoData handling.
await unpack()
const level=(x,z)=>tide+curvature(x,z)
for(const x of [-5000,2200]){
 const [height,beach,covered]=relief(x,0)
 assert.ok(Number.isNaN(measured(x,0))&&covered===0&&Number.isFinite(height),'DEM NoData')
 assert.equal(height>level(x,0),beach>0,'inland and offshore fallbacks')
}
for(const [x,z] of [[-970,150],[-996,200],[0,975],[-1600,0],[300,-400],[720,0]]){
 const [height,,covered,graded]=relief(x,z)
 assert.ok(covered===1&&graded===0&&Number.isFinite(measured(x,z)),'DEM coverage')
 approx(height,measured(x,z)-2.45+curvature(x,z),.001,'measured relief datum')
}
const stations=[-900,-300,0,300,700],shore=stations.map(shoreAt)
assert.ok(shore.every(x=>x>720&&x<870)&&Math.max(...shore)-Math.min(...shore)>10,'survey shoreline shape')
console.log('Shoreline east (m)',shore.map(x=>x.toFixed(1)))

// Translate at fixed heading down the line of the two towers.
function parallax(dune){
 const cam=new T.PerspectiveCamera(40,16/9,1.4,52000)
 const axis=far.clone().sub(near).normalize(),right=axis.clone().cross(cam.up)
 const points=[near.clone().setY(80),far.clone().setY(80),district.localToWorld(dune.clone())]
 function project(offset){
   cam.position.copy(points[0]).addScaledVector(axis,-180).addScaledVector(right,offset)
   cam.lookAt(cam.position.clone().add(axis))
   cam.updateMatrixWorld(true)
   return points.map(p=>{
     const ndc=p.clone().project(cam)
     assert.ok(ndc.toArray().every(k=>Math.abs(k)<1),'parallax reference outside frustum')
     return ndc.x
   })
 }
 const before=project(-14),after=project(14)
 const shift=before.map((v,i)=>(v-after[i])*960)
 assert.ok(shift[0]>2.5*shift[1]&&shift[1]>1.5*shift[2]&&shift[2]>1,'incorrect depth ordering')
 return shift.map(x=>x.toFixed(1))
}
async function checkCoast(small){
 const scene=new T.Scene()
 const {ground,ocean,update}=await makeCoast(scene,V(.845,.285,-.454).normalize(),new T.Color(.95,.69,.47),small)
 scene.updateMatrixWorld(true)
 const stats=geometryStats(scene)
 const cam=new T.PerspectiveCamera()
 cam.position.set(26,80,90)
 update(1.5,cam)
 const spectrum=ocean.material.uniforms.spectrum.value
 assert.equal(spectrum.image.data.length,256*256*4)
 assert.equal(spectrum.generateMipmaps,true)
 assert.equal(ocean.material.uniforms.uSeconds.value,1.5)
 assert.equal(ground.material.uniforms.uSeconds.value,1.5)
 assert.ok(ground.geometry.userData.columns>ground.geometry.userData.rows,'missing cross-shore subdivision')
 const paths=ground.geometry.getAttribute('lightPath')
 assert.ok(paths.normalized&&paths.count===ground.geometry.getAttribute('position').count)
 const yard=new T.Group()
 addHardscape(yard,small)
 assert.ok(geometryStats(yard).triangles>10000)
 for(const mesh of ['Apron / cut concrete pours','Apron / trench drains','Sea wall / cap and battered footing']){
   const part=yard.getObjectByName(mesh)
   assert.ok(part?.isMesh)
   assert.ok(part.geometry.getAttribute('position').array.every(Number.isFinite))
 }
 const land=(x,z)=>surfacePoint(ground,x,z)
 const water=(x,z)=>{
   const y=surfacePoint(ocean,x,z).y
   approx(y,level(x,z),.02,'curved mean water surface')
   return y
 }
 for(const [x,z] of [[0,0],[21,-15],[358,90],[243,-3],[84,-186],[6,-116]]){
   assert.ok(padRange(x,z)<0&&relief(x,z)[3]===1,'ungraded facility')
   approx(land(x,z).y,-.12,.01,'launch site grade')
 }
 // Check the actual water and shoreline triangles rather than just CPU samples.
 assert.equal(new T.Raycaster(V(21,20,-15),down).intersectObject(ocean).length,0,'wet pad')
 const inlet=water(300,-400)-land(300,-400).y
 assert.ok(inlet>.02&&inlet<.5,'northern tidal inlet')
 assert.ok(land(0,-400).y>level(0,-400),'raised tidal bank')
 let distant
 for(let i=0;i<shore.length;i++){
   const x=shore[i],z=stations[i]
   const dune=land(x-50,z),beach=land(x-15,z),shelf=land(x+35,z)
   const sea=water(x+35,z)
   assert.ok(dune.y>beach.y+.4&&beach.y>sea&&shelf.y<sea,'dune, beach and surf at '+z)
   const cross=land(x+6,z)
   const shoreWater=water(x+6,z)
   assert.ok(cross.y<shoreWater&&cross.y>shoreWater-.55,'unblended swash')
   distant=dune
 }
 assert.ok(water(2200,0)-land(2200,0).y>3,'seaward continuation')
 console.log(small?'Compact coast':'Full coast',stats,'tidal depth (m)',inlet.toFixed(3),'parallax (px)',parallax(distant))
 return stats.triangles
}
assert.ok(await checkCoast(true)<await checkCoast(false),'compact mode should reduce coastal geometry')

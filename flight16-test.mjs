import assert from 'node:assert/strict'
import * as T from 'three'
import {makeSatellite,payload,total,countAt,duration,clearAt} from './src/starlink.js'
import {engineState,b23LandingOrder} from './src/engineState.js'
import {missionTime,timecode,events,coastReadout} from './src/clock.js'
import {advance,create,autopilot,dt} from './src/missions.js'
for(const n of [12,5,3]){
 const active=b23LandingOrder.slice(0,n)
 assert.equal(new Set(active).size,n)
 assert.equal(active.filter(k=>k<3).length,2)
 assert.ok(active.every(k=>k>=0&&k<13))
}
const sample=makeSatellite(),extent=new T.Box3().setFromObject(sample).getSize(new T.Vector3())
assert.ok(extent.y<.5 && extent.x<7.1 && extent.z>3.8)
const envelope=new T.Box3().setFromObject(sample)
assert.ok(envelope.min.y>-.264 && envelope.max.y<.2905 && extent.x<2*3.50 && extent.y<.49)
assert.equal(sample.children.length,5)
const ship=new T.Group(),deploy=payload(ship)
const train=ship.getObjectByName('Starlink V3 · 24 flight units')
assert.equal(train.children.length,24)
assert.equal(total,24)
assert.ok(Math.abs(coastReadout(2368).speed*3.6-26367)<15)
const clearTimes=[]
let previous=0
for(let i=0;i<=Math.ceil(duration/dt);i++){
 const t=i*dt, frame=deploy(true,t)
 const present=train.children.filter(body=>body.visible)
 for(let j=1;j<present.length;j++){
   const a=present[j-1],b=present[j]
   if(b.position.z-a.position.z<=extent.z){
     assert.ok(b.position.y-a.position.y>extent.y,'Vertical collision in magazine')
   }
 }
 for(const sat of present)if(-sat.position.z>0&&-sat.position.z<clearAt){
    assert.ok(sat.position.y===0&&sat.quaternion.w===1,'Early attitude or feed change')
 }
 const clear=train.children.filter(x=>x.visible && -x.position.z>=clearAt)
 assert.equal(countAt(t),clear.length)
 assert.equal(frame.count,clear.length)
 if(frame.count>previous){
   assert.equal(frame.count,previous+1)
   clearTimes.push(t)
 }
 for(let j=0;j<clear.length;j++){
   assert.equal(clear[j],train.children[j])
   if(j)assert.ok(clear[j].position.z>clear[j-1].position.z+8.7,'Overlapping spacecraft')
 }
 previous=frame.count
}
assert.equal(previous,24)
const sampleAt=t=>{
 const state=deploy(true,t)
 return [state.count,...train.children.filter(o=>o.visible).map(o=>[...o.position.toArray(),...o.quaternion.toArray()])]
}
const midway=sampleAt(7.85)
sampleAt(duration)
deploy(false,-1)
assert.equal(train.visible,false)
assert.equal(sampleAt(0)[0],0)
assert.deepEqual(sampleAt(7.85),midway)
console.log('Starlink V3 folded geometry',extent.toArray().map(n=>n.toFixed(3)))
console.log('24 independent clearances, seconds',clearTimes.map(t=>t.toFixed(3)).join(' '))
for(let i=1;i<events.length;i++)assert.ok(events[i][0]>events[i-1][0])
for(let level=0;level<3;level++){
 let current=0
 for(let stage=1;stage<=8;stage++){
  const s=create(stage,level,95)
  const states=[]
  while(!s.done){
   advance(s,autopilot(s))
   const state=engineState(s)
   const signature=state.booster+'+'+state.ship
   if(states.at(-1)!==signature)states.push(signature)
   if(stage===8&&s.flip&&s.rot<Math.PI*.5-.001)assert.equal(state.ship,3,'flip must be powered')
   if(stage===5&&s.eventT>=0)assert.ok(!state.ship&&s.h>=264000&&s.h<=275000,'coast to deploy')
   const stamp=missionTime(s)
   if(stage===5&&Math.floor(stamp)===2368)assert.equal(countAt(s.t-s.eventT),2)
   if(stage===2&&s.eventT<0&&Math.abs(stamp-102)<.04)assert.ok(Math.abs(s.h-27200)<100&&Math.abs(s.v*3.6-3569)<10)
   assert.ok(stamp>=current-.01,'Backward T+ in mission '+stage+' at '+s.t+' '+current+' to '+stamp)
   current=stamp
   if(s.eventT>=0 && stage===5)assert.ok(s.t-s.eventT>=duration||!s.done)
  }
  assert.equal(s.done,'win')
  if(stage===2)assert.deepEqual(states,['33+0','3+0','3+6'])
  if(stage===3)assert.deepEqual(states,['3+0','13+0','0+0'])
  if(stage===4)assert.deepEqual(states.slice(-4),['12+0','5+0','3+0','0+0'])
  if(stage===5)assert.deepEqual(states,['0+1','0+0'])
  if(stage===8)assert.deepEqual(states.slice(-4),['0+3','0+2','0+1','0+0'])
  if(stage===4)assert.equal(timecode(current),'00:06:29')
  if(stage===5)assert.equal(timecode(current),'01:15:10')
  if(stage===8)assert.equal(timecode(current),'22:32:09')
 }
}
console.log('PASS • Flight 16 mission clock, physical clearance, reset and rewind')

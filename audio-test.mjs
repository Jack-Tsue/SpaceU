// Run the live director and simulation. Only device output is substituted.
// Identify starts by matching buffers against the actual procedural bank.
import assert from 'node:assert/strict'
import {create,advance,autopilot,dt} from './src/missions.js'
import {createSound,mixLevels} from './src/audio.js'
import {pressure} from './src/foley.js'
import {countAt} from './src/starlink.js'

const names='core jet air plasma drive ignition shock vent claw servo deploy impact switch tick scan alarm lock stamp shutter'.split(' ')
const bank=new Map(names.map(id=>{
 const {rate,pcm,loop}=pressure(id)
 assert.ok(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<=1)&&pcm.some(x=>Math.abs(x)>.1),id)
 if(!loop){assert.ok(pcm[0]===0&&pcm.at(-1)===0,id)}
 return [pcm.length,{rate,pcm,id,loop}]
}))
const connections={connect(x){return x},disconnect(){}}
const param=()=>({value:1,cancelScheduledValues(){},setTargetAtTime(x,t,tau){
 assert.ok(Number.isFinite(x)&&t>=0&&tau>0)
 this.value=x
}})
const sounds=[],storage=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
 getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)
}})
let ctx,opens=0
class Device {
 state='suspended';currentTime=0;destination={}
 constructor(){opens++;ctx=this}
 async resume(){this.state='running'}
 async close(){this.state='closed'}
 createGain(){return {...connections,gain:param()}}
 createStereoPanner(){return {...connections,pan:param()}}
 createDynamicsCompressor(){return {...connections,threshold:param(),ratio:param(),attack:param(),release:param(),knee:param()}}
 createBuffer(channels,n,rate){
   assert.equal(channels,1)
   const ref=bank.get(n)
   assert.equal(rate,ref.rate)
   const pcm=new Float32Array(n)
   return {getChannelData:()=>pcm,pcm,ref}
 }
 createBufferSource(){
   return {...connections,playbackRate:param(),start(time){
     const {ref,pcm}=this.buffer
     assert.deepEqual(pcm,ref.pcm)
     assert.equal(this.loop,ref.loop)
     assert.ok(this.playbackRate.value>0&&time>=0)
     this.id=ref.id
     sounds.push(this)
   },stop(time){assert.ok(time>=0);this.stopped=true;this.onended?.()}}
 }
}
const m={screen:'home',lang:'zh',touch:true,age:0,view:0}
const a=createSound(m,Device)
const count=name=>sounds.filter(v=>v.id===name).length
function screen(next){
 a.enter(next,m.screen)
 m.screen=next;m.age=0
}
function step(delta=1/24){
 ctx.currentTime+=delta;m.age+=delta
 a.update()
 assert.equal(m.audioUnavailable,false,'Unexpected audio fallback')
}
function stopped(){assert.ok(sounds.every(v=>!v.loop||v.stopped),'Loop leaked across transition')}

a.update()
assert.equal(opens,0,'Autoplay without a gesture')
a.action('start')
assert.equal(count('tick'),1)
assert.equal(ctx.state,'running')
ctx.state='interrupted'
a.unlock()
assert.equal(ctx.state,'running')
assert.equal(opens,1)
for(let level=0;level<3;level++)for(let n=1;n<=8;n++){
 sounds.length=0
 const s=m.s=create(n,level)
 m.lang=level?'en':'zh'
 screen('play')
 while(!s.done&&s.t<45){
   // Include mobile frame grouping and accelerated deployment.
   const ticks=(level===2?12:5)*(level&&n===5&&s.eventT>=0?3:1)
   for(let j=0;j<ticks&&!s.done;j++)advance(s,m.input=autopilot(s))
   if(s.done)screen('post')
   step((level===2?12:5)*dt)
   if(n===5&&s.eventT>=0)assert.equal(count('deploy'),countAt(s.t-s.eventT))
 }
 assert.equal(s.done,'win')
 const cue=['','ignition','shock','ignition','claw','servo','shock','vent','claw'][n]
 assert.equal(count(cue),n===5?2:1,'stage '+n+' '+cue)
 assert.equal(count('deploy'),n===5?24:0)
 if(n===6||n===7)assert.equal(count('core'),0)
 else assert.ok(count('core')&&count('jet'))
 if(n===6)assert.equal(count('plasma'),1)
 const end=sounds.length
 for(let i=0;i<10;i++)step()
 assert.equal(sounds.length,end,'Repeated terminal event')
 stopped()
 m.outcome={won:true,newBadges:['test']}
 screen('result')
 const stars=count('tick'),badges=count('lock')
 for(let i=0;i<28;i++)step()
 assert.equal(count('tick')-stars,s.stars)
 assert.equal(count('lock')-badges,1)
 screen('card')
 assert.equal(sounds.at(-1).id,'stamp')
}
assert.equal(opens,1)
sounds.length=0
m.s=create(1,0)
m.input={}
screen('play');step()
const high=mixLevels(m.s),low=mixLevels({...m.s,power:.24})
assert.ok(high.core[0]>low.core[0]&&high.jet[1]>low.jet[1])
screen('pause');step();stopped()
screen('play');step()
assert.equal(count('ignition'),1)
a.toggle();stopped()
const saved={}
createSound(saved,Device).unlock()
assert.ok(saved.muted)
a.action('view');step()
assert.equal(opens,1)
assert.equal(count('core'),2)
a.toggle();step()
assert.equal(count('core'),3)
a.background(true);stopped()
const silent=sounds.length
a.action('photo');step()
assert.equal(sounds.length,silent)
a.background(false);step()
assert.equal(count('core'),4)
assert.equal(count('ignition'),1)
m.s.done='tower';screen('post');step();step()
assert.equal(count('impact'),1)
a.background(true);a.background(false);step()
assert.equal(count('impact'),1,'Impact repeated on focus')
stopped()
m.outcome={won:true,newBadges:['new']};m.s.stars=3
screen('result')
const pastStars=count('tick')
a.toggle();step(1.6);a.toggle();step()
assert.equal(count('tick'),pastStars,'Stars backfilled after unmute')
m.s={...create(5,0),eventT:0,t:5.7}
screen('replay');step()
assert.equal(count('deploy'),0,'Replay must not backfill satellites')
m.s.t+=.52;step()
assert.equal(count('deploy'),countAt(m.s.t)-countAt(5.7))
m.inspection={hold:false,t:0};m.preset=11
screen('explore');step()
m.inspection.t=.39;step();m.inspection.hold=true;step()
stopped()
const seen=count('deploy')
m.inspection.t=2.7;step()
assert.equal(count('deploy'),seen,'Frozen tour emitted cues')
m.inspection.hold=false;step()
assert.equal(count('deploy'),seen)
m.s={...create(2,0),eventT:14,t:14}
screen('demo');step();step()
assert.equal(count('shock'),1,'Direct separation preview')
screen('home');stopped()
for(const C of [null,class {constructor(){throw Error('blocked')}}]){
 const fallback={screen:'home'}
 const silent=createSound(fallback,C)
 silent.action('start');silent.toggle();silent.enter('play','brief');silent.update()
 assert.ok(fallback.audioUnavailable)
}
// Older mobile implementations may have only a prefixed context and no panner.
globalThis.webkitAudioContext=class extends Device {createStereoPanner=undefined}
const mobile={touch:true,screen:'play',s:create(1,0)}
const webkit=createSound(mobile)
webkit.unlock();webkit.update()
assert.ok(!mobile.audioUnavailable&&sounds.some(v=>v.loop&&!v.stopped))
webkit.silence();stopped()
delete globalThis.webkitAudioContext
console.log('Audio passed · 8 stages × 3 modes · 24 payloads · pause / replay / mute / interruptions / fallback')

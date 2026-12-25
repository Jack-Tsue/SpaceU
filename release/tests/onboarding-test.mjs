import assert from 'node:assert/strict'
import {create, advance, autopilot, dt} from '../../.tap-next/stage/missions.js'
import {firstFlight, launchWindow, launchHint} from '../../.tap-next/stage/onboarding.js'
import {createControls} from '../../.tap-next/stage/controls.js'

const demo=create(1,0)
const port={left:30,q:2,width:400}
function open(state,opts={}){
 const s={...state},m={s,screen:'demo',stage:s.stage,port,...opts},c=firstFlight(m)
 c.board(s);m.screen='play'
 return {m,c,s}
}
function fly(state,{kick=0,period=0,hold=19,delay=0,wrong=false}={}){
 const {m,c,s}=open(state)
 const cues=[]
 let x=kick
 for(let tick=0;!s.done&&tick<2400;tick++){
   cues.push(m.lesson.dir)
   if(period&&!(tick%period))x=(cues[tick-delay]||0)*(wrong?-1:1)
   if(tick%(period||2400)===hold)x=0
   const u={x},effective=c.assist(s,u)
   if(x||tick>=launchWindow/dt)assert.equal(effective,u)
   else assert.ok(Math.abs(effective.x)<=.52)
   assert.equal(u.x,x)
   advance(s,effective)
 }
 assert.ok(s.done)
 return s
}
const timings=[],guided=[],late=[],idle=[]
const end=Math.round(11.9/dt)
for(let i=0;i<=end;i++){
 const t=i*dt
 assert.ok(Math.abs(t-demo.t)<1e-8)
 const coast=fly(demo)
 assert.notEqual(coast.done,'win','idle '+t)
 idle.push(coast.t)
 if(i%6===0){
   timings.push(t)
   assert.notEqual(fly(demo,{kick:1}).done,'win','right '+t)
   assert.notEqual(fly(demo,{kick:1,hold:2400}).done,'win','hold right '+t)
   assert.notEqual(fly(demo,{period:48,wrong:true}).done,'win','wrong '+t)
   const byCue=fly(demo,{period:48,delay:40})
   assert.equal(byCue.done,'win','tap '+t)
   guided.push(byCue.score)
   assert.equal(fly(demo,{period:72,hold:72,delay:36}).done,'win','drag '+t)
   assert.equal(fly(demo,{period:30,hold:8,delay:45}).done,'win','keyboard '+t)
   if(t>=9){
     late.push(t)
     assert.equal(fly(demo,{kick:-1}).done,'win','left '+t)
   }
 }
 if(i!==end)advance(demo,demo.t>10.5?{}:autopilot(demo))
}
const unassisted=create(1,0)
while(!unassisted.done)advance(unassisted)
assert.equal(unassisted.done,'tower')
assert.ok(idle[0]>14)
console.log({timings:timings.length,late:late.length,allIdleLosses:idle.length,oldFailure:unassisted.t,newFailure:idle[0],guidedRange:[Math.min(...guided),Math.max(...guided)]})

// Pause, background and save restore preserve time in the seat. Retry is
// fresh. Prior wins, practice, playback and harder modes receive no thrust.
const {s,m,c}=open(demo),raw={x:0}
const t=s.t
assert.equal(m.lesson.start,t)
s.t+=2.2
m.screen='pause';c.board(s)
assert.equal(m.lesson.start,t)
assert.equal(c.assist(s,raw),raw)
m.screen='play';c.board(s)
const resumed=open(s)
assert.equal(resumed.m.lesson.start,t)
assert.equal(open({...s,assistStart:0}).m.lesson.start,0)
const fresh=create(1,0)
c.board(fresh)
assert.equal(m.lesson.start,0)
for(const screen of ['replay','demo','post','pause','result']){
 m.screen=screen
 assert.equal(c.assist(fresh,raw),raw)
}
m.screen='play';fresh.x=4
const force=age=>{fresh.t=age;return c.assist(fresh,raw).x}
assert.ok(force(1)<force(4)&&force(4)<force(4.8)&&force(4.8)<0)
assert.ok(m.lesson.x>m.lesson.zone&&m.lesson.x<=1&&m.lesson.dir===-1)
fresh.x=-18;force(4.8)
assert.ok(m.lesson.x < -m.lesson.zone&&m.lesson.x>=-1&&m.lesson.dir===1)
fresh.x=4
assert.ok(Math.abs(force(4.999))<.00001)
assert.equal(force(5),0)
for(const [state,opt] of [[create(1,1)],[create(1,2)],[create(2,0)],[fresh,{practice:true}],[fresh,{log:{runs:[{stages:[{stars:1}]}]}}]]){
 const {s,m,c}=open(state,opt)
 assert.equal(m.lesson,null)
 assert.equal(c.assist(s,raw),raw)
}
const en=(_,v)=>v,zh=v=>v
const cue=(age,dir,t,touch)=>launchHint({t:age},{start:0,dir},raw,t,touch)
assert.equal(cue(0,0,zh,true).detail,'')
assert.match(cue(2,-1,zh,true).prompt,/左侧/)
assert.match(cue(2,1,zh,true).prompt,/右侧/)
assert.match(cue(4.999,-1,en,true).prompt,/Tap left/)
assert.match(cue(5,1,en,false).prompt,/Tap D/)
assert.equal(cue(5,0,zh,true).detail,'')
assert.doesNotMatch(cue(6.5,0,en,true).detail,/Assist/)

// Exercise the actual touch and keyboard handlers, including an offset
// safe area, stale impulse cancellation, and secondary pointer rejection.
const model={...m,s:fresh,screen:'play'},ctrl=createControls(model)
ctrl.board(fresh)
const handlers={},el={dataset:{screen:'play'},addEventListener(name,fn){handlers[name]=fn}}
ctrl.bind(el);ctrl.position(el,{id:'stick',radius:40,dual:false,w:200,h:100},1)
function emit(type,x,pointerId=1){
 handlers[type]({type,currentTarget:el,preventDefault(){},button:0,pointerId,clientX:x,clientY:50})
}
emit('pointerdown',250);emit('pointermove',253.9);emit('pointerup',253.9)
assert.equal(model.steered,false)
for(let i=0;i<44;i++)assert.equal(ctrl.read().x,-1)
assert.equal(ctrl.read().x,0)
ctrl.kick(261)
assert.equal(ctrl.read().x,1)
ctrl.kick(100)
assert.equal(ctrl.read().x,-1)
emit('pointerdown',100);emit('pointermove',140)
emit('pointerdown',130,2);emit('pointermove',80,2)
assert.equal(ctrl.read().x,1)
assert.equal(model.steered,true)
emit('pointermove',80)
const half=ctrl.read().x
assert.ok(half<0&&half>-1)
emit('pointerup',80)
assert.equal(ctrl.read().x,0)
emit('pointerdown',150);emit('pointercancel',150)
assert.equal(ctrl.read().x,0)
for(const type of ['contextmenu','selectstart','dragstart']){
 let blocked=false;handlers[type]({preventDefault(){blocked=true}})
 assert.ok(blocked)
}
const clock=globalThis.performance
let ms=0;globalThis.performance={now:()=>ms}
emit('pointerdown',120);ms+=1800;emit('pointerup',121)
assert.equal(ctrl.read().x,0,'Long contact must not generate a tap on release')
for(const event of ['pointerup','pointercancel','lostpointercapture']){
 emit('pointerdown',120);ms+=1700;emit('pointermove',970)
 assert.equal(ctrl.read().x,1)
 emit(event,970);assert.equal(ctrl.read().x,0)
 assert.ok(!model.pad.active)
}
globalThis.performance=clock
ctrl.kick(100);ctrl.reset()
assert.equal(ctrl.read().x,0)
ctrl.kick(80)
ctrl.keyDown('ArrowRight');assert.equal(ctrl.read().x,1);ctrl.keyUp('ArrowRight')
assert.equal(ctrl.read().x,0)
console.log('PASS — first launch, handoff, guided and reverse inputs, restore, replay, difficulty, bilingual HUD, tap and drag')

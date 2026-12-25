// TapTap Play integration. Render and canvas outputs are stubs, while the
// host bridge, action routing, controllers and 120 Hz simulation are real.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createLevels} from '../../.tap-next/stage/levels.js'
const noop=()=>{}
const events=o=>{
 const handlers={}
 o.addEventListener=(name,fn)=>(handlers[name]??=[]).push(fn)
 o.fire=(name,ev={})=>handlers[name]?.forEach(fn=>fn({type:name,target:o,preventDefault:noop,...ev}))
 return o
}
const scene=events({setAttribute:noop})
const ids={scene,layer:{style:{},dataset:{},setAttribute:noop},overlay:{getContext:()=>({setTransform:noop,clearRect:noop,scale:noop})},
  pilot:events({blur:noop}),live:{},notice:{},boot:{}}
const messages=[]
const parent={postMessage(msg,target){assert.equal(target,'*');assert.equal(msg.__g,1);messages.push(msg)}}
const doc=events({hidden:false,getElementById:id=>ids[id]||null,documentElement:{},body:{dataset:{}}})
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{maxTouchPoints:1,language:'zh'}})
let next,time=0
Object.assign(globalThis,{document:doc,window:events(globalThis),parent,setInterval:noop,
  innerWidth:393,innerHeight:852,devicePixelRatio:3,requestAnimationFrame:f=>next=f})
const log=()=>messages.filter(m=>m.type==='level'),rounds=()=>messages.filter(m=>m.type==='round')
const actions=()=>log().map(m=>m.action)
const host=(type,data={})=>window.fire('message',{source:parent,data:{__h:1,type,...data}})
const run=(on,visit='standalone')=>host('run',{on,visit})
const key=(type,code)=>window.fire(type,{code})
const tap=()=>host('input',{ev:{type:'tap',x:.26,y:.6}})
const visible=v=>{doc.hidden=!v;doc.fire('visibilitychange')}
function frames(n=1,sec=1/120){
 for(let j=0;j<n;j++){const f=next;next=null;time+=1000*sec;f?.(time)}
}
const state={embedded:true,human:false,running:true,ready:true,visit:'A'}
const tracker=createLevels(state,(type,v)=>{assert.equal(type,'level');test.push(v)})
const test=[]
const model={screen:'play',level:0,stage:1,log:{runs:Array.from({length:3},()=>({stages:Array.from({length:8},()=>({stars:0}))}))}}
tracker.begin(model)
state.human=true
for(const k of ['embedded','ready','running','visit']){
 const orig=state[k];state[k]=false;tracker.begin(model);state[k]=orig
}
doc.hidden=true;tracker.begin(model);doc.hidden=false
for(const k of ['practice','attract']){model[k]=true;tracker.begin(model);model[k]=false}
for(const screen of ['replay','post','result','pause','demo'])tracker.begin({...model,screen})
assert.equal(test.length,0)
for(let l=0;l<3;l++)for(let n=1;n<=8;n++){
 model.level=l;model.stage=n
 const id=8*l+n
 tracker.begin(model);tracker.begin(model)
 assert.deepEqual(test.at(-1),{visit:'A',attempt:id,action:'start',mode:l+1,level:n,replay:false})
 tracker.sync('pause');tracker.sync('pause');tracker.sync('play')
 tracker.finish({done:'win',stars:2});tracker.finish({done:'win',stars:2})
 assert.equal(test.length,id*4)
 assert.deepEqual(test.at(-1),{visit:'A',attempt:id,action:'win',stars:2})
}
model.log.runs[2].stages[7].stars=3
for(const [done,expected] of [['tower','collision'],['window','timeout'],['pressure','wrong'],['spin','wrong'],['miss','miss'],['empty','short'],['heat','wrong'],['orbit','miss'],['custom','other']]){
 tracker.begin(model);assert.equal(test.at(-1).replay,true)
 tracker.finish({done})
 assert.equal(test.at(-1).reason,expected)
}
tracker.begin(model);state.visit='B';tracker.sync('play');tracker.finish({done:'tower'})
assert.equal(test.at(-1).action,'start')
tracker.begin(model);assert.equal(test.at(-1).visit,'B')
assert.equal(test.at(-1).attempt,test.at(-2).attempt+1)
state.human=false;tracker.sync('demo');tracker.exit()
assert.equal(test.at(-1).action,'start')
console.log('Level protocol passed • 24 stage/mode pairs, exclusions, replay, failure categories, visit and hand-back')

const read=file=>readFileSync(new URL('../../.tap-next/stage/'+file,import.meta.url),'utf8')
const code=read('game.js')
 .replace("import {setup} from './world.js'","const setup=async()=>({frame(){},adapt(){}})")
 .replace("import {paint} from './ui.js'","const paint=()=>[]")
 .replace(/from '(.\/[^']+)'/g,(_,p)=>"from '"+new URL('../../.tap-next/stage/'+p,import.meta.url).href+"'")
const url='data:text/javascript;base64,'+Buffer.from(code+'\nexport {act,controls}').toString('base64')
const {m,act,controls}=await import(url)
const {autopilot}=await import('../../.tap-next/stage/missions.js')
host('init',{mode:'ai',muted:true});run(true);frames(450,1/24)
assert.equal(m.screen,'demo')
assert.ok(m.s.t<7,'feed restarts before the terminal gust')
assert.deepEqual([log().length,rounds().length],[0,0])
window.fire('message',{source:{},data:{__h:1,type:'mode',mode:'human'}})
assert.equal(m.screen,'demo')
host('mode',{mode:'human'});frames(5);assert.equal(log().length,0)
assert.ok(m.tutorial&&m.launchChoice)
const waiting=m.s.t
tap();frames(480);assert.equal(m.s.t,waiting);assert.equal(log().length,0)
run(false);run(true);frames(2)
assert.equal(messages.filter(e=>e.type==='store').length,0,'Unchosen assist mode wrote a checkpoint')
act('mode0');frames(1)
assert.ok(!m.tutorial&&!m.launchChoice)
assert.equal(m.s.t,waiting)
act('mode1')
assert.deepEqual([m.level,m.s.level,m.screen],[0,0,'play'],'A stale button changed the flight')
tap();frames(6)
assert.deepEqual(actions(),['start'])
assert.deepEqual(log()[0],{__g:1,type:'level',action:'start',visit:'standalone',attempt:1,mode:1,level:1,replay:false})
act('pause');visible(false);run(false);run(true);visible(true)
assert.deepEqual(actions(),['start','pause'])
const paused=m.s.t
act('difficulty');frames(6)
assert.ok(m.switching)
act('back');frames(3)
assert.ok(!m.switching&&m.screen==='pause')
assert.equal(m.s.t,paused)
assert.deepEqual(actions(),['start','pause'])
act('resume');frames(3)
assert.deepEqual(actions(),['start','pause','resume'])
run(false);visible(false);visible(true);run(true);frames(5)
assert.deepEqual(actions().slice(-2),['pause','resume'])
act('retry');frames(10);assert.equal(m.tutorial,false)
assert.equal(actions().at(-1),'restart')
key('keydown','KeyD');frames(150,1/16);key('keyup','KeyD')
assert.equal(m.screen,'result')
assert.equal(m.outcome.won,false)
assert.equal(rounds().length,1)
assert.deepEqual(actions().slice(-2),['start','fail'])
assert.equal(log().at(-1).attempt,2)
assert.equal(log().at(-1).reason,'collision')
const before=log().length
act('replay');frames(6);act('back');act('rewind');tap();frames(125,1/16)
assert.equal(m.practice,true)
assert.equal(log().length,before)
assert.equal(rounds().length,1)
act('retry');tap();frames(3);act('pause');act('map');frames(1)
assert.deepEqual(actions().slice(-3),['start','pause','exit'])
act('stage1');act('launch');tap();frames(5)
const id=log().at(-1).attempt,checkpoint=m.s.t
host('mode',{mode:'ai'});frames(20)
assert.equal(log().at(-1).action,'start')
run(true,'second');host('mode',{mode:'human',resume:true})
assert.equal(m.s.t,checkpoint)
assert.ok(!m.launchChoice,'Checkpoint should not require a new difficulty')
assert.equal(log().at(-1).attempt,id)
tap();frames(3)
assert.equal(log().at(-1).visit,'second')
assert.equal(log().at(-1).attempt,id+1)
window.fire('pagehide',{persisted:false})
assert.equal(actions().at(-1),'exit')
console.log('App integration passed • demo, takeover, pause, interruptions, restart, fail, round, rewind, exit, new visit')

// Test-only control source, with the same real action routing, clocks,
// unlocks and scoring. Exercise the integration across all 24 missions.
const startCount=log().length,roundCount=rounds().length
run(true,'campaign')
controls.read=()=>autopilot(m.s)
for(let round=0;round<2;round++)for(let l=0;l<3;l++){
 act('map');act('difficulty')
 act('mode'+l)
 for(let n=1;n<=8;n++){
  act('stage'+n);act('launch')
  const i=round*24+l*8+n
  assert.deepEqual([m.screen,m.level,m.stage],['play',l,n])
  while(!m.s.done&&m.s.t<60&&next)frames(1,round?1/60:1/20)
  frames(34,1/20)
  assert.equal(m.screen,'result')
  assert.equal(m.outcome.won,true,'mode '+(l+1)+' stage '+n+' '+m.s.done)
  const [start,win]=log().slice(-2)
  assert.equal(log().length,startCount+i*2)
  assert.deepEqual([start.action,start.mode,start.level,start.visit,start.replay],['start',l+1,n,'campaign',!!round])
  assert.deepEqual([win.action,win.attempt,win.stars],['win',start.attempt,m.s.stars])
  assert.equal(rounds().length,roundCount+i)
  assert.equal(rounds().at(-1).score,m.s.score)
 }
}
act('stage1');act('launch');frames(10,1/20)
assert.deepEqual([log().at(-1).action,log().at(-1).replay],['start',true])
console.log('Campaign passed • all 24 missions completed twice, 48 level wins, stars, matching rounds and replay flag')

controls.read=()=>({x:-1,z:0,gas:0,fire:true})
for(const level of [1,2,0]){
 host('mode',{mode:'ai'});frames(20)
 host('mode',{mode:'human'});frames(3)
 assert.ok(m.launchChoice&&!m.tutorial,'Fresh flight must allow selection without repeating the lesson')
 const before=log().length
 tap();frames(10)
 assert.equal(log().length,before)
 act('mode'+level);frames(5)
 assert.deepEqual([m.level,m.s.level,m.s.stage,m.launchChoice],[level,level,1,false])
 assert.equal(log().length,before+1)
 assert.equal(log().at(-1).mode,level+1)
 assert.ok(log().at(-1).replay)
 const live=m.s
 act('difficulty');frames(1)
 assert.equal(m.screen,'pause')
 assert.equal(actions().at(-1),'pause')
 act('back')
 assert.equal(m.screen,'play')
 assert.equal(m.s,live)
 assert.equal(actions().at(-1),'resume')
}
console.log('Entry passed • three fresh modes, no accidental flight or checkpoint, pause and resume')

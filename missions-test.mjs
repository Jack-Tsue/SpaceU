// From the project root: node missions-test.mjs
// Two campaigns, all three difficulties. The second campaign knows only
// what is on the HUD and uses delayed, sampled keyboard inputs.
import assert from 'node:assert/strict'
import {advance,autopilot,brief,create,dt,guide} from './src/missions.js'

assert.equal(dt,1/120)
const actions=new Set(['AD','WS','↑↓','SPACE'])
const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
const hasHan=str=>/\p{Script=Han}/u.test(JSON.stringify(str))
const summary=(s)=>`difficulty ${s.level} flight ${s.stage} at ${s.t.toFixed(2)}s`
function verifyHud(s,input=null){
  const snapshot={...s},zh=guide(s,'zh',input),en=guide(s,'en',input)
  assert.deepEqual(s,snapshot,'Reading the HUD advanced the simulation')
  assert(!hasHan(en),'Chinese text leaked into English HUD')
  assert(hasHan(zh))
  for(const g of [zh,en]){
    assert.equal(g.metrics.length,3)
    assert(g.cue&&g.advice&&g.bar&&g.axis)
    if(g.ready)assert(!/等待点火|wait for ignition/i.test(g.advice),summary(s))
    assert(valid(g.x,-1,1)&&valid(g.z,-1,1)&&valid(g.fill,0,1)&&valid(g.zone,0,1))
    assert(!/NaN|undefined|Infinity/.test(JSON.stringify(g)),summary(s))
    assert.equal(Boolean(g.reason),Boolean(s.done))
  }
}
function verifyBrief(i,l){
  const zh=brief(i,l),en=brief(i,l,'en')
  assert(hasHan(zh)&&!hasHan(en))
  for(const b of [zh,en]){
    assert(b.goal&&b.controls.length)
    assert.equal(b.objectives.length,3)
    for(const [code,label] of b.controls)assert(actions.has(code)&&label)
  }
  assert.deepEqual(zh.controls.map(x=>x[0]),en.controls.map(x=>x[0]))
}
function delayedKeys(){
  const pending=[]
  let current={}
  return (s,tick)=>{
    if(tick%15===0){
      const {cue,action}=guide(s,'en')
      // Sample 8 times per second, then take 167 ms to react. No access
      // to position, target, velocity, radius, event windows or auto keys.
      const keys={
        x:cue.endsWith('right')?1:cue.endsWith('left')?-1:0,
        z:cue.startsWith('Forward')||cue==='Push forward'?-1:cue.startsWith('Back')||cue==='Pull back'?1:0,
        gas:cue==='Thrust to brake'?1:cue.startsWith('Throttle down')?-1:0,
        fire:!!action&&(cue.endsWith('!')||cue==='Ignite')
      }
      pending.push({tick:tick+20,keys})
    }
    if(pending[0]?.tick===tick)current=pending.shift().keys
    return current
  }
}
function fly(i,l,prior,pilot,review=false){
  const s=create(i,l,prior)
  let rewind=null,tick=0
  while(!s.done&&tick<43/dt){
    if(tick===360)rewind={...s}
    const keys=pilot(s,tick)
    if(review&&tick%60===0)verifyHud(s,pilot===autopilot?keys:null)
    advance(s,keys)
    if(rewind)advance(rewind,keys)
    assert(valid(s.progress,0,1)&&valid(s.t,0,43),summary(s))
    tick++
  }
  if(review){
    if(rewind)assert.deepEqual(s,rewind,'Replaying a shallow snapshot changed the result')
    verifyHud(s)
    assert(Object.values(s).every(v=>typeof v!=='object'&&(typeof v!=='number'||Number.isFinite(v))))
  }
  assert(s.done,summary(s)+' never ended')
  const end={...s}
  advance(s,{fire:true,x:-1})
  assert.deepEqual(s,end,'Ended state moved')
  return s
}
for(let round=1;round<=2;round++){
  for(let level=0;level<3;level++){
    let prior=0,stars=0,time=0
    for(let i=1;i<=8;i++){
      verifyBrief(i,level)
      const pilot=round===1?autopilot:delayedKeys()
      const s=fly(i,level,prior,pilot,true)
      assert.equal(s.done,'win',summary(s)+' '+guide(s,'en').reason)
      assert.equal(s.progress,1)
      assert(valid(s.score,1,100)&&Number.isInteger(s.score))
      assert.equal(s.stars,1+Number(s.precise)+Number(s.efficient))
      if(round===1)assert.equal(s.stars,3,summary(s))
      if(i===2||i===5)assert(s.eventT>0&&s.t-s.eventT>=2)
      if(i===4||i===8)assert(s.arm===1&&s.h===0&&s.err<2.15)
      if(i===8)assert(!s.flip&&s.clock>4)
      prior=s.score;stars+=s.stars;time+=s.t
    }
    console.log(`Round ${round} / level ${level}: 8 wins, ${stars}/24 stars, ${time.toFixed(1)} simulated seconds`)
  }
}
for(let level=0;level<3;level++)for(let i=1;i<=8;i++){
  for(const prior of [0,100]){
    const s=fly(i,level,prior,autopilot)
    assert.equal(s.done,'win',summary(s))
    assert.equal(s.stars,3,summary(s))
  }
  const idle=fly(i,level,0,()=>({}),true)
  assert.notEqual(idle.done,'win',summary(idle)+' cleared unattended')
  assert.equal(idle.stars,0)
  assert.equal(idle.score,0)
  const bad=create(i,level,NaN)
  bad.x=NaN
  advance(bad,{x:NaN,z:Infinity,gas:-Infinity})
  assert.equal(bad.done,'out')
  verifyHud(bad)
}
for(const [late,off] of [[false,false],[false,true],[true,false],[true,true]]){
  const s=fly(3,0,0,q=>({x:q.t<4.44?1:0,fire:q.lit?q.range<(off?.9:.3):q.t>(late?8:6)}))
  assert.equal(s.done,'win')
  assert.equal(s.precise,!off)
  assert.equal(s.efficient,!late)
  assert.equal(s.stars,3-Number(late)-Number(off))
}
for(const i of [2,3,5]){
  const held=fly(i,0,0,s=>({...autopilot(s),fire:true}))
  assert.notEqual(held.done,'win','A held action key triggered multiple stage events')
}
assert.equal(fly(4,2,0,s=>({...autopilot(s),fire:false})).done,'ignition')
assert.equal(fly(8,0,0,()=>({x:1})).done,'spin')
assert.equal(fly(6,0,0,()=>({})).done,'heat')
assert.equal(fly(7,0,0,()=>({})).done,'sea')
assert.throws(()=>create(9,1))
assert.throws(()=>create(2,3))
console.log('Also passed: solo demos, carry, failure cases, replay, independent stars, action edges and localisation.')

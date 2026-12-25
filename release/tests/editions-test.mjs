import assert from 'node:assert/strict'
import {challenge,afterWin,fresh,record,tally,modesU,finishes,ratings,flightChoice,graduationStep} from '../../.tap-next/stage/career.js'
import {drawCard} from '../../.tap-next/stage/diploma.js'

// Capture the actual drawing operations, including fallback illustrations.
function inspect(options){
 const text=[],ops=[]
 let depth=0
 const ctx=new Proxy({
  measureText:s=>({width:Array.from(s).length*49}),
  fillText:s=>text.push(s),
  save:()=>depth++,restore:()=>assert.ok(--depth>=0),
  createLinearGradient:()=>({addColorStop(){}})
 },{get:(o,k)=>k in o?o[k]:(...args)=>{
   assert.ok(args.every(a=>typeof a!=='number'||Number.isFinite(a)),String(k))
   ops.push(k)
 }})
 const art=drawCard({getContext:()=>ctx},options)
 assert.deepEqual([art.width,art.height,depth],[1440,1800,0])
 return {text:text.join(' '),ops}
}
for(const lang of ['zh','en']){
 const log=fresh()
 const designs=new Set()
 assert.equal(challenge(log,lang),null)
 for(const level of [0,1,2]){
  const pilot='SpaceU',stage=4,r=log.runs[level],idx=+(lang==='en')
  const win=(n,stars)=>record(log,{stage:n,level,done:'win',score:89,stars,err:0,precise:true,efficient:stars===3})
  for(let n=1;n<=8;n++)win(n,n===stage?2:3)
  const draw=()=>inspect({level,lang,stage:0,name:pilot,serial:'SU-7XP3G02-'+(level+1)+'00',date:'2026.12.25',stars:tally(r),missionStars:r.stages.map(s=>s.stars),stats:r.stats})
  const regular=draw()
  designs.add(regular.ops.join('|'))
  assert.equal(tally(r),23)
  for(const expected of ['I DID IT.',pilot,modesU[level][idx],finishes[level][idx],ratings[level][4+idx].toUpperCase(),'2026.12.25','SU-7XP3G02-'+(level+1)+'00'])assert.ok(regular.text.includes(expected),expected)
  const completion={log,lang,level,stage:8,outcome:{won:true}}
  const cta=graduationStep(completion)
  assert.ok(cta.claim.includes(finishes[level][idx])&&cta.claim.includes('23/24'))
  if(level<2){
   assert.ok(cta.tease.includes(finishes[level+1][idx]))
   assert.ok(cta.label.includes(modesU[level+1][idx]))
   assert.ok(cta.detail.includes(ratings[level+1][idx+2]))
  }else assert.ok(cta.kind==='hunt'&&cta.stage===stage)
  assert.equal(graduationStep({...completion,practice:true}),null)
  assert.equal(graduationStep({...completion,outcome:{won:false}}),null)
  assert.equal(graduationStep({...completion,stage:7}),null)
  const all=lang==='zh'?'满星毕业':'ALL 24 STARS'
  assert.ok(!regular.text.includes(all),'Cross-difficulty perfect status leak')
  const step=challenge(log,lang)
  assert.equal(step.rank,level)
  assert.equal(step.stage,level===2?stage:1)
  if(level===2)assert.equal(afterWin({stage,level,log,lang,hunting:true}).stage,stage)
  const outcome=win(stage,3)
  const perfect=draw()
  assert.ok(perfect.text.includes(all))
  assert.ok(perfect.ops.length>regular.ops.length+150)
  assert.equal(afterWin({log,lang,level,stage,outcome:{...outcome,perfected:true}}).stage,0)
  assert.equal(challenge(log,lang).kind,level===2?'share':'promote')
  assert.ok(graduationStep({...completion,stage,outcome:{...outcome,perfected:true}}).claim.includes('24/24'))
  if(level===2)assert.ok(perfect.text.includes('Elon'))
  win(stage,1)
  assert.equal(tally(r),24)
  assert.equal(regular.ops.includes('drawImage'),false)
 }
 assert.equal(designs.size,3,'All three awards need their own drawing geometry')
 for(const i of [0,1,2])assert.equal(challenge(log,lang,i).rank,i)
 const midway=fresh()
 for(let i=0;i<3;i++)for(let n=1;n<=[8,3,2][i];n++)
   record(midway,{stage:n,level:i,done:'win',score:80,stars:2,err:.8})
 assert.equal(flightChoice(midway,lang,1).stage,4)
 assert.equal(flightChoice(midway,lang,2).stage,3)
 midway.level=2
 assert.equal(challenge(midway,lang).level,2)
 assert.equal(challenge(midway,lang,0).level,1)
 assert.equal(challenge(midway,lang,0).stage,4)
}
console.log('PASS • 3 diploma designs × 2 distinctions × 2 languages, fallback, late perfect scores, archive isolation')

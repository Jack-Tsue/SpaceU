import assert from 'node:assert/strict'
import {create,advance,guide} from '../../.tap-next/stage/missions.js'
import {createControls} from '../../.tap-next/stage/controls.js'
import {host} from '../../.tap-next/stage/tap.js'
Object.assign(host,{running:true,human:true})
function flight(stage,period,delay,fire=true,reverse=false){
 const s=create(stage,0)
 const m={s,screen:'play',stage,port:{left:0,q:1,width:390}}
 const ctrl=createControls(m)
 ctrl.board(s)
 let taps=0,locks=0
 const pending=[]
 for(let i=0;i<2800&&!s.done;i++){
   if(i%period===0&&s.eventT<0){
     const g=guide(s)
     const dir=stage===1?m.lesson.dir:g.cue==='向右推'?1:g.cue==='向左推'?-1:0
     pending[i+delay]=g.ready&&fire?'stage':dir
   }
   if(pending[i]==='stage'){ctrl.keyDown('Space');ctrl.keyUp('Space');locks++}
   else if(pending[i]){
     ctrl.kick(pending[i]*(reverse?-1:1)>0?310:80)
     taps++
   }
   advance(s,ctrl.assist(s,ctrl.read()))
 }
 return {stage,period,delay,taps,locks,score:s.score,done:s.done,peak:s.peak}
}
for(const stage of [1,2]){
 for(const [period,delay] of [[46,28],[60,40],[72,48],[84,56]]){
   const result=flight(stage,period,delay)
   console.log(stage,period,delay,result.done,result.score,result.taps,Math.round(result.peak*100)/100)
   assert.equal(result.done,'win')
 }
 assert.notEqual(flight(stage,60,34,false,true).done,'win')
}
assert.equal(flight(2,60,30,false).done,'window')
assert.equal(flight(2,6000,6001).done,'pressure')
console.log('PASS • both stages respond to delayed taps, no passive progress or auto-separation')

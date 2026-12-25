import {loadSlot,storeSlots} from './platform.js'
import {engineState} from './engineState.js'
import {guide} from './missions.js'
import {countAt} from './payload.js'
import {measures,clip} from './flight.js'
import {createMixer} from './foley.js'

const key='spaceu.sound.1'
const {abs,max,min,sqrt}=Math
// An onboard mix, with the hull and latches still audible above the atmosphere.
// Read the visual engine schedule, never the other way round.
export function mixLevels(s,input={},view=0){
 const {booster,ship}=engineState(s),n=s.stage,engines=booster+ship
 const power=clip(n===3&&!s.lit?.49:n===2&&s.eventT>=0?.84:s.power)
 const level=engines?(.43+.57*sqrt(engines/33))*(.27+.79*power):0
 const air=n===6?clip(s.progress*3.7):Math.exp(-max(0,s.h)/16300)
 const speed=clip(abs(s.v)/213)
 const flow=air*(.055+.42*speed+.22*clip(s.pressure))
 const steer=clip(Math.hypot(input.x||0,input.z||0))
 const heat=n===6?clip(s.heat*1.19+.21*Math.sin(Math.PI*s.progress)):0
 const pan=clip((input.x||0)*.15+(s.x||0)*.009,-.56,.56)
 // Leave room for cues during a sustained 33-engine ascent.
 const scale=(view===2?.79:view===1?1.08:1)*(engines>13?.79:1)
 return {engines,pan,
   core:[level*(.45+.47*air)*scale,.65+.49*power+(.08*ship/(engines||1)),pan*.58],
   jet:[level*(.06+.46*air)*scale,.63+.63*power+speed*.13,pan+.15],
   air:[flow*(1+.31*steer),.55+.69*speed+.19*clip(s.pressure),pan-.19],
   plasma:[heat*.59,.71+.63*heat,pan+.17],
   drive:[steer*(n===7||n===6?.127:.065),.81+.39*steer+.16*abs(s.omega||0),pan]}
}
const layers=['core','jet','air','plasma','drive']
export function createSound(m,Context=globalThis.AudioContext||globalThis.webkitAudioContext){
 let ctx,mix,prev,rejoin=false,hidden=false,ready='',lastHint=-1,lastAlert=-1,lastInput=-1
 m.audioUnavailable=!Context;m.muted=false
 try{m.muted=loadSlot(key)==='off'}catch{}
 const reset=()=>{prev=null;ready='';lastHint=lastAlert=lastInput=-1}
 function failed(){
   m.audioUnavailable=true
   try{mix?.clear();ctx?.close()?.catch(()=>{})}catch{}
   mix=ctx=null
 }
 // Spread initial sound preparation over idle turns, especially on mobile.
 function prime(){
   const pending=['core','jet','air','drive','ignition','plasma']
   const schedule=globalThis.requestIdleCallback
   if(!schedule)return
   function warm(){
     if(!mix||hidden||m.muted)return
     try{mix.prepare(pending.shift())}catch{failed();return}
     if(pending.length)schedule(warm)
   }
   schedule(warm)
 }
 function unlock(){
   if(m.muted||m.audioUnavailable||hidden)return
   try{
     if(!ctx){ctx=new Context({latencyHint:'interactive'});mix=createMixer(ctx);prime()}
     if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume()?.catch(()=>{})
   }catch{failed()}
 }
 function silence(){
   try{mix?.clear()}catch{failed()}
 }
 function background(value){
   hidden=value
   if(value){silence();rejoin=true}
   else if(ctx&&ctx.state!=='running')unlock()
 }
 function toggle(){
   if(m.audioUnavailable)return
   m.muted=!m.muted
   try{storeSlots({[key]:m.muted?'off':'on'})}catch{}
   if(m.muted){silence();rejoin=true}
   else{unlock();play('lock',.36)}
 }
 function play(...args){
   if(!mix||m.muted||hidden)return
   try{mix.hit(...args)}catch{failed()}
 }
 function action(id){
   if(id==='sound')return
   unlock()
   if(id.startsWith('tour'))return
   if(['retry','launch','demo','separation','rewind','replay','resume','pause','payload'].includes(id))return
   if(id==='photo'||id==='save'||id==='share')play('shutter',.56)
   else if(id==='deflect'||id==='powerplant')play('servo',.29)
   else if(id==='view'||id==='cycle'||id==='fast'||id==='freeze')play('scan',.27,1.35)
   else if(id==='back'||id==='home')play('switch',.41,.73)
   else if(id==='start'||id.startsWith('stage')||id.startsWith('mode'))play('tick',.37,.83)
   else if(!id.startsWith('card')&&id!=='cert'&&id!=='graduate')play('switch',.45)
 }
 function enter(screen,old){
   if(screen==='post')return // terminal sample is read on the next animation tick
   const run=screen==='play'||screen==='replay'||screen==='demo'
   if(run||['play','demo','replay','post','explore','result'].includes(old))silence()
   if(screen!=='pause'&&!(screen==='play'&&old==='pause'))reset()
   if(screen==='pause')play('switch',.39,.72)
   if(old!=='pause')rejoin=false
   if(run)play('scan',.19,old==='pause'?1.5:1.13)
   if(screen==='card')play('stamp',.68,m.card?1:.79)
   if(screen==='result'&&!m.outcome?.won)play('scan',.31,.62)
 }
 function payload(t,p){
   if(t<0)return 0
   if(p<0&&t<.42)play('servo',.42,1.07,-.21)
   const count=countAt(t),start=countAt(max(0,p))
   // Account for every clearing even when 3x playback jumps across a boundary.
   for(let i=start;i<count;i++)play('deploy',.46,
       1+(i%5-2)*.024,.24-i%3*.13,ctx.currentTime+.032*(i-start))
   if(t>=11.62&&p<11.62)play('servo',.31,.95)
   if(t>=12.25&&p<12.25)play('stamp',.41,1.45)
   return t>.25&&t<11.62?.062:0
 }
 function flight(s){
   const n=s.stage,t=s.t
   if(prev&&(prev.n!==n||t<prev.t))reset()
   const l=mixLevels(s,m.input,m.view),count=l.engines
   const e=s.eventT<0?-1:t-s.eventT
   // Rewinds and late replay starts pick up continuous layers only.
   const seed={t,n,count,arm:s.arm,phase:s.phase,e,flip:s.flip,done:!!s.done,fire:m.input?.fire}
   const jumped=(m.screen==='replay'||m.practice)&&t>.2
   const p=rejoin?seed:prev||(jumped?seed:{t:0,count:0,arm:0,phase:0,e:-1})
   rejoin=false
   if(s.done){
     if(!p.done){
       silence()
       if(s.done==='win'){
         if(n===4||n===8){play('claw',.97,n===4?.88:1.14);play('vent',.42,.72)}
         else if(n===3)play('vent',.54,.81)
         else play('lock',.39)
       }else if(['tower','arm','speed','drift','lean','heat','miss'].includes(s.done)){
         play('impact',.96,n===6?1.18:.92)
       }else play('alarm',.47,.76)
     }
     prev={...seed,done:true}
     return
   }
   if(n===2&&e>=0&&p.e<0){
     play('shock',.94,1.03);play('vent',.32,.87,.32)
   }else if(count>p.count&&((n===1||n===4||n===8)||(n===3&&s.lit))){
     play('ignition',n===1?1:n===3?.44:.72,n===8?1.15:.91)
   }else if(count<p.count){
     play('vent',count?.27:.44,.78+.039*count)
   }
   if(n===5&&e>=0)l.drive[0]+=payload(e,p.e)
   if(n===8&&p.flip&&!s.flip)play('lock',.32,.95)
   if(s.arm>0&&!p.arm)play('servo',.58,1,-.23)
   if(s.arm>=1&&p.arm<1)play('stamp',.59,.9,.21)
   if(n===6&&s.v<343&&p.v>=343)play('shock',.59,.74)
   if(n===7&&t<.14&&!prev)play('vent',.36,.81)
   if(m.input?.fire&&!p.fire&&t-lastInput>.18){play('switch',.51);lastInput=t}
   if(m.screen==='play'){
     const risk=n===6?s.heat>.79:n===2?s.pressure>.84:n===1?s.err>s.limit*.83:
       (n===4||n===8&&!s.flip)&&(!s.lit?s.h<measures(s).stopping+28:s.h<17&&s.err>3.6)
     if(risk&&t-lastAlert>1.32){play('alarm',.39);lastAlert=t}
     const token=n+'-'+s.phase+'-'+s.lit
     if(!risk&&!s.fireDown&&e<0&&n!==6&&n!==7&&token!==ready&&t-lastHint>.085){
       lastHint=t
       if(guide(s,m.lang).ready){ready=token;play('tick',.42,1.13)}
     }
   }
   for(const id of layers)mix.bed(id,...l[id])
   prev={...seed,fire:m.input?.fire,v:s.v}
 }
 function update(){
   if(!mix||hidden||m.muted||ctx.state==='closed')return
   if(ctx.state==='suspended'||ctx.state==='interrupted'){if(!rejoin)silence();rejoin=true;return}
   try{
     const p=m.screen
     if(['play','demo','post','replay'].includes(p)){flight(m.s);return}
     if(p==='result'&&m.outcome?.won){
       const age=rejoin?m.age:(prev?.age??-1)
       rejoin=false
       for(let j=0;j<m.s.stars;j++){
         const at=.15*j+.07
         if(age<at&&m.age>=at)play('tick',.52,1.05,(j-1)*.2)
       }
       if(age<.72&&m.age>=.72&&m.outcome.newBadges.length)play('lock',.44)
       prev={age:m.age}
     }
     if(p==='explore'){
       const q=m.inspection,t=q.t
       if(m.preset===11){
         if(!q.hold){
           const past=rejoin?t:prev?.tour===11&&t>=prev.t?prev.t:t<.36?-1:t
           mix.bed('drive',payload(t,past),1);rejoin=false
         }else if(!prev?.hold)silence()
       }else if(m.preset!==10)mix.bed('air',m.preset===8?.125:.055,.66)
       prev={t,tour:m.preset,hold:q.hold}
     }
   }catch{failed()}
 }
 return {state:()=>ctx?.state||"none",action,background,enter,silence,unlock,toggle,update,reset}
}

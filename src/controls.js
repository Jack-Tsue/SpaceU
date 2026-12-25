// All input devices feed the same fixed-step simulation. Pointer positions
// are sampled in CSS pixels; the UI receives virtual canvas coordinates.
import {embedded,haptic,host,loadSlot,storeSlots} from './platform.js'
import {guide} from './missions.js'
import {firstFlight} from './onboarding.js'

const horizontal=code=>code==='KeyA'||code==='KeyD'||code==='ArrowLeft'||code==='ArrowRight'
const feedbackKey='spaceu.feedback.1'
const clamp=x=>Math.max(-1,Math.min(1,x))
const idle=()=>({active:false,x:0,y:0,radius:0,dx:0,dy:0,gasActive:false,gas:0})
export function createControls(m){
 const pad=m.pad=idle()
 const lesson=firstFlight(m)
 const held=new Map(),bounds=new WeakMap(),keys=new Set(),taps=new Set()
 let impulse=0,pulses=0
 let steerX=0,steerZ=0,shortThrottle=0,lastCue='',lastCheck=-1
 m.canVibrate=embedded||typeof navigator.vibrate==='function'
 m.haptics=m.canVibrate
 if(loadSlot(feedbackKey)==='off')m.haptics=false

 function vibrate(pattern){
   if(!m.touch||!m.canVibrate||!m.haptics||document.hidden)return
   haptic(pattern)
 }
 function toggle(){
   if(!m.canVibrate)return
   m.haptics=!m.haptics
   storeSlots({[feedbackKey]:m.haptics?'on':'off'})
   if(m.haptics)vibrate(12)
   else silence()
 }
 function silence(){
   if(m.canVibrate&&m.touch)haptic(0)
 }
 function hint(s){
   if(!m.haptics||!m.touch||s.done||s.eventT>=0||s.fireDown||s.t-lastCheck<1/30)return
   if((s.stage===4||s.stage===8)&&s.lit||s.stage===6||s.stage===7)return
   lastCheck=s.t
   const token=s.stage+'-'+s.phase+'-'+s.lit
   if(token!==lastCue&&guide(s,m.lang).ready){lastCue=token;vibrate([12,32,12])}
 }
 function steer(h,e){
   const span=h.radius*h.q
   const x=(e.clientX-h.startX)/span,y=h.dual?(e.clientY-h.startY)/span:0
   const length=Math.hypot(x,y),limit=Math.max(1,length)
   // A resting thumb can wander a few CSS pixels on a small screen.
   // Keep that contact a tap; once dragging, retain the fine analog range.
   if((m.lesson||m.stage===2)&&!h.dragged&&(length<=.09||length*span<4))return
   if(length>.09){h.dragged=true;m.steered=true;pulses=0}
   pad.dx=x/limit;pad.dy=y/limit
   // Small drags are deliberately precise. Suppress incidental cross-axis
   // drift around the cardinal axes, and keep full authority on diagonals.
   const t=Math.max(0,Math.min(1,(length-.085)/.915))
   const gain=t*(.56+.44*t),axis=Math.max(Math.abs(x),Math.abs(y),.001)
   const channel=v=>Math.sign(v)*gain*Math.max(0,(Math.abs(v)/axis-.115)/.885)
   steerX=channel(x)||0;steerZ=channel(y)||0
 }
 function move(e){
   const h=held.get(e.pointerId)
   if(!h||h.el!==e.currentTarget)return
   if(h.id==='stick')steer(h,e)
   if(h.id==='throttle'){
     const pos=(e.clientY-h.top)/h.height
     // The centre detent eases smoothly into a continuous range. Tapping
     // either cap gives full thrust/braking without requiring a long swipe.
     const delta=.5-pos
     pad.gas=clamp(Math.sign(delta)*Math.max(0,(Math.abs(delta)-.015)/.335))||0
   }
 }
 function down(e){
   const el=e.currentTarget,box=bounds.get(el)
   if(!host.human||!host.running||m.screen!=='play'||e.button>0||!box||el.dataset.screen!=='play')return
   e.preventDefault()
   const {id,q,b}=box
   if(held.has(e.pointerId))return
   // A second finger must never displace the thumb already on a control.
   for(const item of held.values())if(item.id===id)return
   const h={id,el,q,used:false}
   if(id==='stick'){
     h.radius=b.radius||Math.max(1,Math.min(b.w,b.h)*.36)
     h.stamp=performance.now();h.dual=b.dual!==false;h.startX=e.clientX;h.startY=e.clientY
     Object.assign(pad,{active:true,x:e.clientX/q,y:e.clientY/q,radius:h.radius})
   }else if(id==='throttle'){
     h.top=b.y*q;h.height=Math.max(1,b.h*q);pad.gasActive=true
     shortThrottle=0
   }else{
     h.key=id.slice(3)
     if(horizontal(h.key))pulses=0
     if(h.key==='Space')vibrate(9)
   }
   held.set(e.pointerId,h)
   try{el.setPointerCapture(e.pointerId)}catch{}
   move(e)
 }
 function release(pointer,normal=false){
   const h=held.get(pointer)
   if(!h)return
   held.delete(pointer)
   // A tap shorter than one 120 Hz update still gets exactly one tick.
   // A cancelled touch never generates a pending input.
   if(normal&&!h.used){
     if(h.key)taps.add(h.key)
     if(h.id==='throttle')shortThrottle=pad.gas
   }
   if(h.id==='stick'){
     if(normal&&!h.dragged&&performance.now()-h.stamp<320&&(m.stage===1||m.stage===2))kick(h.startX)
     steerX=steerZ=0
     Object.assign(pad,{active:false,x:0,y:0,radius:0,dx:0,dy:0})
   }else if(h.id==='throttle'){pad.gas=0;pad.gasActive=false}
   if(!normal)try{h.el.releasePointerCapture(pointer)}catch{}
 }
 function end(e){
   if(held.get(e.pointerId)?.el===e.currentTarget)release(e.pointerId,e.type==='pointerup')
 }
 function bind(el){
   for(const type of ['dragstart','contextmenu','selectstart'])el.addEventListener(type,e=>e.preventDefault())
   el.addEventListener('pointerdown',down)
   el.addEventListener('pointermove',move)
   for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,end)
 }
 function forget(el){
   for(const [id,h] of held)if(h.el===el)release(id)
   bounds.delete(el)
 }
 function position(el,b,q){
   if(b.id==='stick'||b.id==='throttle'||b.id.startsWith('key'))bounds.set(el,{id:b.id,b,q})
 }
 function reset(){
   for(const id of held.keys())release(id)
   keys.clear();taps.clear();shortThrottle=pulses=impulse=0;lastCue='';lastCheck=-1
   steerX=steerZ=0;Object.assign(pad,idle())
 }
 // Taps on either half of the flight image give one short trim input.
 // This is also the exact action replayed for an iframe takeover tap.
 function kick(x,port=m.port){
   if(!port||!host.human||m.screen!=='play'||![1,2].includes(m.stage))return
   impulse=x<port.left*port.q+port.width*.5?-1:1
   // Match each pitch tap to ~3.6 degrees. Longer launch taps brake
   // a strong drift only while the player commands the indicated direction.
   pulses=m.stage===2?32:m.lesson?.dir===impulse?(Math.abs(m.lesson.x)>.4?44:35):19
 }
 function read(){
   const codes=new Set([...keys,...taps])
   let continued=keys.has('Space')&&!taps.has('Space')
   for(const h of held.values()){
     if(h.key==='Space'&&h.used)continued=true
     h.used=true
     if(h.key)codes.add(h.key)
   }
   const key=(a,b)=>+(codes.has(a)||b!==undefined&&codes.has(b))
   const gas=key('ArrowUp')-key('ArrowDown')||pad.gas||shortThrottle
   // On slow frames a release and a second press may both arrive before
   // the next step. Insert a neutral tick so the new press has its own edge.
   const fire=codes.has('Space'),repress=fire&&m.s?.fireDown&&!continued
   const pending=taps.has('Space')
   taps.clear();shortThrottle=0
   if(repress&&pending)taps.add('Space')
   const trim=pulses>0?impulse:0
   if(pulses>0)pulses--
   return {x:key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')||steerX||trim,
     z:key('KeyS')-key('KeyW')||steerZ,gas,fire:fire&&!repress}
 }
 return {...lesson,bind,kick,forget,position,reset,read,toggle,hint,silence,
   keyDown(code){if(horizontal(code))pulses=0;keys.add(code);taps.add(code)},
   keyUp(code){keys.delete(code)},
   complete(won){vibrate(won?[16,48,22]:38)}}
}

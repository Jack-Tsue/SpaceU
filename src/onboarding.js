// First flight only. Assistance is measured on the simulation clock, not
// animation frames or wall time, so pause, rotation and backgrounding are free.
const fade=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const lead=s=>s.x+.85*s.vx+1.38*s.ax
export const launchWindow=5
const driftLimit=1.9
const dial=offset=>Math.tanh(offset/7)

export function firstFlight(m){
 let seat=null
 function board(s){
   if(!s||seat===s)return
   seat=s
   m.steered=false
   m.lesson=null
   if(s.stage!==1||s.level!==0||m.practice||m.log?.runs?.[0]?.stages?.[0]?.stars)return
   // A checkpoint can also be resumed directly from the feed demo.
   if(!Number.isFinite(s.assistStart))s.assistStart=m.screen==='demo'?s.t:0
   if(s.assistStart<0||s.assistStart>s.t)s.assistStart=0
   const projected=lead(s)
   m.lesson={start:s.assistStart,dir:Math.abs(projected)>driftLimit?-Math.sign(projected):0,
     x:dial(projected),zone:dial(driftLimit),correcting:false,wrongUntil:-1}
 }
 function assist(s,u){
   const lesson=m.lesson
   if(!lesson||s!==seat||s.done||m.screen!=='play')return u
   const projected=lead(s),dist=Math.abs(projected)
   lesson.x=dial(projected)
   // Hysteresis keeps the cue from alternating between trim and release.
   const prior=lesson.dir
   if(dist>driftLimit)lesson.dir=-Math.sign(projected)
   else if(dist<driftLimit*.74)lesson.dir=0
   if(lesson.dir&&prior!==lesson.dir)lesson.correcting=false
   if(lesson.dir&&u.x){
     if(Math.sign(u.x)===lesson.dir){
       lesson.correcting=true
       lesson.wrongUntil=-1
     }else lesson.wrongUntil=s.t+.7
   }
   if(lesson.correcting&&dist<=driftLimit){
     lesson.correcting=false
     lesson.dir=0
   }
   const remaining=launchWindow-(s.t-lesson.start)
   // Never overwrite an intentional tap, drag or keypress. Remove stabilizer
   // authority smoothly over the last 1.65 seconds, not in one physics tick.
   if(remaining<=1e-8||u.x)return u
   const authority=fade(remaining/1.65)
   // Once clear of the tower, damp overshoot after releasing a stick, but
   // leave the final crosswind to the pilot even on a late feed takeover.
   const tower=fade((10.5-s.t)/2.6)
   const correction=tower*.135*projected+(1-tower)*Math.sign(projected)*Math.max(0,Math.sign(projected)*s.ax)*3
   const x=-authority*Math.max(-.52,Math.min(.52,correction))
   return x?{...u,x}:u
 }
 return {board,assist}
}

// One cue at a time. White is always the player, green is always the target.
export function launchHint(s,lesson,u,t,touch){
 const dir=lesson.dir
 const left=touch?t('轻点左侧','Tap left'):t('轻按 A','Tap A')
 const right=touch?t('轻点右侧','Tap right'):t('轻按 D','Tap D')
 const prompt=dir<0?'←  '+left:dir>0?right+'  →':u.x?t('松手，保持姿态','Release to hold steady'):t('姿态稳定','On course')
 return {prompt,detail:dir&&lesson.wrongUntil>s.t?t('换个方向修正','Steer the other way'):'',dir}
}

// TapTap Play level analytics. A visit can contain many rounds and a frame
// can contain many visits. The attempt sequence lives only in this frame.
const failureCodes={
 tower:'collision',arm:'collision',window:'timeout',late:'timeout',ignition:'timeout',
 miss:'miss',orbit:'miss',sea:'miss',out:'miss',offcourse:'miss',empty:'short',
 pressure:'wrong',spin:'wrong',heat:'wrong',speed:'wrong',drift:'wrong',lean:'wrong'
}
function reason(s){
 if(s.done==='offcourse'&&s.stage===1&&Math.abs(s.x)>Math.abs(s.z))return s.x<0?'left':'right'
 return failureCodes[s.done]||'other'
}

export function createLevels(host,send){
 let seq=0,active=0,visit,paused=false
 function emit(action,fields){
   if(active&&host.human&&host.visit===visit)send('level',{visit,attempt:active,action,...fields})
 }
 function begin(m){
   if(active||!host.embedded||!host.human||!host.running||!host.ready||!host.visit||
      document.hidden||m.screen!=='play'||m.practice||m.attract)return
   const level=m.stage,mode=m.level+1
   const replay=m.log.runs[m.level].stages[level-1].stars>0
   visit=host.visit
   active=++seq
   emit('start',{level,mode,replay})
 }
 function stop(action,fields){
   if(action)emit(action,fields)
   active=0;paused=false
 }
 function finish(s){
   if(s.done==='win')stop('win',{stars:s.stars})
   else stop('fail',{reason:reason(s)})
 }
 function sync(screen){
   if(!active)return
   // The host already changed contexts. Never send a late event to an
   // unrelated visit or report a game as a loss when leaving the feed.
   if(!host.human||host.visit!==visit)return stop()
   if(screen!=='play'&&screen!=='pause')return stop('exit')
   const next=screen==='pause'||document.hidden||!host.running
   if(paused!==next)emit(next?'pause':'resume')
   paused=next
 }
 return {begin,finish,sync,exit:()=>stop('exit'),restart:()=>stop('restart')}
}

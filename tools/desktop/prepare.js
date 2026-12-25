import {create,advance,autopilot,dt} from '../../src/missions.js'
import {primeEffects} from '../../src/foley.js'

// Prepare actual draw combinations (shadows, orbit, mounted feeds, payload,
// hot tiles). compile() alone cannot see invisible meshes or the post passes.
// Use private, bounded simulation states. They have no links to saved progress,
// the live flight clock, sound, input, or the presented-frame counter.
const shots=[
  [1,.08], [1,4], [2,6], [2,7,1], [2,14.07], [3,3], [4,.5,1], [4,6], [5,1], [5,19],
  [6,1,1], [7,.5,1], [7,9], [8,.5,1], [8,16], [8,16.025]
]

export function sample(stage,seconds){
  const s=create(stage,0,0)
  for(let i=0;i<Math.round(seconds/dt)&&!s.done;i++)advance(s,autopilot(s))
  return s
}

// The overhead camera exposes the widest stretch of coast on entry.
// No live state, clock, audio, camera selection or flight events are touched.
export function primeDescent(frame,level){
  const descent=create(7,level)
  frame(descent,descent.t,false,2)
}

// Resolve glyphs and vector instruments at the target density while the
// opaque boot screen is up. Use private states, discard buttons and clear
// the layer. No events, progression or visible-frame samples are generated.
export function primeInstruments(ctx,paint,m,port,width,height,dpr){
  const start=performance.now(),canvas=ctx.canvas
  canvas.width=Math.round(width*dpr)
  canvas.height=Math.round(height*dpr)
  ctx.save()
  try{
    ctx.scale(port.q*canvas.width/width,port.q*canvas.height/height)
    for(const [stage,t] of [[1,.08],[2,14.07],[5,19],[6,1]]){
      const s=sample(stage,t)
      paint(ctx,width/port.q,height/port.q,{...m,stage,port,level:0,s,input:autopilot(s),age:0,
        screen:'demo',view:0,practice:false})
    }
  }finally{
    ctx.restore()
    ctx.clearRect(0,0,canvas.width,canvas.height)
  }
  return Math.round(performance.now()-start)
}

export async function prime(frame,notice){
  const zh=document.documentElement.lang.startsWith('zh')
  const label=zh?'准备飞行画面':'Preparing flight views'
  const previous=notice?.textContent
  const start=performance.now()
  try{
    for(const [i,[stage,t,view=0]] of shots.entries()){
      if(notice)notice.textContent=label+'  '+(i+1)+' / '+shots.length
      // Yield between combinations so the native host can process input and
      // the compositor can refresh the opaque loading screen even off focus.
      await new Promise(resolve=>setTimeout(resolve,8))
      const state=sample(stage,t)
      frame(state,state.t,false,view)
      primeEffects(i,shots.length)
    }
  }finally{
    if(notice)notice.textContent=previous
  }
  return Math.round(performance.now()-start)
}

// Flight 16 framing references and remaining approximations: docs/FLIGHT16.md.
// Lens distances are in metres. Frame the flight, not just the vehicle: keep
// lead room for separation, the engine plume, catch pins and the controls.
// These poses depend only on the replay state, never on the frame rate.
const ease=x=>(x=Math.max(0,Math.min(1,x)),x*x*(3-2*x))
const mix=(a,b,x)=>a+(b-a)*x
const lens=(span,range)=>Math.atan(span*.5/range)*360/Math.PI

export function trackingShot(s,post,view,cam,aim,pos,roll,ar){
  if(ar<1.09||view>1)return roll
  const n=s.stage, h=s.h, t=s.t+post
  let yaw,pitch,range,span
  if(n===1){
    const climb=ease((h-62)/850)
    // Main lens preserves the pilot's horizontal axis. C selects the
    // north-side pad camera, with the Gulf on the left of the stack.
    yaw=view?2.56-.11*climb:-.54-.285*climb
    pitch=view?.036+.062*climb:.055+.124*climb
    range=view?573:393+climb*88
    span=view?198:193+climb*14
    aim.y-=2+climb*5
    roll=0
  }else if(n===4&&view===1){
    // Look back along the barrier beach. As the arms close, keep a gap
    // between the booster and tower, with the sun path over the lagoon.
    const down=1-ease((h-6)/95)
    aim.x+=9
    aim.y+=8*down
    range=206
    span=222-10*down
    yaw=2.38+.064*down
    pitch=.122-.18*down
    roll=0
  }else if(view!==0)return roll
  else if(n===2){
    if(s.eventT>=0)return roll
    const high=ease((h-8400)/39100)
    range=344
    span=178-29*high
    pitch=.246-.081*high
    yaw=-.22+.17*high
    roll=-.057
  }else if(n===3){
    // Long lens below B23 for the turn. The limb enters from the bottom
    // as the cluster begins its boostback burn.
    const turn=ease((t-2.3)/10.8)
    range=282
    span=(104+12*turn)*Math.max(1,1.23/ar)
    pitch=-.09+.265*turn
    yaw=.231-.169*turn
    roll=.038
  }else if(n===4){
    const down=1-ease((h-4)/92)
    aim.y+=-4+6.4*down
    aim.x+=1.4+2*down
    range=364-70*down
    span=146-7*down
    yaw=-.423-.124*down
    pitch=.132-.202*down
    roll=0
  }else if(n===5&&s.eventT<0){
    range=156
    span=72*Math.max(1,1.31/ar)
    pitch=.356
    yaw=-.375
    roll=-.092
  }else if(n===6){
    const glide=ease((85000-h)/64000)
    range=151-22*glide
    span=(72-9*glide)*Math.max(1,1.25/ar)
    pitch=.292+.26*glide
    yaw=.173-.48*glide
    roll=.024-.096*glide
  }else if(n===7){
    // Keep a readable planform. Only roll into the steep overhead view on
    // final approach, when the tower and guidance target must be in sight.
    const down=1-ease((h-600)/4900)
    range=172+44*down
    span=mix(69,92,down)*Math.max(1,1.25/ar)
    pitch=mix(.845,1.32,down)
    yaw=-.484+.15*down
    roll=.038
  }else if(n===8){
    // Match the low, wide angle of the ground camera. Give the mast
    // enough headroom to stay clear of the guidance strip at capture.
    const flip=ease((s.rot||0)/1.55)*(s.flip?1:0)
    const final=1-ease((h-2)/149)
    aim.y+=mix(-5,5,final)
    aim.x+=1.5
    range=223-45*final-31*flip
    span=(116+28*final-4*flip)*Math.max(1,1.24/ar)
    yaw=.359+.074*final-.214*flip
    pitch=-.426-.062*final-.061*flip
    roll=0
  }else return roll
  const shut=s.done==='caught'||s.done==='win'&&(n===4||n===8)?ease(post/3):0
  yaw+=.057*shut
  span*=1-.08*shut
  cam.fov=lens(span,range)
  const dx=Math.cos(pitch)*range
  pos.set(aim.x+Math.sin(yaw)*dx,Math.max(n===1||n===4||n===8?6:-Infinity,aim.y+Math.sin(pitch)*range),aim.z+Math.cos(yaw)*dx)
  if(n===1&&s.lit){
    const buffet=.14*Math.exp(-h*.024)
    pos.x+=buffet*Math.sin(81.47*t)
    pos.y+=buffet*Math.cos(77.45*t)
  }
  return roll
}

// Camera carried by the dispenser or a tracking rig on the night side.
// track() returns world positions from metres in ship coordinates. The
// second angle looks aft, so the bay stays at the top as the packs leave.
export function dispenserCamera(cam,aim,pos,track,detail,elapsed){
  if(detail){
    cam.up.negate()
    pos.copy(track(.78,46.22,-4.95))
    aim.copy(track(0,35.7,-10.9))
    cam.fov=78
    return -.04
  }
  const pull=ease(elapsed/4.35)
  aim.copy(track(0,35.55,-5.59-8.68*pull))
  pos.copy(track(11.71+13.16*pull,44.21+7.4*pull,-14.2-7.35*pull))
  return 1.92
}

// The two vehicles rotate independently after separation. Frame their
// current nose and engine positions rather than estimating a zoom from
// elapsed time. The lower fifth of the panel is reserved for instruments.
export function frameStages(eye,rocket,ship,booster){
  const locate=(part,y)=>part.position.clone().set(0,y,0).applyQuaternion(part.quaternion)
    .add(part.position).applyQuaternion(rocket.quaternion).add(rocket.position)
  const nose=locate(ship,52.1),tail=locate(booster,-68)
  const aim=nose.clone().lerp(tail,.5)
  const inv=eye.quaternion.clone().invert()
  const slope=Math.tan(eye.fov*Math.PI/360)
  const reserve=(point,r)=>{
    const v=point.sub(aim).applyQuaternion(inv)
    return v.z+r+Math.max((Math.abs(v.x)+r)/(.89*eye.aspect),(Math.abs(v.y)+r)/.70)/slope
  }
  const dist=Math.max(145,reserve(nose,3.1),reserve(tail,5.35),
    reserve(locate(ship,4),9.1),reserve(locate(booster,-2),10.4))
  eye.position.set(0,0,dist).applyQuaternion(eye.quaternion).add(aim)
}

// Aft-facing cameras are rigidly mounted near a forward flap. A shared
// transform keeps the limb and separation gap in sync with the two feeds.
export function hullCamera(cam,ship,rocket,stage,aspect,aim,pos){
  const down=stage===2
  const mount=(v,x,y,z)=>v.set(x,y,z).applyQuaternion(ship.quaternion)
    .add(ship.position).applyQuaternion(rocket.quaternion).add(rocket.position)
  const eye=pos||cam.position, target=aim||eye.clone()
  cam.up.set(0,0,-1).applyQuaternion(ship.quaternion).applyQuaternion(rocket.quaternion)
  const narrow=aspect<1.1
  if(down){
    mount(eye,5.84,38.3,-1.28)
    mount(target,narrow?3.38:1.17,19.4,narrow?-.24:.53)
  }else{
    mount(eye,-6.37,41.9,stage===6?-.57:1.38)
    mount(target,-2.02,23.3,stage===6?10.48:8.72)
  }
  cam.fov=down?(narrow?76:55):stage===6?72:81
  cam.near=.155
  const roll=down?.235:-.69
  if(!pos){
    cam.lookAt(target)
    cam.rotateZ(roll)
  }
  return roll
}

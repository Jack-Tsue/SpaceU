import {makeSatellite} from './starlink.js'
import {dual,makeFeed} from './broadcast.js'
import {makeGlass} from './glass.js'
import {instrumentLayout} from './viewport.js'
import {coastReadout,missionTime} from './clock.js'
import {makeOrbit} from './orbit.js'
import {addHardscape} from './hardscape.js'
import * as T from 'three'
import {makeTower} from './tower.js'
import {makeRocket} from './rocket.js'
import {makeFX} from './fx.js'
import {clip} from './flight.js'
import {makeAir} from './atmos.js'
import {makeCoast,loadCoast} from './coast.js'
import {bootModels,loadCloseups,downloadPhoto} from './graphics.js'
import {addSite} from './site.js'

const V=(...args)=>new T.Vector3(...args), PI=Math.PI
import {makeMount} from './mount.js'
import {makeStarship,PIN} from './starship.js'

const STAND=80.6
export async function setup(canvas){
 const lightDevice=/*@desktop*/globalThis.spaceuVisuals?false:/*@end*/navigator.maxTouchPoints>1
 const renderer=new T.WebGLRenderer({canvas,antialias:/*@desktop*/globalThis.spaceuVisuals?false:/*@end*/true,powerPreference:'high-performance',alpha:false})
/*@desktop*/ if(globalThis.spaceuVisuals)globalThis.spaceuVisuals.bind(renderer)
/*@end*/ const models=bootModels?.()
 const pending=loadCoast(lightDevice)
 renderer.debug.onShaderError=(gl,program,vs,fs)=>{
   const message=[gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs)].filter(Boolean).join(' / ')
   const error=new Error(message);error.shaderFailure=true;throw error
 }
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(40,1,1.4,52000)
 const district=new T.Group()
 district.rotation.y=-.62025;scene.add(district)
 const localSun=/*@desktop*/globalThis.spaceuVisuals?V(...globalThis.spaceuVisuals.sunlight()):/*@end*/V(.74,.34,-.583).normalize()
 const sunDir=localSun.clone().applyQuaternion(district.quaternion)
 const air=makeAir(scene,renderer,sunDir)
 scene.fog=new T.FogExp2(new T.Color(.52,.58,.635),.000276)
 // Capture the same volumetric sky as the camera, without buildings or
 // sun glints baked into the water. The probe is shared between all inlets.
 const skyMap=new T.WebGLCubeRenderTarget(/*@desktop*/globalThis.spaceuVisuals?globalThis.spaceuVisuals.sky:/*@end*/lightDevice?64:160,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const skyProbe=new T.CubeCamera(.4,52000,skyMap)
 skyProbe.update(renderer,scene)
 const flight=Promise.all([makeCoast(district,localSun,air.horizon,lightDevice,pending),models/*@desktop*/,globalThis.spaceuVisuals?.earth(T)/*@end*/])
 const sun=new T.DirectionalLight(0xffd7a4,4.86)
 sun.target.position.set(0,73,0);sun.position.copy(sun.target.position).addScaledVector(sunDir,450);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-434,right:310,top:193,bottom:-229,near:8,far:1610})
 sun.shadow.mapSize.set(lightDevice?2048:4096,lightDevice?1536:2560);sun.shadow.normalBias=.053;sun.shadow.bias=-.000045;sun.shadow.radius=2
 renderer.shadowMap.type=T.PCFSoftShadowMap
 const fill=new T.DirectionalLight(0xb5cfee,.79);fill.position.set(-98,145,105)
 scene.add(sun,sun.target,fill,new T.HemisphereLight(0xc5d6ee,0x88796b,1.0))
/*@desktop*/ const visuals=globalThis.spaceuVisuals
 const cinema=visuals?.makeCinema(T,renderer,visuals)
 if(visuals){
   visuals.sunDir=sunDir
   fill.position.set(130,116,-70);fill.color.setHex(0xc0d7ef)
   sun.shadow.camera.near=1
 }
/*@end*/ const mount=makeMount();scene.add(mount);addSite(district);addHardscape(district,lightDevice)
 const first=makeTower()
 first.position.set(358-26,0,90)
 first.scale.y=.933
 first.children.forEach(child=>{if(child.name.endsWith('stabilizer'))child.visible=false})
 district.add(first)
 const tower=makeTower(),rocket=new T.Group()
 const [coast/*@desktop*/,,planet/*@end*/]=await flight.catch(e=>{renderer.dispose();throw e})
 coast.setSky(skyMap.texture,air.cloudLight)
 const booster=makeRocket(),ship=makeStarship()
 rocket.add(booster,ship)
 // Keep the deployed aerodynamic surfaces separate from the catch pins.
 ship.rotation.y=-PI/2
 let selected=0
 const berth=new T.PointLight(0xc5dfff,0,21,2)
 berth.position.set(.83,9.05,1.75)
 const sideLamp=new T.PointLight(0xffeee0,0,16,2)
 sideLamp.position.set(-3.2,12,-1.7)
 scene.add(berth,sideLamp)
 const claws=new T.InstancedMesh(new T.BoxGeometry(.54,.27,.58),new T.MeshStandardMaterial({color:0x808084,metalness:.75,roughness:.41}),20)
 for(let i=0;i<20;i++){
   const a=i*PI/10
   claws.setMatrixAt(i,new T.Matrix4().makeRotationY(a).setPosition(Math.sin(a)*4.7,17.335,Math.cos(a)*4.7))
 }
 claws.castShadow=claws.receiveShadow=true;scene.add(claws)
 scene.add(tower)
 // Capture the actual sky, marshes and launch complex for the steel skin.
 const target=new T.WebGLCubeRenderTarget(/*@desktop*/globalThis.spaceuVisuals?globalThis.spaceuVisuals.probe:/*@end*/lightDevice?128:384,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const probe=new T.CubeCamera(1.5,52000,target)
 probe.position.set(-8,86,0);probe.update(renderer,scene)
 scene.environment=target.texture;scene.environmentIntensity=.86
 renderer.shadowMap.enabled=true
 // The sun and launch complex are fixed. Reuse that shadow map during
 // inspection and when no moving hardware crosses the ground shadow volume.
 renderer.shadowMap.autoUpdate=false
 let shadowPose=-1,finAngle=0
 const vegetation=[]
 district.traverse(node=>{
   if(node.name==='Dune scrub / marsh canopy'||node.name==='Low windswept salt grass'/*@desktop*/||node.name==='Salt scrub / first returns'/*@end*/)vegetation.push(node)
 })
/*@desktop*/ const steel=visuals?.enhanceSteel(T,rocket,ship,booster)
/*@end*/ scene.add(rocket)
 let exhibit
 const effects=makeFX(scene,rocket,ship)
 const feeds=makeFeed(renderer,scene,ship,rocket/*@desktop*/,booster/*@end*/),glass=makeGlass(renderer)
 const orbit=makeOrbit(scene,rocket,booster,ship,sun,fill,sunDir,[district,mount,tower]/*@desktop*/,{...planet,laguna:coast.laguna}/*@end*/)/*@desktop*/
 let solarEpoch=0
 function setDaylight(stage){
   const epoch=stage===4?380:stage===7?80947:stage===8?81129:0
   if(epoch===solarEpoch)return
   solarEpoch=epoch
   localSun.fromArray(visuals.sunlight(epoch))
   sunDir.copy(localSun).applyQuaternion(district.quaternion)
   coast.setSky(...air.setSun(sunDir,epoch,skyMap))
   shadowPose=-1
 }
/*@end*/
 let w,h,ar,dpr,small,quality=1,slow=0,fast=0
 function resize(){
   w=innerWidth;h=innerHeight;ar=w/h;small=ar<1.09;cam.aspect=ar
   dpr=/*@desktop*/globalThis.spaceuVisuals?.dpr(w,h)??/*@end*/Math.min(devicePixelRatio,Math.sqrt((lightDevice?2440000:4200000)/(w*h)),2)*quality
/*@desktop*/   if(visuals)dpr=visuals.output(w,h,dpr,!!cinema)
/*@end*/   renderer.setPixelRatio(dpr);renderer.setSize(w,h,false)
 }
 // Only resize the 3D buffer. HUD text, control hit targets and the
 // 120 Hz integrator are independent of rendering quality.
 function adapt(delta){
/*@desktop*/   if(globalThis.spaceuVisuals){
     if(globalThis.spaceuVisuals.adapt(delta))resize()
     return
   }
/*@end*/   if(delta<=0)return
   slow=delta>.038?slow+delta:Math.max(0,slow-delta*.7)
   fast=delta<.021?fast+delta:Math.max(0,fast-delta*3)
   const next=slow>1.25?Math.max(.59,quality-.14):fast>7?Math.min(1,quality+.07):quality
   if(Math.abs(next-quality)>.001){quality=next;slow=fast=0;resize()}
 }
 /*@desktop*/if(globalThis.spaceuVisuals){
   globalThis.spaceuVisuals.attach(scene,sun,()=>{shadowPose=-1;resize()})
 }else /*@end*/resize();window.addEventListener('resize',resize)
 const aim=V(),pos=V()
 // Orbit targets share the same world and camera as flight. Damped drag and
 // pinch work without importing external controls or interrupting the sim.
 let yaw=.44,pitch=.08,radius=153,az=yaw,el=pitch,distTo=radius,focus=117,goalY=117,prevTime=-1,pan=0,panTarget=0
 const pointers=new Map()
 function preset(k=0){
   const p=[[3.73,.49,230,74],[-.41,.046,99,110.8],[.03,1.501,34.5,81.2],[1.43,-1.184,9.74,16.03],[1.34,-.58,37.5,37],[2.807,.314,461,66],[-.10,1.105,1260,14],[79*PI/180,62*PI/180,151,110.55],[-Math.atan2(161,178)+.62025,Math.atan2(37,Math.hypot(161,178)),Math.hypot(161,178,37),-1],[-.41,.209,12.2,125.42],[.324,.41,9.4,0],[0,0,10,0]][k]
   pointers.clear()
   const hardCut=selected===3||k===3||selected===2||k===2||selected===4||k===4||selected>=7||k>=7
   selected=k
   if(hardCut){yaw=p[0];pitch=p[1];radius=p[2];focus=p[3];pan=0}
   az=yaw+Math.atan2(Math.sin(p[0]-yaw),Math.cos(p[0]-yaw))
   el=p[1];distTo=p[2];goalY=p[3];panTarget=k===6?1:0
 }
 const zoomRange=x=>selected===10?clip(x,5.1,36):selected===9?clip(x,6.25,85):selected===8?clip(x,32,675):selected===3?clip(x,6.5,11.5):clip(x,selected===2?24:selected===1||selected===4?26:44,2050)
 const touring=()=>document.body.dataset.play==='explore'&&selected!==11
 canvas.addEventListener('pointerdown',e=>{
   if(!touring())return
   canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])
 })
 function pinch(){const [a,b]=pointers.values();return Math.hypot(a[0]-b[0],a[1]-b[1])}
 canvas.addEventListener('pointermove',e=>{
   const p=pointers.get(e.pointerId)
   if(!p||!touring())return
   const start=pointers.size===2?pinch():0
   pointers.set(e.pointerId,[e.clientX,e.clientY])
   if(start>0)distTo=zoomRange(distTo*start/Math.max(1,pinch()))
   else {
     az-=(e.clientX-p[0])*4/w
     el=clip(el+(e.clientY-p[1])*2.25/h,selected===3?-1.551:-1.28,selected===3?-.89:1.55)
   }
 })
 for(const type of ['pointercancel','pointerup','lostpointercapture'])canvas.addEventListener(type,e=>pointers.delete(e.pointerId))
 canvas.addEventListener('wheel',e=>{
   if(!touring())return
   e.preventDefault();distTo=zoomRange(distTo*Math.exp(clip(e.deltaY*(e.deltaMode? .037:.0019),-.36,.36)))
 },{passive:false})
 function frame(s,time,menu,view,post=0,explore=false,inspection){
   const touch=!!navigator.maxTouchPoints||globalThis.matchMedia?.('(pointer:coarse)')?.matches
   const specimen=explore&&selected===10,sequence=explore&&selected===11
   cam.up.set(0,1,0)
   if(exhibit)exhibit.visible=specimen
   if(specimen||sequence){
     // Preview uses the same ship, lighting, mechanism and deployment clock
     // as mission 05, without creating a campaign attempt.
     const t=inspection?.t??time
     s={...s,stage:5,isShip:true,t,h:275000,v:7800,x:0,z:0,ax:0,az:0,power:0,rot:77*Math.PI/180,lit:false,eventT:sequence?0:-1}
     if(sequence)s.h=coastReadout(missionTime(s)).altitude
     time=t;menu=false;explore=false
   }
   const stage=menu?0:s.stage||0
/*@desktop*/   if(visuals){setDaylight(stage);air.overflight?.(null);visuals.payloadGain=1}
/*@end*/   const remote=orbit.tune(stage,s,time,post)/*@desktop*/
   steel?.(stage,s,remote,visuals.daylight)/*@end*/
   const airborne=stage!==0&&stage!==4&&stage!==8
   let rollCam=0
   const won=s.done==='caught'||s.done==='win', failed=s.done&&!won
   const impact=airborne?s.done==='tower'||s.done==='heat':['speed','tower','arm','drift','lean','ignition'].includes(s.done)
   const exp=won?Math.exp(-post*5):1
   const showroom=menu&&(explore||!s.isShip)
   const solo=!showroom&&s.isShip,grid=explore&&selected===2,throat=explore&&selected===3
   const showUpper=!!(throat&&inspection?.upper)
   booster.userData.engineDetail(throat&&!showUpper)
   ship.userData.engineDetail(showUpper)
   const far=stage===7&&s.h>2780
   // In the fin inspection isolate the booster from the tower arms.
   tower.visible=!remote&&!grid&&!showUpper
   const offset=(grid&&inspection?.deflect) ? .356 : 0
   finAngle=grid?finAngle+(offset-finAngle)*(1-Math.exp(-9*clip(time-prevTime,0,.1))):0
   const poseKey=remote?0:showUpper?7:showroom?(grid?2+finAngle:1):far?3:stage===7||stage===1&&s.h>578?4:5
   renderer.shadowMap.needsUpdate=poseKey!==shadowPose||poseKey===5
   shadowPose=poseKey
   for(const canopy of vegetation)canopy.visible=!far
   const arm=solo?14:30
   const px=s.x+arm*s.ax,pz=s.z+arm*s.az,py=s.h+100
   const drop=impact?Math.min(32,Math.max(0,-s.v)*post*.48+4.6*post*post):0
   if(showroom){
     rocket.position.set(0,STAND,0);rocket.rotation.set(0,0,0)
   }else{
     rocket.position.set(px+(impact?Math.min(15,post*(s.vx-2)):0),py-drop-(won?.05*(1-exp):0),pz)
     rocket.rotation.set(s.az*exp,0,-s.ax*exp+(impact?.42*clip(post*post*.45):0),'ZXY')
   }
   if(stage===8&&s.flip){
     rocket.rotation.set(s.az||0,0,-s.rot-(s.done==='spin'?s.omega*post:0),'ZXY')
     rocket.position.add(V(0,13.5,0).applyQuaternion(rocket.quaternion))
     rocket.position.y-=13.5
   }
   booster.userData.retract(stage===2&&s.eventT>=0?clip((s.t-s.eventT)*3):stage===3||stage===4||grid||throat?1:0)
   booster.visible=!solo&&!showUpper
   // Translate the commanded return tilt into rotation about each radial
   // shaft. Neutralise once supported. Ascent always uses the open grid.
   const control=stage===4?exp*2.5:0
   booster.userData.setFins(grid?finAngle:s.az*control,grid?-finAngle:s.ax*control)
   ship.visible=solo||showroom&&!grid&&(!throat||showUpper)
   ship.position.y=solo?-PIN:5.5
   ship.userData.setFlaps(solo?s.az*1.8:0,solo?s.ax:.0,solo?.76*(s.flip?1-clip(s.rot/1.2):1):.0)
   tower.userData.park(showroom||stage===1)
   tower.userData.close(showroom?0:s.arm)
   claws.visible=showroom||stage===1
   // Release the hold-downs before the skirt passes the launch table.
   const release=stage===1&&s.lit?clip(s.h/.28+(s.t-s.wait)*6):0
   claws.scale.set(1+release*.16,1,1+release*.16)
   const baseY=showUpper?STAND+5.5:14.6
   berth.position.y=baseY-5.55;sideLamp.position.y=baseY-2.6
/*@desktop*/   if(visuals&&throat){
     berth.position.set(.83,baseY-5.55,1.75)
     sideLamp.position.set(-3.2,baseY-2.6,-1.7)
   }
/*@end*/   berth.intensity=throat?101:0;sideLamp.intensity=throat?45:0
   rocket.visible=!(impact&&post>2.8)
   let cx=.5,cy=.5
   cam.fov=40
   if(specimen){
     if(!exhibit){exhibit=makeSatellite();scene.add(exhibit)}
     rocket.visible=false
     const damper=1-Math.exp(-13*clip(time-prevTime,.001,.1));prevTime=time
     yaw+=(az-yaw)*damper;pitch+=(el-pitch)*damper;radius+=(distTo-radius)*damper
     const range=radius*Math.max(1,1.38/ar)
     aim.set(0,0,0)
     pos.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(range)
     cam.fov=39;cy=small?.452:.49
     rollCam=-.077
   }else if(explore){
     const damper=1-Math.exp(-9*clip(time-prevTime,.001,.1));prevTime=time
     yaw+=(az-yaw)*damper;pitch+=(el-pitch)*damper;radius+=(distTo-radius)*damper
     focus+=(goalY-focus)*damper
     pan+=(panTarget-pan)*damper
     const shift=clip((radius-405)/600)*pan
     aim.set(3+shift*139,focus,-4+shift*161)
     const range=radius*(throat||selected===8?1:Math.max(1,(selected===2?.92:.631)/ar))
     const floor=selected===8?9:throat?1.7:selected===4?4:23
     const ang=Math.max(pitch,Math.asin(clip((floor-focus)/range,-1,1)))
     const dx=range*Math.cos(ang)
     if(throat||grid||selected===9||selected===1||selected===4||selected===7){aim.x=0;aim.z=0}
     if(selected===8){
       // Orbit a point just above the active swash rather than the rocket.
       aim.set(767,focus,456).applyQuaternion(district.quaternion)
       cam.fov=ar<.94?64:49
     }
     pos.set(aim.x-dx*Math.sin(yaw),focus+range*Math.sin(ang),aim.z+dx*Math.cos(yaw))
     if(throat){
       if(showUpper){aim.y+=baseY-14.6;pos.y+=baseY-14.6}
       cam.fov=2*Math.atan((small?.67:touch?.799:.737)*Math.max(1,1/ar))*180/PI
       cy=small?.445:touch?.464:.461
     }
     if(selected===9){cam.fov=44;cy=small?.431:.469}
     if(selected===4)cam.fov=72
     if(selected===7)cam.fov=20.2
     if(selected===1||selected===0||grid||selected===7)cy=.46
   }else if(menu){
     const zoom=small?1.78:1
     const dist=(solo?128:186)*zoom
     const r=(solo?3.65:.154)+.126*Math.sin(time*.078)
     const f=solo?py-12:83
     aim.set(solo?px+1:0,f,0);pos.set(aim.x-dist*Math.sin(r),f+dist*((solo?.124:small?-.18:-.347)+.014*Math.sin(time*.115)),dist*Math.cos(r))
     cx=small?.47:.647;cy=small?.315:.51;rollCam=small?.037:.113
     yaw=r;radius=dist/zoom;pitch=solo?.12:-.327;focus=f;prevTime=time;pan=0
   }else if(airborne){
     rollCam=orbit.flight(stage,s,view,time,post,cam,aim,pos,ar)
     cx=.492;cy=stage===5&&s.eventT>=0?(small?.451:.5):small?.425:lightDevice?.417:stage===1?.458:.475
   }else{
     const h=clip(s.h/140),d=clip((s.h-18)/80),u=clip((s.h-6)/37)
     const wmul=Math.max(small||lightDevice?1.23:1.061,.98/ar)
     const offset=failed||won?(small?0:.115)*clip((post-.8)*1.5):0
     cx=.486+offset;cy=small?.425:lightDevice?.406:.462
     if(view===0){
       const flip=solo&&s.flip?clip(s.rot/1.26):0
       const dist=(solo?113+25*d+22*h-40*flip:135+36*d+27*h)*wmul, yaw=solo?.42+.094*d-.407*flip:.44+.035*d
       aim.set(s.x*.7+2,py-(solo?12:30)-2*d,s.z*.7)
       pos.set(aim.x-Math.sin(yaw)*dist,aim.y+dist*(.13+.37*d+.53*flip),aim.z+Math.cos(yaw)*dist)
     }else if(view===1){
       aim.set(s.x*.72,py-(solo?12:31),s.z*.72)
       const dist=(solo?125+28*h:152+34*h)*wmul
       pos.set(aim.x+dist*.07,aim.y+dist*.03,aim.z+dist)
       cam.fov=34
     }else{
       aim.set(s.x*.35,py-(solo?11:21),s.z*.35)
       const dist=wmul*(88+35*u)
       pos.set(aim.x-dist*.14,aim.y+dist,aim.z+dist*.34)
       cam.fov=35
     }
     if(won&&post>0&&!small){
       const t=1-Math.exp(-post*.73)
       aim.y+=(solo?4:12)*t
       const dist=(solo?98:117)+26*(1-t)
       const a=solo?.28+.29*t:.33+.52*t
       pos.lerp(V(aim.x-Math.sin(a)*dist,aim.y+11,aim.z+Math.cos(a)*dist),t)
     }
     if(impact&&post>0) {
       const kick=1.8*Math.exp(-post*3.2)
       pos.x+=kick*Math.sin(109*post);pos.y+=kick*Math.cos(88*post)
     }
   }
/*@desktop*/   if(visuals&&stage&&!specimen&&!sequence){
     rollCam=visuals.trackingShot(s,post,view,cam,aim,pos,rollCam,ar)
   }
   if(visuals&&stage===5&&!specimen&&visuals.daylight<1){
     // Reuse inspection lights at the two edges of the dispenser. Colour,
     // falloff and relative positions stay fixed to the moving ship.
     const local=(lamp,x,y,z)=>lamp.position.set(x,y,z).applyQuaternion(ship.quaternion).add(ship.position)
        .applyQuaternion(rocket.quaternion).add(rocket.position)
     local(berth,4.7,37,-6.4)
     local(sideLamp,-4.7,36.4,-6.1)
     // Meter for the payload in eclipse (up to 1.8 stops). The regional
     // night lights and the sunlit cuts still use the same HDR pipeline.
     const shadow=1-visuals.daylight
     visuals.payloadGain=1+2.45*shadow
     berth.intensity=69*shadow
     sideLamp.intensity=44*shadow
   }
/*@end*/   // Retain centimetre-scale separation between paving and roads at altitude.
   cam.near=specimen?.085:remote?.7:stage===7?Math.min(39,pos.y*.046):throat?.18:explore&&radius<90?.23:clip(pos.y*.046,2.6,86)
   const flight=!!stage&&!sequence&&!specimen,watch=(stage===2||stage===5)&&s.eventT>=0/*@desktop*/
   if(visuals)visuals.lens=null/*@end*/
   if(flight){
     const g=instrumentLayout(w,h,touch,watch)/*@desktop*/
     if(visuals&&!visuals.cleanFlight)visuals.lens={w,h,g}/*@end*/
     const loss=Math.min(.39,(g.controls+g.depth*.84+g.bottom)*g.q/h)
     const usable=1-loss-g.top*g.q/h
     cy=g.top*g.q/h+usable*(.507+cy-(small?.425:lightDevice?.417:.46))
     if(stage===1&&touch&&view===0)cy+=small?.043:.034
     cam.fov=Math.atan(Math.tan(cam.fov*PI/360)*Math.min(1.38,1/(1-.81*loss)))*360/PI
   }
   const onBoard=stage===2&&view===1&&s.eventT<0
   if(onBoard){
     // Look down the heat shield toward the booster and the receding Earth.
     const mounted=(x,y,z)=>V(x,y,z).applyQuaternion(ship.quaternion).add(ship.position).applyQuaternion(rocket.quaternion).add(rocket.position)
     cam.up.copy(V(0,0,-1).applyQuaternion(ship.quaternion).applyQuaternion(rocket.quaternion))
     pos.copy(mounted(6.4,32.8,1.04))
     aim.copy(mounted(small?1.68:.2,14.9,small?1.72:2.18))
     cam.fov=small?95:55;cam.near=.18
     rollCam=small?1.02:.415
   }
/*@desktop*/   if(visuals&&!small&&view===1&&(stage===2||stage===6||stage===7)){
     rollCam=visuals.hullCamera(cam,ship,rocket,stage,ar,aim,pos)
   }
/*@end*/   cam.setViewOffset(w,h,(.5-cx)*w,(.5-cy)*h,w,h)
   cam.position.copy(pos);cam.lookAt(aim);if(rollCam)cam.rotateZ(rollCam)
   cam.updateMatrixWorld()
   effects.update(s,time,post,impact,menu,showroom,cam,stage)
   if(dual(s,view)&&renderer.setScissorTest){/*@desktop*/if(cinema)cinema(scene,cam,sun,true,(x=1,y=1)=>feeds(w*x,h*y,s,post,touch),small);else /*@end*/feeds(w,h,s,post,touch);glass(w,h,touch,true);return}
   if(!remote){coast.update(time,cam);air.update(time,cam/*@desktop*/,stage/*@end*/)}
   const exposure=renderer.toneMappingExposure
   if(onBoard)renderer.toneMappingExposure=.69
   try{/*@desktop*/if(cinema)cinema(scene,cam,sun,remote);else /*@end*/renderer.render(scene,cam)}finally{renderer.toneMappingExposure=exposure}
   if(flight)glass(w,h,touch,watch)
   else if(document.body.dataset.play==='explore')glass(w,h,touch,false,true)
 }
 function photo(){
   // Re-render on demand without preserving a large colour buffer all flight.
/*@desktop*/   if(cinema)cinema(scene,cam,sun,!sun.castShadow);else
/*@end*/   renderer.render(scene,cam)
   downloadPhoto(canvas,selected)
 }
 function upgrade(){
   return Promise.all([coast.upgrade(),loadCloseups?.().catch(()=>{})])
 }
/*@desktop*/ if(visuals?.prime){
   visuals.prepareMs=await visuals.prime(frame,document.getElementById('notice'))
   setDaylight(0)
   shadowPose=-1
 }
/*@end*/ return {frame,renderer,preset,adapt,upgrade,photo:downloadPhoto?photo:undefined}
}

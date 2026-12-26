import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tune,pixelRatio,createVisuals} from './visuals.js'
import {browserSource} from '../browser-source.mjs'
import * as T from 'three'
import {makeLaunchPlume} from './launch-plume.js'
import {makeCinema,feedPass} from './cinema.js'
import {sunlight,track,cameraEpoch} from './geography.js'
import {prime,primeInstruments,primeDescent,sample} from './prepare.js'
import {distanceAt,spacing,travel} from '../../src/payload.js'
import {pressure,primeEffects,createMixer} from '../../src/foley.js'
import {radiance} from './entry-heat.js'
import {makeOverflight} from './descent.js'
import {makeCloudHistory} from './cloud-history.js'
import {orbitLighting} from './planet.js'
import {frameStages,hullCamera,dispenserCamera,trackingShot} from './optics.js'
import {makeFlightPlumes,plumeState} from './engines.js'
import {createHash} from 'node:crypto'
import {deflateSync} from 'node:zlib'
import {decode,inflate,surveyMesh,scrubCells,tuftCells,addTufts} from './estuary.js'
import {structures} from './harbor.js'
import {servicePaving} from './estuary.js'
import {addSite} from '../../src/site.js'
import {padRange} from '../../src/survey.js'
function rig(){
 const dataset={},host={platform:'mac',mode:'auto',gpuTier:'high',refreshHz:120}
 let update,redraws=0
 const api=createVisuals({document:{documentElement:{dataset}},devicePixelRatio:2,__SPACEU_HOST__:host,
  addEventListener:(key,f)=>{assert.equal(key,'spaceu-host');update=detail=>f({detail:{...host,...detail}})}})
 api.bind({getContext:()=>({MAX_RENDERBUFFER_SIZE:1,getParameter:x=>x===1?8192:[8192,8192],getExtension:()=>null}),
  capabilities:{maxTextureSize:8192,getMaxAnisotropy:()=>16},shadowMap:{}})
 const light={shadow:{mapSize:{set(x,y){this.x=x;this.y=y}}}}
 const map={isTexture:true,generateMipmaps:true,anisotropy:4}
 api.attach({traverse:visit=>visit({material:{uniforms:{aerial:{value:map}}}})},light,()=>redraws++)
 return {api,dataset,update,light,map,count:()=>redraws}
}
test('native DPI, GPU limits and display budgets are respected even on 8K',()=>{
 const q=tune({mode:'quality'})
 assert.equal(pixelRatio(q,1920,1080,2,8192),2.25)
 assert.equal(pixelRatio(tune({gpuTier:'high'}),1920,1080,2,8192),2)
 assert.ok(pixelRatio(q,1920,1080,1,8192)>1)
 for(const [w,h] of [[7680,4320],[1920,1200],[3440,1440],[9000,540]]){
  const p=pixelRatio(q,w,h,2,4096)
  assert.ok(p*w<=4096.01&&p*h<=4096.01&&w*h*p*p<=q.pixels+1)
 }
 assert.equal(tune({mode:'quality'},true).profile,'low')
})
test('Retina resolves once to display pixels, retaining the larger HDR scene and native HUD',()=>{
 const {api,update}=rig()
 update({mode:'quality'})
 const w=1728,h=1084,d=api.dpr(w,h)
 assert.equal(api.output(w,h,d,true),2)
 assert.deepEqual([api.sceneWidth,api.sceneHeight],[3672,2303])
 assert.equal(api.dpr(1440,894),2.25)
 assert.equal(api.dpr(1920,1080),2)
 assert.equal(api.hud(w,h),2)
 assert.equal(api.output(w,h,d,false),d)
 assert.equal(api.output(w,h,1.72,true),1.72)
 update({platform:'win',mode:'quality'})
 assert.equal(api.dpr(w,h),2.25)
 assert.equal(api.output(w,h,2.25,true),2.25)
})
test('quality mode tolerates isolated long frames and responds to repeated small misses',()=>{
 const {api,update}=rig()
 update({mode:'quality'})
 for(let i=0;i<600;i++)api.adapt(i%90===0?.048:1/60)
 assert.equal(api.scale,1)
 for(let i=0;i<180;i++)api.adapt(1/54)
 assert.ok(api.scale<1&&api.scale>.93)
 for(let i=0;i<860;i++)api.adapt(1/60)
 assert.equal(api.scale,1)
})
test('Retina quality recovers after a busy pass even with variable refresh jitter',()=>{
 const {api,update}=rig()
 update({mode:'quality'})
 const w=1728,h=1084
 const resize=()=>api.output(w,h,api.dpr(w,h),true)
 assert.equal(resize(),2)
 const frames=(count,...times)=>{
   const changes=[]
   for(let i=0;i<count;i++)if(api.adapt(times[i%times.length]*.001)){
     resize()
     changes.push([api.sceneWidth,api.sceneHeight])
   }
   return changes
 }
 assert.deepEqual(frames(360,13,19),[])
 assert.deepEqual(frames(360,17,19),[[3456,2168]])
 // A brief lull cannot trigger a rebound or another costly allocation.
 assert.deepEqual(frames(180,13,19),[])
 assert.deepEqual(frames(360,13,19),[[3672,2303]])
 assert.equal(api.scale,1)
 assert.equal(api.hud(w,h),2)
})
test('quality keeps reducing workload during genuine stalls and clears history on profile changes',()=>{
 const {api,update}=rig()
 update({mode:'quality'})
 const w=1728,h=1084
 api.dpr(w,h)
 for(let i=0;i<240;i++)api.adapt(.027)
 assert.ok(api.scale<.8&&api.scale>=.55)
 for(let i=0;i<260;i++)api.adapt(.016)
 update({mode:'quality',lowPower:true})
 for(let i=0;i<360;i++)api.adapt(1/30)
 assert.equal(api.scale,1)
 update({mode:'quality'})
 for(let i=0;i<600;i++)api.adapt((i%2?14:19)*.001)
 assert.equal(api.scale,1)
})
test('Mac flight clock uses elapsed time, drops stale replies and falls back once',async()=>{
 let posted=0,respond,expire,scheduled=[],ticks=[],now=0
 const tick=stamp=>ticks.push(stamp)
 const host={platform:'mac',mode:'quality',refreshHz:120,gpuTier:'high',scale:2}
 const win={document:{documentElement:{dataset:{}}},performance:{now:()=>now},__SPACEU_HOST__:host,
   requestAnimationFrame:f=>scheduled.push(f),addEventListener(){},
   webkit:{messageHandlers:{displayTick:{postMessage(body){
     assert.equal(body,'flight')
     posted++
     return new Promise(resolve=>{respond=resolve})
   }}}},
   setTimeout(f){expire=f;return 1},clearTimeout(){expire=null}}
 const v=createVisuals(win)
 let flushes=0
 const gl={MAX_RENDERBUFFER_SIZE:1,getParameter:x=>x===1?8192:[8192,8192],getExtension:()=>null,flush:()=>flushes++}
 v.bind({getContext:()=>gl,capabilities:{maxTextureSize:8192,getMaxAnisotropy:()=>16}})
 v.schedule(tick,'play')
 assert.equal(posted,1)
 now=75
 respond(true);await Promise.resolve()
 assert.equal(expire,null)
 assert.equal(v.nativeSample,75)
 v.painted()
 assert.equal(flushes,1)
 assert.deepEqual(ticks,[75])
 v.schedule(tick,'demo')
 expire();respond(true);await Promise.resolve()
 assert.equal(scheduled.length,1)
 scheduled.shift()(194)
 assert.equal(v.nativeSample,null)
 v.painted()
 assert.equal(flushes,1)
 assert.deepEqual(ticks,[75,194])
 v.schedule(tick,'replay')
 respond(false);await Promise.resolve()
 scheduled.shift()(226)
 assert.deepEqual(ticks,[75,194,226])
 v.schedule(tick,'map')
 scheduled.shift()(242)
 assert.equal(posted,3)
 for(const opts of [{platform:'windows'},{mode:'performance'},{mode:'auto'},
     {refreshHz:48},{thermal:'serious'},{lowPower:true}]){
   const other=createVisuals({...win,__SPACEU_HOST__:{...host,...opts}})
   other.schedule(tick,'play')
   assert.equal(scheduled.length,1)
   scheduled.shift()(258)
 }
 assert.equal(posted,3)
})
test('a missing or failed frame bridge always resumes normal animation callbacks',async()=>{
 let scheduled=0,delivered=0
 const host={platform:'mac',mode:'quality',refreshHz:120,scale:2}
 for(const tick of [undefined,{postMessage(){throw Error('unavailable')}},{postMessage:()=>Promise.reject(Error('closed'))}]){
   const win={document:{documentElement:{dataset:{}}},__SPACEU_HOST__:host,addEventListener(){},
     requestAnimationFrame:f=>{scheduled++;f(32)},setTimeout,clearTimeout,webkit:{messageHandlers:{displayTick:tick}}}
   createVisuals(win).schedule(ms=>{assert.equal(ms,32);delivered++},'play')
   await Promise.resolve()
 }
 assert.equal(scheduled,3)
 assert.equal(delivered,3)
})
test('host changes adjust real textures and shadow buffers, including thermal protection',()=>{
 const {api,dataset,update,light,map,count}=rig()
 assert.equal(api.profile,'high')
 assert.equal(light.shadow.mapSize.x,6144)
 assert.equal(map.anisotropy,16)
 let disposed=false
 light.shadow.map={dispose(){disposed=true}}
 update({lowPower:true})
 assert.ok(disposed)
 assert.equal(api.profile,'low')
 assert.equal(map.anisotropy,4)
 assert.equal(light.shadow.mapSize.x,2560)
 update({mode:'quality',lowPower:true})
 assert.equal(api.profile,'high')
 update({mode:'quality',thermal:'serious'})
 assert.equal(api.profile,'low')
 update({mode:'performance'})
 assert.equal(dataset.spaceuMode,'performance')
 assert.equal(count(),5)
 api.painted()
 assert.equal(api.frames,1)
 assert.equal(dataset.spaceuDesktop,'ready')
})
test('sustained slow frames lower GPU workload, not HUD or simulation; quality recovers',()=>{
 const {api}=rig()
 const start=api.dpr(1560,960),hud=api.hud(1560,960),clouds=api.cloudPixels
 for(let i=0;i<200;i++)api.adapt(.05)
 assert.ok(api.scale>=.55&&api.scale<.8)
 assert.ok(api.dpr(1560,960)<start&&api.cloudPixels<clouds)
 assert.equal(api.hud(1560,960),hud)
 for(let i=0;i<8000;i++)api.adapt(1/120)
 assert.equal(api.scale,1)
})
test('performance mode respects actual callback cadence and responds to severe stalls',()=>{
 const {api,update}=rig()
 update({mode:'performance'})
 for(const hz of [60,120,60])for(let i=0;i<600;i++)api.adapt(1/hz)
 assert.equal(api.scale,1)
 for(let i=0;i<40;i++)api.adapt(2)
 assert.equal(api.scale,1)
 for(let i=0;i<40;i++)api.adapt(.14)
 assert.ok(api.scale<1)
})
test('survey axes point east, up and south for afternoon liftoff and next-day catch',()=>{
 for(const [seconds,az,el] of [[0,223,26.1],[380,224.2,25.1],[81129,202.9,37.0]]){
   const [x,y,z]=sunlight(seconds)
   assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-6)
   assert.ok(Math.abs(360+Math.atan2(x,-z)*180/Math.PI-az)<.15)
   assert.ok(Math.abs(Math.asin(y)*180/Math.PI-el)<.15)
 }
})
test('orbital surface uses the December Earth atlas with an orthonormal geographic frame',()=>{
 const hash=createHash('sha256').update(readFileSync('geo/december.jpg')).digest('hex')
 assert.equal(hash,'a9f0088972dee0254610af851c4d6838ca3f2cf79176987e0a5713e2c15ec042')
 for(const stage of [2,3,5,6]){
   const m=new T.Matrix3().fromArray(track(stage,300))
   assert.ok(Math.abs(m.determinant()-1)<1e-6)
   const check=m.clone().transpose().multiply(m)
   check.elements.forEach((x,i)=>assert.ok(Math.abs(x-(i%4===0?1:0))<1e-6))
 }
 const [, , ,x,y,z]=track(2,0)
 assert.ok(Math.abs(Math.atan2(y,x)*180/Math.PI+97.16)<.01)
 assert.ok(Math.abs(Math.asin(z)*180/Math.PI-26)<.01)
})
test('quality mode retains the high budget at 60 Hz while respecting power policy',()=>{
 assert.equal(tune({mode:'quality',refreshHz:120}).target,60)
 assert.equal(tune({mode:'quality',refreshHz:48}).target,48)
 assert.equal(tune({mode:'quality',refreshHz:120,lowPower:true}).target,30)
 const {api,update}=rig()
 update({mode:'quality'})
 for(let i=0;i<600;i++)api.adapt(1/60)
 assert.equal(api.scale,1)
 for(let i=0;i<50;i++)api.adapt(1/39)
 assert.ok(api.scale<1)
})

test('local, regional and night imagery survives bundling with desktop-only attribution',()=>{
 const desktop=readFileSync('build/desktop/index.html','utf8')
 for(const [name,sha] of Object.entries({
   laguna:'b5d7e5e81259a88d91399709b35377d29771d933d3e87be8d19bfd6de769daa5',
   gulf:'f1def481390be70b5115a0bba7e01ed9315e20b163bb93fec6f9f6686fca53f7',
   lights:'d87de751a264e4f8ff69c68de5dab9606daee87a6f15ae743c93200743bd7ec1'
 })){
   const content=readFileSync('geo/'+name+'.jpg')
   assert.equal(createHash('sha256').update(content).digest('hex'),sha)
   assert.ok(desktop.includes(content.toString('base64')),name)
   assert.ok(!desktop.includes('@'+name+'.jpg@'))
 }
})

test('deployment cuts move from eclipse to daylight, with no phase jump inside a shot',()=>{
 const globe={material:{uniforms:{earthFrame:{value:new T.Matrix3()},solar:{value:new T.Vector3()},daylight:{},leg:{}}}}
 const dir=new T.Vector3()
 const lighting=seconds=>{
   const s=sample(5,seconds)
   const e=cameraEpoch(5,s)
   assert.ok(Math.abs(cameraEpoch(5,s,.1)-e-.1)<1e-6)
   const level=orbitLighting(globe,5,s,0,s.t*7.717+296,dir)
   assert.ok(Math.abs(dir.length()-1)<1e-6)
   assert.ok(globe.material.uniforms.solar.value.equals(dir))
   assert.equal(globe.material.uniforms.daylight.value,level)
   return level
 }
 assert.equal(lighting(19),0)
 assert.equal(lighting(22),0)
 assert.equal(lighting(27),1)
})

test('cumulus follows wind and camera motion, resamples exposed edges and discards discontinuous history',()=>{
 const full=new T.WebGLRenderTarget(1001,608,{depthBuffer:false})
 const layer=new T.Scene(),cam=new T.PerspectiveCamera(42,1.6,1,52000)
 cam.position.set(3,200,-120);cam.lookAt(0,255,0)
 cam.setViewOffset(1620,1024,24,-91,1620,1024)
 const passes=[]
 let to
 const renderer={setRenderTarget(target){to=target},render(scene,camera){
   assert.equal(camera,cam)
   const m=scene.children[0]?.material,u=m?.uniforms
   assert.notEqual(u?.historyAir?.value,to.texture)
   if(m)assert.equal(m.fragmentShader.includes('#define STAGGERED_CLOUDS'),m.name==='Staggered cumulus')
   passes.push([scene===layer?'full':m.name,to.width,to.height,u])
 }}
 const render=makeCloudHistory(T,renderer,'',{},full)
 const at=(t,stage=8,enabled=true)=>{
   cam.updateMatrixWorld()
   passes.length=0
   return render(cam,stage,t,layer,enabled)
 }
 const refresh=()=>{
   assert.equal(passes.length,1)
   assert.equal(passes[0][0],'full')
 }
 assert.equal(at(10),full.texture);refresh()
 cam.position.x+=.24;cam.position.z-=.07
 const initial=at(10.02)
 assert.notEqual(initial,full.texture)
 assert.deepEqual(passes.map(a=>a.slice(0,3)),[['Staggered cumulus',501,608],['Wind-relative cloud resolve',1001,608]])
 const u=passes[1][3]
 assert.ok(u.travel.value.length()<1e-10)
 assert.equal(u.historyAir.value,full.texture)
 const parity=u.parity.value
 assert.equal(at(10.04),full.texture)
 assert.equal(u.historyAir.value,initial)
 assert.notEqual(u.parity.value,parity)
 assert.ok(Math.abs(u.travel.value.x+.24)<1e-10)
 assert.ok(Math.abs(u.travel.value.z-.07)<1e-10)
 cam.rotateY(Math.PI/3);at(10.06);refresh()
 cam.position.x+=30;at(10.08);refresh()
 full.setSize(1000,614);at(10.10);refresh()
 at(10.12,4);refresh()
 at(2,4);refresh()
 at(2.14,4);refresh()
 at(2.16,4,false);refresh()
 at(2.18,4);refresh()
 at(2.20,7);refresh()
 cam.position.y=1400;at(2.22,8);at(2.24,8);refresh()
})

test('cloud and thermal passes have the correct lifetime across stages',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const update=makeOverflight(T,scene,new T.BoxGeometry(1,1,1),'',new T.Texture())
 camera.position.y=15000
 assert.equal(update(camera),true)
 assert.equal(update(null),false)
 assert.equal(scene.children[0].visible,false)
 camera.position.y=800
 assert.equal(update(camera),false)
 const peak=sample(6,1),middle=sample(6,5),low=sample(6,14)
 assert.ok(radiance(peak)>.6&&radiance(middle)<radiance(peak))
 assert.ok(low.heat>middle.heat)
 assert.equal(radiance(low),0)
 assert.equal(radiance(sample(7,1)),0)
})

test('preparing effects preserves the ignition samples and starts no audio sources',()=>{
 const mix=createMixer({
   createGain:()=>({gain:{},connect(){}}),
   createDynamicsCompressor:()=>({threshold:{},knee:{},ratio:{},attack:{},release:{},connect(){}}),
   createBuffer(channels,n,sampleRate){
     assert.equal(channels,1)
     const track=new Float32Array(n)
     return {getChannelData:()=>track,sampleRate}
   }
 })
 assert.throws(()=>primeEffects(0,0),RangeError)
 for(let i=0;i<11;i++)primeEffects(i,11)
 for(const name of ['core','ignition','jet','air','shock','plasma']){
   const {pcm,rate}=pressure(name),buffer=mix.prepare(name)
   assert.equal(buffer.sampleRate,rate)
   assert.deepEqual(buffer.getChannelData(0),pcm)
   assert.equal(mix.prepare(name),buffer)
 }
})

test('descent briefing primes a fresh overhead pass at each difficulty without advancing the flight',()=>{
 const seen=[]
 for(const level of [0,1,2,0]){
   primeDescent((state,time,menu,view)=>{
     assert.deepEqual([state.stage,state.t,state.h,state.limit,time,menu,view],[7,0,12000,[32,24,18][level],0,false,2])
     assert.ok(!seen.includes(state))
     seen.push(state)
     state.h=0
   },level)
 }
 assert.equal(seen.length,4)
})

test('instrument warmup uses isolated flights, restores the canvas and clears it even if a paint fails',()=>{
 const port=Object.freeze({q:1.25}),live=sample(8,3)
 const m=Object.freeze({stage:8,s:live,level:1,screen:'home',view:1,age:7,practice:true})
 const before=structuredClone(live),calls=[],stages=[]
 const ctx={canvas:{},save(){calls.push('save')},scale(...xy){calls.push(xy)},
   restore(){calls.push('restore')},clearRect(...rect){calls.push(rect)}}
 const paint=(c,w,h,f)=>{
   assert.equal(c,ctx)
   assert.deepEqual([w,h],[1152,720])
   assert.equal(f.port,port)
   assert.notEqual(f.s,live)
   assert.deepEqual([f.stage,f.level,f.screen,f.view,f.age,f.practice],[f.s.stage,0,'demo',0,0,false])
   stages.push(f.stage)
 }
 assert.ok(primeInstruments(ctx,paint,m,port,1440,900,2)>=0)
 assert.deepEqual(stages,[1,2,5,6])
 assert.deepEqual(live,before)
 assert.deepEqual(calls,['save',[2.5,2.5],'restore',[0,0,2880,1800]])
 calls.length=0
 assert.throws(()=>primeInstruments(ctx,()=>{throw Error('HUD')},m,port,1440,900,1),/HUD/)
 assert.deepEqual(calls,['save',[1.25,1.25],'restore',[0,0,1440,900]])
})

test('loading prepares all stages including the interstage flash and restores its label',async()=>{
 const shot=[],notice={textContent:'load'}
 globalThis.document={documentElement:{lang:'en'}}
 try{
   await prime((s,t,menu,view)=>{
     assert.equal(t,s.t);assert.equal(menu,false)
     shot.push({...s,view})
   },notice)
   assert.equal(new Set(shot.map(s=>s.stage)).size,8)
   for(const k of [2,4,7,8])assert.ok(shot.some(s=>s.stage===k&&s.view===1))
   assert.equal(notice.textContent,'load')
   assert.ok(shot.some(s=>s.stage===2&&s.eventT>=0&&s.t-s.eventT<.83))
   assert.ok(shot.some(s=>s.stage===5&&s.eventT>=0))
   assert.ok(shot.some(s=>s.stage===6&&s.view===1&&radiance(s)>.6))
   await assert.rejects(prime(()=>{throw Error('shader')},notice),/shader/)
   assert.equal(notice.textContent,'load')
 }finally{delete globalThis.document}
})

test('split feed never leaves its larger render target viewport on the Retina drawable',()=>{
 const view=new T.Vector4(0,0,1728,1084),box=new T.Vector4(8,9,130,121)
 let enabled=false
 const draw=feedPass(T,{getViewport:v=>v.copy(view),getScissor:v=>v.copy(box),
   setViewport:v=>view.copy(v),setScissor:v=>box.copy(v),
   getScissorTest:()=>enabled,setScissorTest:value=>{enabled=value}})
 const feed=(x,y)=>{
   view.set(0,0,1728*x,1084*y)
   box.set(915,0,920,1152)
   enabled=true
   assert.equal(view.z,1836)
 }
 const check=()=>{
   assert.deepEqual(view.toArray(),[0,0,1728,1084])
   assert.deepEqual(box.toArray(),[8,9,130,121])
   assert.equal(enabled,false)
 }
 draw(feed,3672/3456,2303/2168);check()
 assert.throws(()=>draw((x,y)=>{feed(x,y);throw Error('feed')},3672/3456,2303/2168),/feed/)
 check()
})

test('camera falls back when floating point framebuffers are unavailable',()=>{
 const dataset={}
 globalThis.document={documentElement:{dataset}}
 try{
   const r={getContext:()=>({}),extensions:{has:()=>false}}
   assert.equal(makeCinema(T,r,{}),null)
   assert.equal(dataset.spaceuCamera,'direct')
 }finally{delete globalThis.document}
})
test('nozzle wake follows the booster, resets after launch and limits steam instances',()=>{
 const scene=new T.Scene(),booster=new T.Group(),cam=new T.PerspectiveCamera(40,1,1,5000)
 const v=globalThis.spaceuVisuals={scale:1,profile:'high'}
 try{
   scene.add(booster)
   cam.position.set(0,0,300);cam.updateMatrixWorld()
   const plume=makeLaunchPlume(scene,booster,new T.PlaneGeometry(),new Float32Array(65536).fill(.33))
   const update=()=>plume.update({lit:true,t:6,wait:1,h:125},6,1,1,cam,0)
   const dust=scene.getObjectByName('Deluge steam and ejecta')
   update()
   assert.equal(dust.geometry.instanceCount,72)
   assert.ok(v.wake.radius>0)
   const x=v.wake.from.x
   booster.position.x+=25
   v.profile='low'
   update()
   assert.equal(dust.geometry.instanceCount,32)
   assert.ok(v.wake.from.x>x)
   plume.hide()
   assert.equal(v.wake.radius,0)
   assert.equal(dust.visible,false)
 }finally{delete globalThis.spaceuVisuals}
})
test('return spray preserves world positions and sunlight across cameras and clears after shutdown',()=>{
 const scene=new T.Scene(),booster=new T.Group(),ship=new T.Group()
 const dir=new T.Vector3(...sunlight(380))
 const v=globalThis.spaceuVisuals={scale:1,profile:'high',sunDir:dir.clone()}
 try{
   scene.add(booster,ship)
   const plume=makeLaunchPlume(scene,booster,new T.PlaneGeometry(),new Float32Array(65536).fill(.45),ship)
   const dust=scene.getObjectByName('Deluge steam and ejecta')
   const {particle,life}=dust.geometry.attributes
   const s={stage:4,lit:true,t:9,wait:1,h:2,x:1.1,z:-1.7}
   const cam=new T.PerspectiveCamera(44,1.6,.18,52000)
   const update=(post=0)=>plume.update(s,s.t+post,1,1,cam,post)
   const cells=[]
   for(const pos of [[-143,57,250],[-11,201,33]]){
     cam.position.set(...pos)
     cam.lookAt(0,75,0)
     cam.updateMatrixWorld()
     update()
     assert.ok(dust.visible)
     const sun=dust.material.uniforms.viewSun.value.clone().transformDirection(cam.matrixWorld)
     assert.ok(sun.distanceTo(dir)<1e-6)
     const all=[]
     let dist=Infinity
     for(let i=0;i<dust.geometry.instanceCount;i++){
       const p=new T.Vector3().fromBufferAttribute(particle,i)
       const r=p.distanceToSquared(cam.position)
       assert.ok(r<=dist+.01&&p.y>0&&particle.getW(i)>0)
       assert.ok(life.getZ(i)>=0&&life.getZ(i)<=1)
       all.push(p)
       dist=r
     }
     cells.push(all.sort((a,b)=>a.x-b.x))
   }
   assert.equal(cells[0].length,72)
   assert.deepEqual(cells[0],cells[1])
   assert.deepEqual(v.sunDir,dir)
   update(4)
   assert.equal(dust.visible,false)
 }finally{delete globalThis.spaceuVisuals}
})

test('the tracking feed keeps both separating vehicles clear of the HUD and centre split',()=>{
 const rocket=new T.Group(),ship=new T.Group(),booster=new T.Group()
 rocket.add(ship,booster)
 rocket.position.set(9,5,14)
 ship.rotation.y=Math.PI/2
 const eye=new T.PerspectiveCamera(42,1,.18,52000)
 eye.position.set(-.37,.37,1)
 eye.lookAt(0,0,0)
 eye.rotateZ(-.18)
 const inspect=(part,y,r)=>{
   for(let i=0;i<8;i++){
     const theta=i*Math.PI/4
     const point=new T.Vector3(r*Math.cos(theta),y,r*Math.sin(theta))
     const {x,y:v,z}=part.localToWorld(point).project(eye)
     assert.ok(Math.abs(x)<.90&&Math.abs(v-.144)<.71&&z>0&&z<1,
       `projection ${x},${v},${z} at aspect ${eye.aspect} and offset ${ship.position.y}`)
   }
 }
 for(const ar of [.55,.80,8/9,1.17,1.59]){
   eye.setViewOffset(1000*ar,1000,0,72,1000*ar,1000)
   for(const angle of [58,66,75])for(const roll of [-.07,.07])for(const dy of [0,2,12,30,46,64]){
     rocket.rotation.set(roll,0,-angle*Math.PI/180,'ZXY')
     ship.position.y=5.5+dy
     booster.position.y=-dy*.4
     booster.rotation.set(0,Math.PI,-.097*dy/27)
     rocket.updateMatrixWorld()
     const pose=[ship,booster].map(p=>p.matrixWorld.clone())
     frameStages(eye,rocket,ship,booster)
     eye.updateMatrixWorld()
     inspect(ship,52.1,1)
     inspect(ship,44,6)
     inspect(ship,5,9)
     inspect(booster,-2,10)
     inspect(booster,-68,4.6)
     assert.deepEqual([ship.matrixWorld,booster.matrixWorld],pose)
   }
 }
})

test('reverse cameras keep the Gulf to port and the shallow solar path over the lagoon',()=>{
 const cam=new T.PerspectiveCamera(39,16/9,.1,20000)
 const survey=v=>v.applyAxisAngle(new T.Vector3(0,1,0),-.62025)
 const sun=survey(new T.Vector3(...sunlight(388)))
 for(const [stage,h] of [[1,20],[1,880],[4,150],[4,60],[4,4]]){
   const focus=new T.Vector3(0,h+47,0)
   const roll=trackingShot({stage,h,t:0},0,1,cam,focus,cam.position,0,cam.aspect)
   cam.lookAt(focus);cam.rotateZ(roll);cam.updateProjectionMatrix();cam.updateMatrixWorld()
   const gulf=survey(new T.Vector3(32,0,0)).add(focus).project(cam)
   assert.ok(gulf.x<-.12&&gulf.x>-.5)
   if(stage===4){
     // A ray just below the horizon in the solar azimuth points at the
     // western lagoon. Check the camera crop independently of brightness.
     const glint=sun.clone().setY(-.014).multiplyScalar(3000).add(cam.position).project(cam)
     assert.ok(glint.x>.58&&glint.x<.98&&Math.abs(glint.y)<.41)
   }
 }
})

test('both eclipse lenses keep the first two released packs clear of the instrument strip',()=>{
 const up=new T.Vector3(0,1,0),elapsed=3.83,stroke=distanceAt(elapsed)
 for(const detail of [false,true])for(const pitch of [1.07,1.34,1.5])for(const aspect of [1.1,1.59,16/9]){
   const rocket=new T.Quaternion().setFromEuler(new T.Euler(.07,0,-pitch))
   const track=(x,y,z)=>new T.Vector3(x,y,z).applyAxisAngle(up,-Math.PI/2).applyQuaternion(rocket)
   const eye=new T.PerspectiveCamera(39,aspect,.7,3000),aim=new T.Vector3()
   eye.up.copy(up).applyQuaternion(rocket)
   const roll=dispenserCamera(eye,aim,eye.position,track,detail,elapsed)
   eye.lookAt(aim);eye.rotateZ(roll);eye.updateProjectionMatrix();eye.updateMatrixWorld()
   const near=track(0,35.75,-travel(stroke-spacing)).project(eye)
   const far=track(0,35.75,-travel(stroke)).project(eye)
   for(const v of [near,far])assert.ok(Math.abs(v.x)<.42&&Math.abs(v.y)<.61&&v.z>0&&v.z<1)
   assert.ok(near.y-far.y>.55)
 }
})

test('mounted optics preserve camera basis and keep polar limits finite',()=>{
  const ship=new T.Group(),rocket=new T.Group(),cam=new T.PerspectiveCamera()
  ship.rotation.y=-Math.PI/2;ship.position.y=5.5;rocket.rotation.z=.8
  for(const stage of [2,6,7])for(const aspect of [.78,1.6]){
    const aim=new T.Vector3(),pos=new T.Vector3()
    const angle=hullCamera(cam,ship,rocket,stage,aspect,aim,pos)
    assert.ok(Number.isFinite(angle)&&pos.distanceTo(aim)>10)
    assert.ok(Math.abs(cam.up.length()-1)<1e-6)
    assert.ok(cam.near>0&&cam.near<.3)
    hullCamera(cam,ship,rocket,stage,aspect)
    assert.ok(cam.position.equals(pos))
    assert.ok(Math.abs(cam.quaternion.length()-1)<1e-6)
  }
  for(let n=1;n<=8;n++)for(const elapsed of [0,5,9.5,14.4,20]){
    const state=sample(n,elapsed),snap=JSON.stringify(state)
    const aim=new T.Vector3(0,state.h+80,0),pos=new T.Vector3()
    const roll=trackingShot(state,0,0,cam,aim,pos,.1,1.61)
    assert.ok([roll,cam.fov,...pos.toArray()].every(Number.isFinite))
    assert.equal(JSON.stringify(state),snap)
    assert.equal(trackingShot(state,0,2,cam,aim,pos,.33,.9),.33)
  }
})

test('plumes share nozzle centres, distinguish pressure, and shut down without ghost thrust',()=>{
  const scene=new T.Scene(),booster=new T.Group(),ship=new T.Group()
  scene.add(booster,ship)
  const bank=(size,parent)=>{
    const original=new T.InstancedBufferGeometry()
    original.setAttribute('outlet',new T.InstancedBufferAttribute(new Float32Array(size*4),4))
    const jet=new T.Mesh(original,new T.ShaderMaterial({uniforms:{time:{value:0},strength:{value:1},reach:{value:0}}}))
    parent.add(jet)
    return {jet,original,glow:new T.Sprite()}
  }
  const lower=bank(33,booster),upper=bank(6,ship)
  const light=new T.PointLight(),v=globalThis.spaceuVisuals={scale:1,profile:'high'}
  try{
    const launch=makeLaunchPlume(scene,booster,lower.original,new Float32Array(65536).fill(.39),ship)
    const nozzle=makeFlightPlumes(booster,lower,upper,launch.curls)
    const cam=new T.PerspectiveCamera(34,1.6,.2,4000)
    cam.position.z=149;cam.updateMatrixWorld()
    const head=sample(1,5),separation=sample(2,14),land=sample(4,8),stop=sample(8,20)
    launch.update(head,head.t,.8,1,cam,0)
    nozzle(head,0,light,{booster:33,ship:0},1,0,1)
    assert.equal(lower.original.instanceCount,33)
    assert.equal(booster.getObjectByName('Cryogenic condensation').visible,true)
    launch.hide()
    assert.equal(booster.getObjectByName('Cryogenic condensation').visible,false)
    nozzle(separation,0,light,{booster:3,ship:6},.64,1,1)
    assert.equal(booster.getObjectByName('Interstage lateral exhaust').visible,true)
    assert.equal(upper.jet.geometry.instanceCount,6)
    assert.equal(lower.jet.geometry.instanceCount,3)
    assert.ok(plumeState(separation,6,true,1).rarefied>.99)
    const returning=new T.InstancedBufferAttribute(new Float32Array(12*4),4)
    lower.original.setAttribute('outlet',returning)
    launch.update(land,land.t,.7,1,cam,0)
    nozzle(land,0,light,{booster:5,ship:0},1,0,1)
    assert.equal(booster.getObjectByName('Interstage lateral exhaust').visible,false)
    assert.equal(lower.jet.geometry.attributes.outlet,returning)
    assert.equal(lower.jet.geometry.instanceCount,5)
    assert.equal(lower.jet.material.uniforms.rarefied.value,0)
    assert.ok(v.wake.radius>0)
    upper.jet.visible=false
    nozzle(stop,.04,light,{booster:0,ship:0},0,0,1)
    assert.equal(upper.jet.geometry.instanceCount,1)
    assert.equal(upper.jet.material.uniforms.shutdown.value,1)
    upper.jet.visible=false
    nozzle(stop,.6,light,{booster:0,ship:0},0,0,1)
    assert.equal(upper.jet.geometry.instanceCount,0)
    assert.equal(upper.jet.material.uniforms.shutdown.value,0)
    nozzle(null)
  }finally{delete globalThis.spaceuVisuals}
})

const geoFile=name=>readFileSync('geo/'+name,'base64')
test('desktop coastal surveys follow the same datum from the launch mount out to the estuary',async()=>{
 const local=await decode(geoFile('banks.deflate')),outer=await decode(geoFile('region.deflate'),1)
 const {extend,growth,refine}=surveyMesh(local,outer)
 const c=Math.cos(.078),s=Math.sin(.078)
 const sample=(e,n)=>extend(c*e+s*n,s*e-c*n,0,[0,0,0])
 // The launch site still uses the original one-metre survey and local grading.
 assert.deepEqual(extend(0,0,-2.45,[1.7,440,0]),[1.7,440,0])
 const beach=sample(0,8400),lagoon=sample(-935,8500),gulf=sample(2200,8400)
 assert.ok(beach[0]>1&&beach[1]>0&&beach[2]===1)
 assert.ok(lagoon[0]<0&&lagoon[1]>0)
 assert.ok(gulf[0]<-3&&gulf[1]<0)
 assert.ok(sample(-17000,6000)[0]>0&&sample(2000,-9300)[0]<0)
 for(const e of [-20341,-12288,-12280,0,4088,4096,20619]){
   for(const n of [-20563,-4096,-4088,0,12280,12288,20397]){
     assert.ok(sample(e,n).every(Number.isFinite))
     const cover=growth(c*e+s*n,s*e-c*n)
     assert.ok(cover>=0&&cover<=1)
   }
 }
 const src=[-15000,-8800,-8000,-7000,-5100,-3400,-2100,0]
 const {axis,beachGrid}=refine({axis:src,beachGrid:src})
 for(const grid of [axis,beachGrid]){
   assert.ok(src.every(t=>grid.includes(t)))
   assert.ok(grid.every((v,i)=>!i||v>grid[i-1]))
   assert.ok(grid.length>src.length)
 }
 await assert.rejects(decode(deflateSync(Buffer.from([1,2])).toString('base64')),/Invalid estuary/)
})
test('the crossing is continuous, with distinct measured roof tiers and valid canopy relief',async()=>{
 const bytes=await inflate(geoFile('harbor.deflate'))
 const {bridge,roofs}=structures(bytes)
 assert.equal(bridge.length,105)
 assert.equal(roofs.length,2016)
 assert.equal(bridge.at(-1)[0]-bridge[0][0],3640)
 for(const [i,[x,,height]] of bridge.slice(1).entries()){
   assert.equal(x-bridge[i][0],35)
   assert.ok(height>0&&Math.abs(height-bridge[i][2])<2)
 }
 assert.ok(roofs.every(([,north,w,d,yaw,h])=>north<0&&w>=4&&d>=4&&h>0&&Math.abs(yaw)<=Math.PI+.001))
 assert.ok(roofs.some(r=>r[5]>90)&&roofs.some(r=>r[5]<8))
 assert.throws(()=>structures(bytes.subarray(2)),/Invalid coastal skyline/)
 const cover=await inflate(geoFile('brush.deflate'))
 assert.equal(cover.length,2000*2000)
 assert.ok(cover.every(h=>h<=64)&&cover.some(h=>h>28))
})
test('scrub roots stay anchored and leave roads, concrete and water clear',()=>{
 const survey={canopy:(x,z)=>Math.abs(x)<44&&Math.abs(z)<44?2:0,growth:()=>.97}
 const plant=()=>scrubCells(survey,(x,z)=>x<0?-3:.24,(x,z)=>Math.abs(z),x=>Math.abs(x))
 const groups=plant(),flat=groups.flat()
 assert.deepEqual(groups,plant())
 assert.ok(flat.length>100&&flat.length%8===0)
 for(let i=0;i<flat.length;i+=8){
   assert.ok(flat[i]>=13&&Math.abs(flat[i+2])>=10)
   assert.equal(flat[i+1],.24)
   assert.ok(flat[i+3]>0&&flat[i+3]<2.2)
 }
})

test('short salt grass fills low canopy pockets, fades with altitude and stays off service roads',()=>{
 const area=(x,z)=>Math.abs(x)<38&&Math.abs(z)<39
 const survey={canopy:(x,z)=>z>22?1:0,growth:(x,z)=>area(x,z)?.87:0}
 const sample=()=>tuftCells(survey,(x,z)=>x<0?-2.415:-1.1,(x,z)=>Math.abs(z),x=>Math.abs(x),()=>.75)
 const cells=sample()
 assert.ok(cells.length>800&&cells.length%8===0)
 assert.deepEqual(cells,sample())
 for(let i=0;i<cells.length;i+=8){
   const [x,y,z,h]=cells.slice(i,i+4)
   assert.ok(area(x,z)&&x>=13&&Math.abs(z)>=11&&z<=22)
   assert.ok(y===-1.1&&h>.05&&h<.8)
 }
 const parent=new T.Group(),eye=new T.Vector3()
 const update=addTufts(T,parent,cells,{},'')
 const [mesh]=parent.children
 assert.equal(mesh.count,cells.length/8)
 assert.ok(mesh.castShadow&&mesh.boundingSphere.radius>0)
 update(eye.set(0,50,200))
 assert.ok(mesh.visible)
 update(eye.set(0,1000,0))
 assert.ok(!mesh.visible)
 assert.equal(addTufts(T,parent,[],{},''),undefined)
})

test('service paving is deterministic, stays on grade and clears the north gate',()=>{
 const saved=globalThis.spaceuVisuals
 const build=enabled=>{
   try{
     globalThis.spaceuVisuals=enabled?{coastSurvey:{servicePaving}}:undefined
     const site=addSite(new T.Group())
     site.updateMatrixWorld(true)
     return site
   }finally{
     if(saved===undefined)delete globalThis.spaceuVisuals
     else globalThis.spaceuVisuals=saved
   }
 }
 const a=build(true),b=build(true),base=build(false)
 const kerbs='Yard / precast curbs and drain inlets'
 const g=a.getObjectByName(kerbs)
 assert.equal(base.getObjectByName(kerbs),undefined)
 assert.ok(g?.isInstancedMesh&&g.count>100&&g.castShadow&&g.receiveShadow)
 assert.ok(g.boundingSphere.radius>0)
 assert.deepEqual(g.instanceMatrix.array,b.getObjectByName(kerbs).instanceMatrix.array)
 assert.deepEqual(g.instanceColor.array,b.getObjectByName(kerbs).instanceColor.array)
 const m=new T.Matrix4(),p=new T.Vector3()
 for(let i=0;i<g.count;i++){
   g.getMatrixAt(i,m)
   p.setFromMatrixPosition(m)
   assert.ok(padRange(p.x,p.z)<=2&&p.y>-.12&&p.y<.10)
   assert.ok(m.determinant()>0)
 }
 const paving=site=>site.children.find(x=>x.material?.name==='Yard / rolled asphalt')
 const road=paving(a)
 assert.ok(road?.isInstancedMesh&&road.count>50&&road.receiveShadow)
 assert.equal(paving(base),undefined)
 const map=road.material.map
 assert.ok(map.isDataTexture&&map.generateMipmaps&&map===road.material.bumpMap)
 assert.deepEqual(map.image.data,paving(b).material.map.image.data)
 // Check the actual top faces, including the two outer wheel positions,
 // in the same rotated frame as the blast wall. Flanking panels remain.
 const top=u=>{
   const c=Math.cos(.291),s=Math.sin(.291)
   const at=new T.Vector3(299+c*u+58*s,8,-3+s*u-58*c)
   const ray=new T.Raycaster(at,new T.Vector3(0,-1,0))
   const hit=ray.intersectObject(a)[0]
   assert.ok(hit,'gap in grade at '+u)
   return hit.point.y
 }
 for(const u of [-248,-244,-240])assert.ok(top(u)<.15)
 for(const u of [-257,-232])assert.ok(top(u)>3.8)
})

test('browser compilation excludes only labeled desktop sections and rejects invalid nesting',()=>{
 assert.equal(browserSource('foo/*@desktop*/ - i/*@end*/+bar'),'foo+bar')
 for(const bad of ['/*@end*/','/*@desktop*/','/*@desktop*//*@desktop*//*@end*/'])assert.throws(()=>browserSource(bad))
})
test('desktop has dedicated renderer and shader paths, neither web target contains these hooks',()=>{
 const html=f=>readFileSync(f,'utf8'),desktop=html('build/desktop/index.html')
 for(const label of ['spaceuDesktop','cloudSteps','surfaceDetail','capillary','spaceu-host','spaceuCamera','steelCourses','sunScreen','earthAlbedo','groundHeat','Deluge steam and ejecta',
   'Cryogenic condensation','Interstage lateral exhaust','Gulf cumulus from above','nightAtlas','Contains modified Copernicus Sentinel data (2026)',
   'Yard / rolled asphalt','Yard / precast curbs and drain inlets','Salt scrub / first returns','Salt grass / short cover','Brazos Santiago Pass / Port Isabel / South Padre Island','produced using Copernicus WorldDEM-30']){
   assert.ok(desktop.includes(label),label)
   for(const path of ['dist/index.html','build/taptap/scene.js','build/taptap/spaceu.js'])assert.ok(!html(path).includes(label),path+' · '+label)
 }
})

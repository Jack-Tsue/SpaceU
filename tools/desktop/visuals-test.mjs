import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tune,pixelRatio,createVisuals} from './visuals.js'
import {browserSource} from '../browser-source.mjs'
import * as T from 'three'
import {makeLaunchPlume} from './launch-plume.js'
import {makeCinema} from './cinema.js'
import {sunlight,track} from './geography.js'
import {createHash} from 'node:crypto'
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
test('browser compilation excludes only labeled desktop sections and rejects invalid nesting',()=>{
 assert.equal(browserSource('foo/*@desktop*/ - i/*@end*/+bar'),'foo+bar')
 for(const bad of ['/*@end*/','/*@desktop*/','/*@desktop*//*@desktop*//*@end*/'])assert.throws(()=>browserSource(bad))
})
test('desktop has dedicated renderer and shader paths, neither web target contains these hooks',()=>{
 const html=f=>readFileSync(f,'utf8'),desktop=html('build/desktop/index.html')
 for(const label of ['spaceuDesktop','cloudSteps','surfaceDetail','capillary','spaceu-host','spaceuCamera','steelCourses','sunScreen','earthAlbedo','groundHeat','Deluge steam and ejecta']){
   assert.ok(desktop.includes(label),label)
   for(const path of ['dist/index.html','build/taptap/scene.js','build/taptap/spaceu.js'])assert.ok(!html(path).includes(label),path+' · '+label)
 }
})

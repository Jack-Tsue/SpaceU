import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tune,pixelRatio,createVisuals} from './visuals.js'
import {browserSource} from '../browser-source.mjs'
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
test('browser compilation excludes only labeled desktop sections and rejects invalid nesting',()=>{
 assert.equal(browserSource('foo/*@desktop*/ - i/*@end*/+bar'),'foo+bar')
 for(const bad of ['/*@end*/','/*@desktop*/','/*@desktop*//*@desktop*//*@end*/'])assert.throws(()=>browserSource(bad))
})
test('desktop has dedicated renderer and shader paths, neither web target contains these hooks',()=>{
 const html=f=>readFileSync(f,'utf8'),desktop=html('build/desktop/index.html')
 for(const label of ['spaceuDesktop','cloudSteps','surfaceDetail','capillary','spaceu-host']){
   assert.ok(desktop.includes(label),label)
   for(const path of ['dist/index.html','build/taptap/scene.js','build/taptap/spaceu.js'])assert.ok(!html(path).includes(label),path+' · '+label)
 }
})

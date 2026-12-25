// End-to-end campaign, using game.js and the Three.js scene in world.js.
// Only browser services, texture decoding and actual GPU output are mocked.
// Usage: node release/tests/campaign.mjs [zh|en] [0|1|2] [width] [height] [touch] [notch] [novibrate] [direct|cold]
// direct plays the initial guided flight without returning to the main menu.
// cold does the same with an early host tap while setup is still loading.
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {setImmediate as yieldToTasks} from 'node:timers/promises'
import * as T from 'three'
import {registerHooks} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const base=pathToFileURL(resolve(process.env.TAP_SOURCE||'.tap-next/stage')+'/')
const assets=pathToFileURL(resolve(process.env.TAP_ASSETS||'play')+'/')
// Run an isolated process per route to avoid sharing the ESM scene, saved game, or fake browser.
if(process.argv.includes('--suite')){
 // Keyboard pilots earn all 24 stars. Delayed touch pilots earn regular
 // diplomas, so each assist tier exercises both versions without seeding saves.
 const routes=['zh 0 1440 900','en 1 1280 800','en 2 1440 900','en 2 393 852 touch notch','zh 1 844 390 touch notch']
 if(existsSync(new URL('onboarding.js',base)))routes.push('zh 0 393 852 touch notch direct','en 0 844 390 touch notch cold')
 for(const route of routes){
   console.log('\nCAMPAIGN',route)
   const r=spawnSync(process.execPath,[process.argv[1],...route.split(' ')],{stdio:'inherit'})
   if(r.status!==0)process.exit(r.status||1)
 }
 console.log('PASS •',routes.length,'complete campaigns')
 process.exit(0)
}
const readAsset=file=>readFileSync(new URL(file,assets))
console.log('SpaceU TapTap test',base.pathname.split('/').slice(-2)[0],assets.pathname.split('/').slice(-2)[0])

const [lang='zh',difficulty='0',width='1600',height='900']=process.argv.slice(2)
const touch=process.argv.includes('touch'),notch=touch&&process.argv.includes('notch')
const cold=process.argv.includes('cold'),direct=cold||process.argv.includes('direct')
assert.ok(!direct||touch&&difficulty==='0','direct and cold model the first easy mission on a touch device')
const pulses=[],captures=new Map()
function safeInsets(){
 if(!notch)return {left:0,right:0,top:0,bottom:0}
 return innerWidth>innerHeight?{left:47,right:47,top:0,bottom:21}:{left:0,right:0,top:47,bottom:34}
}
const level=Number(difficulty),locale=lang==='zh'?'zh-CN':'en-US'
assert.ok(['en','zh'].includes(lang)&&['0','1','2'].includes(difficulty),'Expected zh|en and level 0|1|2')
assert.ok(+width>0&&+height>0,'Invalid viewport')
const source=file=>readFileSync(new URL(file,base),'utf8')
const noop=()=>{},fields=new Map(),frames=new Map()
let now=0,rafID=0,scene,shadows,draws=0,glassPasses=0
const visibleText=new Set()
function events(o){
 const handlers=new Map()
 o.addEventListener=(name,cb)=>{
  if(!handlers.has(name))handlers.set(name,new Set())
  handlers.get(name).add(cb)
 }
 o.removeEventListener=(name,cb)=>handlers.get(name)?.delete(cb)
 o.dispatchEvent=e=>{
  e.target??=o;e.currentTarget=o;e.preventDefault??=()=>e.defaultPrevented=true;e.stopPropagation??=noop
  for(const cb of handlers.get(e.type)||[])cb.call(o,e)
  o['on'+e.type]?.call(o,e)
  return !e.defaultPrevented
 }
 return o
}
function context(canvas){
 const gradient=()=>({addColorStop:noop})
 const pixels=(x,y,w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)})
 return new Proxy({
  canvas,createLinearGradient:gradient,createRadialGradient:gradient,createConicGradient:gradient,
  getImageData:pixels,createImageData:(w,h)=>pixels(0,0,w,h),
  measureText(s){
   const px=parseFloat(this.font?.match(/[0-9.]+px/)?.[0])||16
   return {width:[...String(s)].reduce((w,k)=>w+(k.charCodeAt(0)>255?1:.57)*px,0)}
  },
  fillText(s,x,y){
   if(canvas.id==='overlay')visibleText.add(String(s))
   if(!Number.isFinite(x+y)||/undefined|NaN|\[object Object\]/.test(String(s)))assert.fail('Bad text '+[s,x,y])
  }
 },{get:(o,k)=>k in o?o[k]:noop})
}
function element(tag,id=''){
 const attrs={},classes=new Set()
 let ctx,content=''
 const el=events({
  tagName:tag.toUpperCase(),id,hidden:false,disabled:false,style:{setProperty:noop},value:'',dataset:{},
  width:300,height:150,children:[],parentNode:null,
  classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle(k,v){if(v??!classes.has(k))classes.add(k);else classes.delete(k)}},
  get textContent(){return content},set textContent(s){content=s;this.replaceChildren()},
  get innerHTML(){return content},set innerHTML(s){this.textContent=s},
  get firstChild(){return this.children[0]||null},get childNodes(){return this.children},
  appendChild(child){child.remove();child.parentNode=this;this.children.push(child);return child},
  append(...children){for(const child of children)this.appendChild(child)},
  replaceChildren(...children){for(const child of this.children)child.parentNode=null;this.children=[];this.append(...children)},
  removeChild(child){this.children.splice(this.children.indexOf(child),1);child.parentNode=null;return child},
  remove(){this.parentNode?.removeChild(this)},
  setAttribute(k,v){if(k==='id')this.id=String(v);attrs[k]=String(v)},
  getAttribute:k=>attrs[k]??null,removeAttribute:k=>delete attrs[k],
  querySelectorAll(q){return this.children.flatMap(child=>[...(q==='#'+child.id||q===child.tagName.toLowerCase()||q==='*'?[child]:[]),...child.querySelectorAll(q)])},
  querySelector(q){return this.querySelectorAll(q)[0]||null},
  click(){if(!this.disabled)this.dispatchEvent({type:'click'})},
  focus(){doc.activeElement=this},blur(){if(doc.activeElement===this)doc.activeElement=doc.body},
  setPointerCapture(ptr){captures.set(ptr,this)},
  hasPointerCapture(ptr){return captures.get(ptr)===this},
  releasePointerCapture(ptr){if(this.hasPointerCapture(ptr))captures.delete(ptr)},select:noop,
  getBoundingClientRect(){
   const anchor=this.parentNode?.id==='layer'?this.parentNode.getBoundingClientRect():null
   const left=(parseFloat(this.style.left)||0)+(anchor?.left||0),top=(parseFloat(this.style.top)||0)+(anchor?.top||0)
   const width=parseFloat(this.style.width)||innerWidth,height=parseFloat(this.style.height)||innerHeight
   return {x:left,y:top,left,top,width,height,right:left+width,bottom:top+height}
  },
  getContext(){return ctx??=context(this)},
  toDataURL(type='image/png'){return 'data:'+type+';base64,AA=='},
  toBlob(cb,type){cb(new Blob(['image'],{type}))}
 })
 return el
}
const body=element('body'),doc=events({
 body,documentElement:element('html'),activeElement:body,hidden:false,visibilityState:'visible',
 createElement:element,getElementById:id=>body.querySelector('#'+id),
 querySelector:q=>body.querySelector(q),querySelectorAll:q=>body.querySelectorAll(q)
})
for(const [,tag,id,tail] of source('page.html').matchAll(/<(\w+) id="([^"]+)"([^>]*)>/g)){
 const el=element(tag,id)
 el.hidden=tail.includes('hidden')
 body.append(el)
}
body.dataset.play='loading'
const $=id=>doc.getElementById(id)
assert.ok($('overlay')&&$('scene')&&$('layer')&&$('pilot'),'Missing SpaceU page elements')
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{language:locale,languages:[locale],maxTouchPoints:touch?5:0}})
if(touch&&!process.argv.includes('novibrate'))navigator.vibrate=pattern=>{pulses.push(pattern);return true}
Object.assign(globalThis,{
 getComputedStyle:()=>({getPropertyValue:name=>(safeInsets()[name.replace('--safe-','')]||0)+'px'}),
 document:doc,window:events(globalThis),innerWidth:+width,innerHeight:+height,devicePixelRatio:touch?3:1,
 performance:{now:()=>now},requestAnimationFrame(cb){frames.set(++rafID,cb);return rafID},
 cancelAnimationFrame:id=>frames.delete(id),matchMedia:()=>events({matches:false}),
 localStorage:{setItem:(k,v)=>fields.set(k,String(v)),getItem:k=>fields.get(k)??null,removeItem:k=>fields.delete(k)},
 Image:class {
  width=960;height=540;naturalWidth=960;naturalHeight=540;complete=false
  set src(value){
   if(!value.startsWith('data:')&&!value.startsWith('blob:')){
    assert.ok(readAsset(value).length>0,'Empty image: '+value)
    requested.add(value)
   }
   this.url=value;this.complete=true;queueMicrotask(()=>this.onload?.())
  }
  get src(){return this.url}
  async decode(){}
 }
})
// Substitute exactly the renderer constructor. setup(), orbit camera, ship,
// effects, terrain geometry and each rendered camera matrix are real.
const requested=new Set(),outgoing=[],timers=[],visit=57
const packets=type=>outgoing.filter(p=>p.type===type)
const post=(type,fields={})=>window.dispatchEvent({type:'message',source:window.parent,data:{__h:1,type,...fields}})
const start=Date.now()
let initialFiles,readyTime
Object.assign(globalThis,{
 __TAPBUILD__:true,
 parent:{postMessage(p,dst){
   assert.equal(dst,'*')
   assert.equal(p.__g,1)
   outgoing.push(structuredClone(p))
   if(p.type==='ready'&&!initialFiles){initialFiles=[...requested];readyTime=Date.now()-start}
   if(p.type==='haptic')pulses.push(p)
 }},
 setInterval(f,ms){const rec={f,ms,at:now+ms};timers.push(rec);return rec},
 clearInterval(rec){rec.f=noop},
 fetch:async path=>{
   const name=String(path)
   assert.ok(!name.includes('://')&&!name.startsWith('/'),'Network access forbidden: '+name)
   requested.add(name)
   return new Response(readAsset(name))
 }
})
const filename=name=>name.replace(/@([a-z]+)\.jpg@/g,(_,name)=>'initial-'+name+'.webp')
T.TextureLoader.prototype.loadAsync=async name=>{
   const rel=filename(name)
   assert.ok(readAsset(rel).length>0,'Missing '+rel)
   requested.add(rel)
   const t=new T.Texture();t.image={width:256,height:256}
   return t
}
T.CubeCamera.prototype.update=noop
globalThis.fakeGPU={
 domElement:$('scene'),debug:{},extensions:{has:()=>false},shadowMap:{},
 setScissorTest:noop,setViewport:noop,setScissor:noop,clear:noop,toneMappingExposure:1,
 // Drive the real shader setup and check band sizing and state restoration.
 // Pixels and platform blur costs require a separate WebGL render.
 autoClear:true,getContext:()=>({copyTexSubImage2D:noop}),
 copyFramebufferToTexture(tex){
   assert.equal(this.autoClear,false,'Glass pass would clear flight image')
   assert.equal(tex.image.width,this.domElement.width)
   assert.ok(tex.image.height>0&&tex.image.height<this.domElement.height,'Expected partial-height instrument texture')
   glassPasses++
 },
 setPixelRatio(value){this.ratio=value},
 setSize(w,h){this.domElement.width=Math.floor(w*this.ratio);this.domElement.height=Math.floor(h*this.ratio)},
 getDrawingBufferSize(v){return v.set(this.domElement.width,this.domElement.height)},
 getRenderTarget:()=>null,setRenderTarget:noop,
 render(s,c){
  if(!s.fog)return
  scene=s;draws++;shadows??=s.children.find(n=>n.isDirectionalLight&&n.castShadow)?.shadow?.mapSize
  for(const matrix of [c.projectionMatrix,c.matrixWorld])assert.ok(matrix.elements.every(Number.isFinite),'Invalid camera')
 }
}
const routes=Array.from({length:8},(_,i)=>'packs/stage'+(1+i)+'.jpg')
const raw=await import(new URL('surveyData.js',base))
registerHooks({load(url,context,next){
 const res=next(url,context)
 if(!url.startsWith(base.href))return res
 let s=res.source.toString()
 if(url.endsWith('/world.js')){
   s=s.replace(/new T\.WebGLRenderer\(\{[^}]+\}\)/,'globalThis.fakeGPU')
   assert.ok(s.includes('globalThis.fakeGPU'),'Renderer hook needs updating')
 }
 if(url.endsWith('/game.js'))s=s.replace("'@STAGE_IMAGES@'",JSON.stringify(routes))
 return {...res,source:s}
}})
if(raw.tiles[0].data)raw.tiles.forEach((tile,i)=>{tile.path='terrain'+i+'.bin'})
await import(new URL('locale.js',base))
const {autopilot,dt,guide}=await import(new URL('missions.js',base))
const {openLog,tally,passed,courses,modesU}=await import(new URL('career.js',base))
// Keep the graphics tests audio-device-independent. Exercise actual toggle
// plumbing here. audio-test.mjs also inspects which buffers start and stop.
const param=()=>({value:1,cancelScheduledValues:noop,setTargetAtTime:noop})
const node={connect:noop,disconnect:noop}
const audible=new Set()
let maxPCM=0
globalThis.AudioContext=class {
 state='running';destination=node
 get currentTime(){return now/1000}
 createGain(){return {...node,gain:param()}}
 createDynamicsCompressor(){return {...node,threshold:param(),ratio:param(),attack:param(),release:param(),knee:param()}}
 createBuffer(_,length){const pcm=new Float32Array(length);return {pcm,getChannelData:()=>pcm}}
 createBufferSource(){return {...node,playbackRate:param(),start(){
   for(const x of this.buffer.pcm)maxPCM=Math.max(maxPCM,Math.abs(x))
   if(this.loop)audible.add(this)
 },stop(){audible.delete(this);this.onended?.()}}}
}
const {m}=await import(new URL('game.js',base))
assert.ok(m.embedded)
const sendSafe=()=>post('safe',{safe:safeInsets()})
post('init',{mode:'ai',lang:locale,safe:safeInsets(),muted:true})
post('run',{on:true,visit})
function takeOver(){
 post('mode',{mode:'human'})
 post('input',{ev:{type:'tap',x:.28,y:.46}})
}
if(cold){assert.equal(m.screen,'loading');takeOver()}
assert.ok(m,'game.js must export its model as m')
function tick(n=1,seconds=dt){
 for(let i=0;i<n;i++){
  now+=seconds*1000;for(const timer of timers)if(now>=timer.at){timer.f();timer.at+=timer.ms}
  if(visibleText.size>1024)visibleText.clear()
  const batch=[...frames.values()]
  frames.clear()
  for(const cb of batch)cb(now)
 }
}
const state=()=>[lang,level,'stage '+m.stage,m.screen,m.s?.done,$('notice')?.textContent].filter(Boolean).join(' / ')
function phase(...expected){
 assert.ok(expected.includes(m.screen),state()+' expected '+expected.join('|'))
 assert.equal(body.dataset.play,m.screen,'DOM screen diverged')
}
async function until(...screens){
 for(let i=0;i<540&&!screens.includes(m.screen);i++){
  tick()
  if(i%15===0)await yieldToTasks()
 }
 phase(...screens)
}
const button=id=>$('layer').querySelector('#u-'+id)
async function click(id,...screens){
 for(let i=0;i<12&&!button(id);i++)tick()
 const b=button(id)
 if(touch)checkLayout()
 assert.ok(b&&!b.disabled&&!b.hidden,state()+' cannot click '+id+' among '+$('layer').children.map(e=>e.id).join(', '))
 visibleText.clear()
 b.click()
 await until(...screens)
 if(m.screen!=='play')tick(3)
}
const held=new Set()
function key(type,code){
 const key=code==='Space'?' ':code.startsWith('Key')?code[3].toLowerCase():code
 window.dispatchEvent({type,code,key,repeat:false,target:doc.activeElement})
}
function steer({x=0,z=0,gas=0,fire=false}={}){
 for(const [code,on] of [['KeyA',x<0],['KeyD',x>0],['KeyW',z<0],['KeyS',z>0],['ArrowUp',gas>0],['ArrowDown',gas<0],['Space',!!fire]]){
  if(on===held.has(code))continue
  key(on?'keydown':'keyup',code)
  if(on)held.add(code);else held.delete(code)
 }
}

// Pointer movement is relative to the first contact. Exercise capture by
// crossing the original hit box and operating other controls at the same time.
const fingers=new Map()
function send(f,type,x=f.x,y=f.y){
 f.x=x;f.y=y
 const target=captures.get(f.ptr)||f.el
 if(type==='pointerdown')window.dispatchEvent({type,target})
 target.dispatchEvent({type,pointerId:f.ptr,pointerType:'touch',button:0,buttons:type==='pointerdown'||type==='pointermove'?1:0,
   clientX:x,clientY:y,timeStamp:now,isPrimary:fingers.keys().next().value===f.ptr})
}
function press(id,ptr,rx=.5,ry=.5){
 const el=button(id)
 assert.ok(el,state()+' missing touch control '+id)
 const box=el.getBoundingClientRect()
 const f={ptr,el,box,x0:box.left+box.width*rx,y0:box.top+box.height*ry}
 fingers.set(ptr,f)
 send(f,'pointerdown',f.x0,f.y0)
 return f
}
function release(ptr,type='pointerup'){
 const f=fingers.get(ptr)
 if(!f)return
 send(f,type)
 if(type!=='lostpointercapture'&&captures.has(ptr))send(f,'lostpointercapture')
 captures.delete(ptr);fingers.delete(ptr)
}
function lift(){for(const i of [...fingers.keys()])release(i)}
function drag(f,x,z){
 const radius=m.pad.radius*m.port.q
 assert.ok(radius>0,'Missing joystick travel')
 send(f,'pointermove',f.x0+x*radius,f.y0+z*radius)
}
function gas(f,fraction){
 send(f,'pointermove',f.x0,f.box.top+fraction*f.box.height)
}
function moveThumbs({x,z,fire,gas:g}){
 if(x||z)drag(fingers.get(1)||press('stick',1,.39,.56),1.12*x,1.12*z)
 else release(1)
 if(fire&&button('keySpace')){
   if(!fingers.has(2))press('keySpace',2)
 }else release(2)
 if(g&&button('throttle')){
   const pos=g>0 ? .08 : .92
   if(fingers.has(3))gas(fingers.get(3),pos)
   else press('throttle',3,.5,pos)
 }else release(3)
}
const layouts=new Set()
function checkLayout(){
 const controls=[...$('layer').children]
 if(!$('pilot').hidden)controls.push($('pilot'))
 const key=[innerWidth,innerHeight,m.screen,m.stage,...controls.map(el=>el.id)].join('/')
 if(layouts.has(key))return
 layouts.add(key)
 const boxes=[],inset=safeInsets();inset.top=Math.max(inset.top,52)
 for(const el of controls){
   const id=el.dataset.action||el.id
   const a=el.getBoundingClientRect(),label=key+' • '+id
   assert.ok(a.top>=inset.top-1&&a.left>=inset.left-1&&a.right<=innerWidth-inset.right+1&&a.bottom<=innerHeight-inset.bottom+1,label+' outside safe area '+JSON.stringify(a))
   if(['stick','keySpace','throttle'].includes(id))assert.ok(Math.min(a.width,a.height)>=31,label+' too small '+JSON.stringify(a))
   for(const [other,b] of boxes){
     const dx=Math.min(a.right,b.right)-Math.max(a.left,b.left)
     const dy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
     assert.ok(dx<=.1||dy<=.1,label+' overlaps '+other+' by '+dx.toFixed(1)+' × '+dy.toFixed(1)+' CSS px')
   }
   boxes.push([id,a])
 }
}

// Simulated pilot uses only on-screen cues, sampled at 8 Hz with a 167 ms reaction delay.
function touchPilot(){
 const q=[]
 return i=>{
  if(i%15===0){
   const {cue,action}=guide(m.s,'en')
   q.push({at:i+20,x:cue.endsWith('right')?1:cue.endsWith('left')?-1:0,
     z:/^(Forward|Push forward)/.test(cue)?-1:/^(Back|Pull back)/.test(cue)?1:0,
     gas:cue==='Thrust to brake'?1:cue.startsWith('Throttle down')?-1:0,
     fire:!!action&&(cue.endsWith('!')||cue==='Ignite')})
  }
  if(q[0]?.at!==i)return
  moveThumbs(q.shift())
 }
}

// Start a fresh second stage after graduation. Early separation taps report an
// error without making this a scored flight, so the whole pad is safe to probe.
async function probeTouch(){
 const start=JSON.stringify(openLog())
 await click('map','map')
 await click('stage2','brief','map')
 await click('launch','play')
 tick(3);checkLayout()
 const reset=()=>{
   assert.ok(!m.pad.active&&!m.pad.gasActive,'Pointer capture leaked')
   assert.ok(!m.input.x&&!m.input.z&&!m.input.gas&&!m.input.fire,'Non-neutral controls after release')
 }
 const grab=()=>{
   const left=press('stick',21,.34,.58)
   drag(left,.81,0)
   if(level)press('throttle',22,.62,.05)
   tick(2)
   assert.ok(m.input.x>0&&(!level||m.input.gas>.96))
 }
 const left=press('stick',21,.36,.58)
 tick(2)
 const q=m.port.q
 assert.ok(left.el.hasPointerCapture(21),'Stick must remain usable outside its initial hit box')
 assert.ok(m.pad.active&&Math.abs(m.pad.x*q-left.x0)<1&&Math.abs(m.pad.y*q-left.y0)<1,'Stick origin must follow the finger')
 assert.ok(!m.input.x&&!m.input.z,'An off-centre press must not steer')
 drag(left,.025,0);tick(2)
 assert.equal(m.input.x,0,'Dead zone did not filter a small touch')
 const other=press('stick',29,.8,.6)
 send(other,'pointermove',other.x0+70,other.y0);tick()
 release(29)
 assert.ok(m.pad.active&&!m.input.x,'A second finger overwrote joystick ownership')
 drag(left,.54,0);tick(2)
 assert.ok(m.input.x>0&&m.input.x<.54,'Missing fine steering')
 drag(left,1.4,0);tick(2)
 assert.ok(m.input.x>.99&&m.input.x<=1,'Full deflection must clamp')
 if(level){
   const right=press('throttle',22,.5,.05)
   tick(2)
   assert.ok(right.el.hasPointerCapture(22),'Throttle did not acquire its finger')
   assert.ok(m.pad.gasActive&&m.input.gas>.99&&m.input.x>.99)
   const values=[]
   for(const f of [.24,.35,.5,.65,.76,.98]){
     gas(right,f);tick(2)
     values.push(m.input.gas)
     assert.ok(m.input.x>.99,'Throttle moved the joystick')
   }
   assert.ok(values[0]<1&&values[1]>0&&!values[2]&&values[3]<0&&values[4]>-1&&values[5]<-.99,values)
   assert.ok(values.every((v,i)=>!i||v<values[i-1]),'Throttle is not continuous')
 }
 const before=pulses.length
 press('keySpace',23);release(23);tick()
 assert.ok(m.input.fire&&m.s.early>m.s.t,'A short tap between frames must survive for one tick')
 tick(2)
 assert.ok(!m.input.fire&&m.input.x>.99&&(!level||m.input.gas<-.99),'Action disturbed other fingers')
 if(m.canVibrate&&m.haptics)assert.ok(pulses.length>before,'Action gave no haptic feedback')
 release(21,'pointercancel');tick(2)
 assert.ok(!m.input.x&&!m.pad.active&&(!level||m.input.gas<-.99),'Cancelling stick cancelled another finger')
 release(22,'lostpointercapture');tick(2);reset()
 if(level){
   press('throttle',22,.5,.9);tick(2)
   assert.ok(m.input.gas<0)
   release(22);tick(2);reset()
   press('throttle',22,.5,.06);release(22,'pointercancel');tick();reset()
   press('throttle',22,.5,.06);release(22);tick()
   assert.ok(m.input.gas>.99,'A throttle tap was dropped')
   tick();reset()
 }
 press('keySpace',23);release(23,'pointercancel');tick();reset()
 // Keep holding the action through several frames. A release and fresh tap
 // before the next simulation step must produce a second leading edge.
 press('keySpace',23);tick()
 const early=m.s.early
 tick(3);assert.equal(m.s.early,early,'Holding action triggered multiple edges')
 release(23);press('keySpace',23);release(23);tick()
 assert.ok(!m.input.fire,'No release between taps')
 tick();assert.ok(m.input.fire&&m.s.early>early,'A prompt second action was dropped')
 tick();reset()
 // Slow frames should reduce the 3D buffer while the HUD, input coordinates
 // and physics stay intact. The short action must register inside a frame.
 const sceneWidth=$('scene').width,hudWidth=$('overlay').width,at=m.s.t
 press('keySpace',23);release(23);tick(1,.05)
 assert.ok(m.s.early>early&&!m.input.fire,'Tap lost or stuck during a long frame')
 grab()
 const x=m.input.x
 tick(28,.05)
 assert.ok($('scene').width<sceneWidth,'3D resolution did not adapt to slow frames')
 assert.equal($('overlay').width,hudWidth,'Adaptive rendering scaled the HUD')
 assert.ok(Math.abs(m.s.t-at-(29*.05+2*dt))<dt,'Slow frames changed flight speed')
 assert.equal(m.input.x,x,'Downsampling changed joystick input')
 // A browser toolbar can resize the visible area without rotation.
 const prev=innerHeight
 for(const h of [prev-14,prev]){
   window.innerHeight=h;window.dispatchEvent({type:'resize'});tick(2)
   phase('play');assert.equal(m.input.x,x)
 }
 await click('pause','pause')
 await click('sound','pause');assert.equal(m.muted,true)
 await click('sound','pause');assert.equal(m.muted,false)
 assert.equal(captures.size,0,'Pause left a pointer captured')
 lift();reset()
 assert.equal(m.canVibrate,true)
 if(m.canVibrate){
   const was=m.haptics
   await click('haptics','pause')
   assert.equal(m.haptics,!was)
   if(!m.haptics){
     const count=pulses.length
     await click('resume','play');tick(2)
     press('keySpace',23);release(23);tick(2)
     assert.equal(pulses.length,count,'Vibration ignored mute setting')
     await click('pause','pause')
   }
   await click('haptics','pause')
   assert.equal(m.haptics,was)
 }else assert.equal(button('haptics'),null)
 await click('resume','play');tick(2);reset()
 for(let i=0;i<2;i++){
   grab()
   const time=m.s.t
   ;[window.innerWidth,window.innerHeight]=[innerHeight,innerWidth]
   sendSafe();window.dispatchEvent({type:'resize'});tick(3)
   phase('play');assert.ok(m.s.t>=time)
   lift();tick(2);reset();checkLayout()
 }
 grab()
 doc.hidden=true;doc.visibilityState='hidden'
 doc.dispatchEvent({type:'visibilitychange'});tick()
 phase('play');lift();reset()
 const hiddenTime=m.s.t;tick(60)
 assert.equal(m.s.t,hiddenTime)
 doc.hidden=false;doc.visibilityState='visible'
 doc.dispatchEvent({type:'visibilitychange'});tick()
 assert.equal(m.s.t,hiddenTime);tick(2);reset()
 assert.equal(JSON.stringify(openLog()),start,'Touch probes changed a ranked record')
 console.log('PASS • '+layouts.size+' touch layouts, floating origin, dead zone, '+(level?'analog throttle and three fingers':'two fingers')+', tap, rapid re-press, cancel, adaptive resolution, rotation, backgrounding, '+(m.canVibrate?'vibration requests':'no vibration API'))
}

// Follow the actual bilingual HUD on the first guided flight. Tap at most
// 2.5 times per second, allowing 150 ms between seeing an arrow and reacting.
function tapPilot(){
 let dir=0,taps=0
 return i=>{
   if(i%48===0){
     const cue=[...visibleText].join(' ')
     dir=cue.includes('←')?-1:cue.includes('→')?1:0
     assert.equal(dir,m.lesson.dir,'Arrow differs from direction cue')
   }
   if(i%48===18&&dir){
      const x=innerWidth*(dir<0?.25:.75),y=innerHeight*.46
      window.dispatchEvent({type:'pointerdown',target:$('scene')})
      for(const type of ['pointerdown','pointerup'])$('scene').dispatchEvent({type,button:0,clientX:x,clientY:y,pointerId:15,pointerType:'touch'})
      taps++
   }
   visibleText.clear()
   return taps
 }
}
async function fly(stage){
 const guided=direct&&stage===1
 if(!guided)await click('launch','play')
 else phase('play')
 const s=m.s
 assert.equal(s.stage,stage)
 assert.equal(s.level,level)
 const before=draws,bands=glassPasses,pilot=guided?tapPilot():touchPilot()
 let taps=0,handover=false
 const fleet=stage===5&&scene.getObjectByName('Starlink V3 · 24 flight units')
 const released=new Set()
 if(stage===5)assert.equal(fleet?.children.length,24,'Payload is missing its individual spacecraft')
 if(guided){
   assert.ok(m.lesson,'Missing first flight assistance')
   assert.ok([...visibleText].some(t=>/辅助纠偏|Assist /.test(t)),'No visible assistance countdown')
   assert.ok(![...visibleText].some(t=>/Drag to steer|按住拖动|左右滑动|Slide to steer/.test(t)),'Conflicting gesture instructions')
   assert.ok($('u-stick')&&$('u-stick').getAttribute('aria-label'),'Missing analog control')
   for(const type of ['dragstart','contextmenu','selectstart']){
     for(const el of [$('scene'),$('u-stick')])assert.equal(el.dispatchEvent({type}),false,'Unsuppressed '+type)
     assert.equal($('pilot').dispatchEvent({type}),true,'Name entry blocked by gesture guard')
   }
 }
 // The pilot drives keyboard or pointer events. All transitions, physics and progress
 // writes go through the same game loop as an actual player's flight.
 for(let i=0;i<Math.ceil(46/dt)&&m.screen==='play';i++){
  if(touch){
    if(i%15===1)checkLayout()
    if(guided)handover ||= visibleText.has(lang==='en'?'You have control':'现在由你掌舵')
    taps=pilot(i)
  }else steer(autopilot(m.s))
  tick()
  if(fleet?.visible&&s.eventT>=0&&i%8===0){
    const count=fleet.children.filter(o=>o.visible).length
    assert.ok(count>=Math.max(0,...released),'Satellite train shrank during deployment')
    released.add(count)
  }
 }
 steer();lift()
 phase('post','result')
 await until('result')
 tick(3)
 assert.equal(s.done,'win',state()+' t='+s.t+' err='+s.err)
 if(fleet){
   assert.ok(released.size>=20&&released.has(24),'Incorrect sequential deployment: '+[...released])
   assert.equal(new Set(fleet.children.map(o=>o.position.z)).size,24,'Overlapping satellite placement')
 }
 if(guided){
   assert.ok(taps>0&&handover,'No pilot taps or handover message')
   console.log('PASS • '+(cold?'queued during loading':'live demo')+' → '+taps+' directional taps using displayed cues')
 }
 assert.ok(glassPasses>bands,'No glass pass for stage '+stage)
 assert.equal(fakeGPU.autoClear,true,'Renderer still in overlay mode')
 assert.ok(draws>before,'No scene frames rendered in stage '+stage)
 const run=m.log.runs[level],entry=run.stages[stage-1]
 assert.equal(passed(run),stage,'Wrong mission unlocked')
 assert.equal(entry.tries,1)
 assert.equal(entry.score,s.score)
 assert.equal(entry.stars,s.stars)
 assert.ok(entry.stars>=1&&entry.stars<=3&&entry.score>0&&entry.score<=100)
 assert.equal(entry.checks.filter(Boolean).length,entry.stars)
 assert.deepEqual(openLog().runs[level].stages[stage-1],entry,'Saved stage differs')
 console.log(stage,courses[stage-1][+(lang==='en')],s.t.toFixed(2)+'s',s.score+'/100',s.stars+'/3')
}
for(let i=0;i<500&&m.screen==='loading';i++){tick();await new Promise(done=>setTimeout(done,6))}
tick(2);phase(cold?'play':'demo')
assert.equal(packets('ready').length,1)
assert.ok(draws>0&&m.attract===!cold)
const initialBytes=initialFiles.reduce((sum,path)=>sum+readAsset(path).length,0)
assert.ok(!initialFiles.some(name=>name.startsWith('packs/')),'Preloaded HD pack before host ready')
console.log('ready, mocked GPU:',readyTime,'ms, pre-ready scene deps',initialBytes,initialFiles.join(' '))
if(!cold){
 tick(Number(process.env.DEMO_TICKS||160))
 assert.equal($('layer').children.length,0)
 assert.ok(packets('state').length>0)
 assert.equal(packets('level').length+packets('round').length+packets('store').length,0)
 if(direct){
   assert.equal(audible.size,0)
   post('mute',{muted:false});post('unlock')
   tick(2400)
   assert.ok(audible.size&&maxPCM>.1,'Silent after 20 seconds of unmuted attract flight')
   post('mute',{muted:true});tick();assert.equal(audible.size,0)
   post('run',{on:false});post('mute',{muted:false});tick(90);assert.equal(audible.size,0)
   post('run',{on:true,visit});tick(40);assert.ok(audible.size)
   assert.equal(packets('level').length+packets('round').length+packets('store').length,0)
   console.log('PASS • demo sound, 20s, unmute, mute, pause, resume • peak PCM',maxPCM)
 }
 const previous=m.s.t
 if(direct)visibleText.clear()
 takeOver()
 assert.equal(m.s.t,previous,'Takeover reset physics')
}
tick(3);phase('play')
assert.ok(m.tutorial&&m.launchChoice)
for(const i of [0,1,2])assert.ok(button('mode'+i).textContent.includes(modesU[i][+(lang==='en')]))
const pausedStart=m.s.t;tick(190);assert.equal(pausedStart,m.s.t)
assert.ok([...visibleText].some(t=>/小白点|white dot/.test(t)))
assert.ok(!button('stick')&&!button('pause'))
assert.equal(packets('level').length,0)
await click('mode0','play')
tick(1)
assert.ok(!m.tutorial&&!m.launchChoice&&m.input.x===0)
post('input',{ev:{type:'tap',x:.28,y:.46}});tick(3)
assert.ok(m.input.x<0,'First post-tutorial tap did not steer left')
assert.equal(m.lang,lang)
if(touch)checkLayout()
let booster
if(direct){
 post('mute',{muted:false});post('unlock')
 booster=scene.getObjectByName('Starship · S43').parent.children.find(o=>o.userData.setFins)
}else{
post('run',{on:false});const frozen=m.s.t;tick(300)
assert.equal(m.s.t,frozen,'Host pause failed')
post('run',{on:true,visit});tick(1)
assert.equal(m.s.t,frozen)
post('mode',{mode:'ai'});tick(58);phase('demo')
post('mode',{mode:'human',resume:true});tick()
assert.equal(m.s.t,frozen,'Resume lost position')
post('mute',{muted:false});post('unlock')
await click('pause','pause')
await click('home','home')
await until('home')
tick(4)
function checkHomeLanguage(expected){
 assert.equal(m.lang,expected)
 assert.ok(visibleText.has(expected==='zh'?'SpaceX 能做到。':'SpaceX can.'),'Wrong home language on screen')
}
checkHomeLanguage(lang)
assert.ok(!m.muted&&!m.audioUnavailable)
await click('sound','home')
assert.equal(m.muted,true)
key('keydown','KeyM');key('keyup','KeyM');tick()
assert.ok(!m.muted&&!m.audioUnavailable)
const beforeFilm=JSON.stringify(openLog())
await click('separation','demo')
assert.ok(m.s.stage===2&&m.s.eventT>=0)
tick(88)
await click('view','demo')
assert.equal(m.view,1)
await click('back','home')
await click('payload','explore')
assert.equal(m.preset,11)
tick(512)
await click('freeze','explore')
const t0=m.inspection.t
tick(6)
assert.equal(m.inspection.t,t0)
await click('back','home')
assert.equal(JSON.stringify(openLog()),beforeFilm)
assert.ok(scene&&scene.getObjectByName('Starship · S43'),'Missing Starship mesh')
booster=scene.getObjectByName('Starship · S43').parent.children.find(o=>o.userData.setFins)
assert.equal(booster?.userData.finCount,3)
assert.equal(booster.children.filter(o=>o.userData.axis&&o.visible).length,3)
await click('lang','home')
checkHomeLanguage(lang==='zh'?'en':'zh')
await click('lang','home')
checkHomeLanguage(lang)
await click('start','difficulty')
await click('mode'+level,'map')
assert.equal(m.level,level)
assert.ok(!button('stage2'),'Second stage must start locked')
await click('stage1','brief','map')
}
for(let stage=1;stage<=8;stage++){
 assert.equal(m.stage,stage,state())
 await fly(stage)
 if(stage===4){
   const before=JSON.stringify(openLog())
   await click('cert','card')
   assert.equal(m.card,4)
   await click('cardlang','card')
   assert.notEqual(m.cardLang,m.lang)
   await click('back','result')
   await click('replay','replay')
   tick(140)
   await click('view','replay')
   tick(1500)
   phase('result')
   assert.equal(JSON.stringify(openLog()),before)
 }
 if(stage===5){
   const before=JSON.stringify(openLog())
   await click('replay','replay')
   for(let k=0;k<1400&&!button('fast');k++)tick()
   await click('fast','replay')
   assert.equal(m.fast,true)
   await click('view','replay')
   tick(870)
   phase('result')
   assert.equal(JSON.stringify(openLog()),before)
 }
 if(stage<8)await click('next','brief','map')
 else{
   assert.match(button('next').textContent,/毕业证|DIPLOMA/)
   if(level<2)assert.ok(button('challenge').textContent.includes(modesU[level+1][+(lang==='en')]))
   else if(tally(m.log.runs[2])<24)assert.match(button('challenge').textContent,/24/)
   else assert.match(button('challenge').textContent,/晒|share/i)
   await click('next','card')
 }
}
await yieldToTasks()
tick(3)
phase('card')
assert.equal(m.card,0,'Final screen must award a diploma, not a stage certificate')
assert.deepEqual([m.art?.width,m.art?.height],[1440,1800],'Missing diploma image')
const log=openLog(),run=log.runs[level]
assert.equal(passed(run),8)
assert.equal(run.stats.attempts,8)
assert.equal(run.stats.failures,0)
assert.match(run.date,/^\d{4}\.\d{2}\.\d{2}$/)
for(const [index,r] of log.runs.entries())if(index!==level)assert.equal(passed(r),0,'Difficulty progress leaked')
for(const id of ['wings','chop','delivery','diploma','hands','streak'])assert.ok(log.badges.includes(id),'Missing badge '+id)
assert.equal(log.badges.includes('chief'),level===2)
assert.equal(log.badges.includes('star'),tally(run)===24)
console.log('PASS',lang,modesU[level][+(lang==='en')],width+'×'+height,tally(run)+'/24 stars',log.badges.length+' badges',draws+' scene frames')

const name=$('pilot')
name.value='Pilot U / 测试';name.dispatchEvent({type:'input'});tick(2)
assert.equal(m.log.name,name.value);assert.equal(openLog().name,'','Certificate text leaked to host')
const original=JSON.stringify(openLog())
await click('cardlang','card')
assert.notEqual(m.cardLang,lang)
await click('home','home')
await click('medals','medals')
if(button('page'))await click('page','medals')
await click('back','home')
await click('help','help')
await click('back','home')
await click('explore','explore')
for(let i=0;i<12;i++){
 await click('tour'+i,'explore')
 if(i===3){
   await click('powerplant','explore')
   tick(3)
   assert.equal(m.inspection.upper,true)
   assert.equal(booster.visible,false)
   await click('powerplant','explore')
   tick(3)
   assert.equal(booster.visible,true)
 }
 if(i===2){
   await click('deflect','explore')
   tick(40)
   assert.equal(booster.children.filter(o=>o.userData.axis&&o.quaternion.w<.999).length,3)
   await click('deflect','explore')
   tick(90)
   assert.equal(booster.children.filter(o=>o.userData.axis&&o.quaternion.w>.9999).length,3)
 }
}
await click('freeze','explore')
assert.equal(m.inspection.hold,true)
await click('cycle','explore')
assert.equal(m.inspection.cam,1)
await click('startOver','explore')
assert.equal(m.inspection.hold,false)
await click('back','home')
await click('archive','archive')
await click('folder'+((level+1)%3),'archive')
assert.equal(button('card0'),null)
await click('folder'+level,'archive')
for(let i=0;i<=8;i++){
 await click('card'+i,'card')
 assert.equal(m.card,i)
 assert.equal(m.art.width,1440)
 await click('back','archive')
}
await click('back','home')
await click('start','map')
await click('stage1','brief')
await click('demo','demo')
tick(2500)
phase('brief')
assert.equal(JSON.stringify(openLog()),original,'Demo changed career')
await click('launch','play')
tick(20)
key('keydown','KeyP');key('keyup','KeyP')
tick(2)
phase('pause')
const paused=m.s.t
tick(75)
assert.equal(m.s.t,paused)
await click('resume','play')
for(let i=0;i<3300&&m.screen==='play';i++){steer({x:1,fire:true});tick()}
steer();tick(220)
phase('result')
assert.notEqual(m.s.done,'win')
const failed=openLog()
assert.equal(failed.attempts,9)
assert.equal(failed.failures,1)
assert.equal(tally(failed.runs[level]),tally(run))
assert.equal(failed.runs[level].stages[0].score,run.stages[0].score)
await click('replay','replay')
tick(30)
await click('back','result')
const reason=m.s.done
await click('demo','demo')
tick(160)
await click('back','result')
assert.equal(reason,m.s.done)
await click('rewind','play')
assert.equal(m.practice,true)
while(m.screen==='play'&&m.s.t<35){steer({x:1,fire:true});tick()}
steer();tick(220)
phase('result')
assert.deepEqual(openLog(),failed,'Unranked play affected progress')
await click('retry','play')
assert.equal(m.practice,false)
for(let i=0;i<3600&&m.screen==='play';i++){steer(autopilot(m.s));tick()}
steer();tick(220);phase('result')
assert.equal(m.s.done,'win')
assert.equal(openLog().attempts,10)
assert.equal(packets('round').length,10)
assert.ok(packets('round').every(p=>p.visit===visit))
assert.ok(packets('activity').length>0)
assert.ok(!m.audioUnavailable)
assert.ok($('boot').hidden)
assert.ok(!m.outcome.newBadges.includes('wings'))
assert.equal(openLog().runs[level].stages[0].stars,3)
console.log('PASS • '+(touch?'delayed multitouch':'keyboard')+' • 9 certificates, language, archive, demo, pause, loss, rewind, replay, best scores and unranked isolation')

if(touch)await probeTouch()
const {meshBytes}=await import(new URL('meshPack.js',base))
for(let i=0;i<200&&!meshBytes.sea;i++)await new Promise(done=>setTimeout(done,5))
for(const name of ['sea','vac','boosterSL'])assert.ok(meshBytes[name]?.byteLength>0,'HD engine not hydrated: '+name)
for(const name of ['noaa','detail','space','iss'])assert.ok(requested.has('packs/'+name+'.jpg'),'HD scene upgrade missing: '+name)
assert.equal(m.cards.filter(Boolean).length,8,'Missing mission illustrations')
assert.ok(shadows?.x>=(touch?2048:4096)&&shadows?.y>=(touch?1536:2560),'Shadow resolution reduced')
console.log('PASS • full engine data, four HD map requests, shadow resolution, 24 distinct satellites')
const records=packets('level')
console.log('Bridge packets:',Object.fromEntries([...new Set(outgoing.map(p=>p.type))].map(k=>[k,packets(k).length])))
if(records.length||process.env.CHECK_LEVELS){
 const counts=Object.fromEntries([...new Set(records.map(e=>e.action))].map(k=>[k,records.filter(e=>e.action===k).length]))
 console.log('Level actions',counts)
 assert.equal(counts.win,9,'First eight missions + retry')
 assert.equal(counts.fail,1,'Exactly one ranked loss')
 const starts=records.filter(e=>e.action==='start')
 const completed=records.filter(e=>e.action==='win'||e.action==='fail')
 const results=completed.map(e=>starts.find(s=>s.attempt===e.attempt))
 assert.deepEqual(results.map(r=>r.level),[1,2,3,4,5,6,7,8,1,1],'Wrong level order')
 assert.deepEqual(results.map(r=>r.replay),[...Array(8).fill(false),true,true])
 assert.deepEqual(completed.map(r=>r.stars),[...run.stages.map(s=>s.stars),undefined,3])
 assert.ok(completed.at(-2).reason,'Missing reason on failure')
 assert.ok(records.every(e=>e.visit===visit),'Lost host visit')
 assert.ok(results.every(s=>s.mode===level+1),'Wrong difficulty ID')
 assert.equal(new Set(starts.map(s=>s.attempt)).size,starts.length,'Reused attempt number')
 assert.equal(new Set(completed.map(s=>s.attempt)).size,10,'Repeated win or fail')
 assert.ok(counts.pause>0&&counts.pause===counts.resume,'Unbalanced pause/resume')
 assert.deepEqual(packets('round').map(r=>r.score).slice(0,8),run.stages.map(s=>s.score),'Host scores do not match actual results')
}

// Exercise the real controls after the baseline analytics assertions above.
// Returning through the host with a finished run must not restart mission 8.
if(touch){await click('pause','pause');await click('home','home')}
else{await click('map','map');await click('back','home')}
const savedCareer=openLog(),earned=savedCareer.runs[level],nextMode=Math.min(2,level+1)
const targetMission=level<2?1:earned.stages.findIndex(s=>s.stars<3)+1
function checkChallenge(language){
 const label=button('challenge')?.textContent
 assert.ok(label,state()+' missing graduation action')
 if(level<2)assert.ok(label.includes(modesU[nextMode][+(language==='en')]),'Wrong next difficulty: '+label)
 else if(targetMission)assert.match(label,/24/)
 else assert.match(label,language==='zh'?/晒|分享/:/share/i)
 return label
}
function reenter(screen){
 post('mode',{mode:'ai'});tick(10);phase('demo')
 post('mode',{mode:'human',resume:true});tick();phase(screen)
}
reenter('home')
const originalLabel=checkChallenge(lang)
await click('lang','home')
assert.notEqual(checkChallenge(lang==='en'?'zh':'en'),originalLabel)
await click('lang','home')
await click('archive','archive')
await click('card0','card')
assert.equal(m.cardLevel,level)
checkChallenge(lang)
async function checkScreenshot(action){
 await click(action,'card')
 assert.ok(m.clean&&$('pilot').hidden&&!$('layer').children.length,'Sharing must hide all controls')
 // Keep the capture surface clean throughout macOS and Windows screenshots.
 for(const code of ['ShiftLeft','MetaLeft','Digit3','Digit4','KeyS','PrintScreen']){
   const mods={shiftKey:code!=='PrintScreen',metaKey:!['ShiftLeft','PrintScreen'].includes(code)}
   for(const type of ['keydown','keyup']){
     assert.ok(window.dispatchEvent({type,code,...mods}),'Blocked screenshot shortcut '+code)
     tick()
     assert.ok(m.clean&&$('pilot').hidden&&!$('layer').children.length,'Shortcut restored UI during capture: '+code)
   }
 }
 $('scene').dispatchEvent({type:'pointerdown',button:0});tick(3)
 assert.ok(!m.clean&&!$('pilot').hidden,'Tap did not restore diploma controls')
}
if(targetMission){
 await checkScreenshot('save')
 await click('challenge','play')
 tick(12)
 const verifyLaunch=stage=>{
   assert.deepEqual([m.level,m.stage,m.s.level,m.s.stage],[nextMode,stage,nextMode,stage])
   assert.ok(!m.tutorial&&!m.practice&&!m.attract,'Progression started a tutorial, practice or demo')
   assert.equal(openLog().level,nextMode)
   assert.deepEqual(openLog().runs[level],earned,'Graduated record changed during progression')
 }
 verifyLaunch(targetMission)
 const time=m.s.t
 reenter('play')
 verifyLaunch(targetMission)
 assert.equal(m.s.t,time,'Resume lost the new mission checkpoint')
 if(level<2){
   for(let i=0;i<3600&&m.screen==='play';i++){steer(autopilot(m.s));tick()}
   steer();tick(220);phase('result')
   assert.equal(m.s.done,'win','Promoted pilot could not complete the first mission')
   await click('map','map');await click('back','home')
 }else{
   await click('pause','pause');await click('home','home')
 }
 checkChallenge(lang)
 await click('challenge','play')
 verifyLaunch(level<2?2:targetMission)
}else{
 await checkScreenshot('challenge')
 await click('home','home')
 await click('challenge','card')
 assert.deepEqual([m.card,m.cardLevel],[0,2])
 assert.deepEqual(openLog().runs,savedCareer.runs)
}
console.log('PASS • bilingual diploma and home actions, host re-entry, clean sharing, protected scores •',
 level<2?'promotion and next mission':targetMission?'first missing star, mission '+targetMission:'perfect diploma')

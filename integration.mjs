// End-to-end campaign, using game.js and the Three.js scene in world.js.
// Only browser services, texture decoding and actual GPU output are mocked.
// Usage: node integration.mjs [zh|en] [0|1|2] [width] [height] [touch] [notch] [novibrate]
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as yieldToTasks} from 'node:timers/promises'
import * as T from 'three'
import {File} from 'node:buffer'

const [lang='zh',difficulty='0',width='1600',height='900']=process.argv.slice(2)
const touch=process.argv.includes('touch'),notch=touch&&process.argv.includes('notch')
const pulses=[],captures=new Map()
function safeInsets(){
 if(!notch)return {left:0,right:0,top:0,bottom:0}
 return innerWidth>innerHeight?{left:47,right:47,top:0,bottom:21}:{left:0,right:0,top:47,bottom:34}
}
const level=Number(difficulty),locale=lang==='zh'?'zh-CN':'en-US'
assert.ok(['en','zh'].includes(lang)&&['0','1','2'].includes(difficulty),'Expected zh|en and level 0|1|2')
assert.ok(+width>0&&+height>0,'Invalid viewport')
const source=file=>readFileSync(new URL('./src/'+file,import.meta.url),'utf8')
const noop=()=>{},fields=new Map(),frames=new Map()
let now=0,rafID=0,scene,draws=0,glassPasses=0
const visibleText=new Set(),downloads=[],shares=[],captions=[],encodes=[]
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
  click(){
   if(this.disabled)return
   if(this.tagName==='A'&&this.download)downloads.push({filename:this.download,url:this.href})
   this.dispatchEvent({type:'click'})
  },
  focus(){doc.activeElement=this},blur(){if(doc.activeElement===this)doc.activeElement=doc.body},
  setPointerCapture(ptr){captures.set(ptr,this)},
  hasPointerCapture(ptr){return captures.get(ptr)===this},
  releasePointerCapture(ptr){if(this.hasPointerCapture(ptr))captures.delete(ptr)},select:noop,
  getBoundingClientRect(){
   const left=parseFloat(this.style.left)||0,top=parseFloat(this.style.top)||0
   const width=parseFloat(this.style.width)||innerWidth,height=parseFloat(this.style.height)||innerHeight
   return {x:left,y:top,left,top,width,height,right:left+width,bottom:top+height}
  },
  getContext(){return ctx??=context(this)},
  toDataURL(type='image/png'){return 'data:'+type+';base64,AA=='},
  toBlob(cb,type='image/png'){
   encodes.push([this.width,this.height,type])
   queueMicrotask(()=>cb(new Blob(['image'],{type})))
  }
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
  set src(value){this.url=value;this.complete=true;queueMicrotask(()=>this.onload?.())}
  get src(){return this.url}
  async decode(){}
 }
})
// Standalone Web uses the browser's local storage and native file sharing.
// Install these before importing any module which detects the host at startup.
globalThis.parent=window
globalThis.File??=File
Object.assign(navigator,{
 canShare:({files})=>files?.length===1&&files[0].type==='image/png',
 share:async data=>{shares.push(data)},
 clipboard:{writeText:async text=>{captions.push(text)}}
})
// A delayed blob-URL revocation must not keep Node alive for 30 seconds.
const schedule=setTimeout
globalThis.setTimeout=(fn,ms,...args)=>{
 const timer=schedule(fn,ms,...args)
 if(ms>=30000)timer.unref()
 return timer
}
const {autopilot,dt,guide}=await import('./src/missions.js')
const {openLog,tally,passed,courses,modesU}=await import('./src/career.js')
// Substitute exactly the renderer constructor. setup(), orbit camera, ship,
// effects, terrain geometry and each rendered camera matrix are real.
T.TextureLoader.prototype.loadAsync=async()=>new T.Texture()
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
  scene=s;draws++
  for(const matrix of [c.projectionMatrix,c.matrixWorld])assert.ok(matrix.elements.every(Number.isFinite),'Invalid camera')
 }
}
const moduleURL=(file,code)=>{
 const resolved=code.replace(/(\bfrom\s*['"])(three|\.\/[^'"]+)(['"])/g,(_,prefix,path,end)=>
  prefix+(path==='three'?import.meta.resolve('three'):new URL('./src/'+path,import.meta.url).href)+end)
 return 'data:text/javascript;base64,'+Buffer.from(resolved+'\n//# sourceURL=SpaceU/'+file).toString('base64')
}
const world=source('world.js').replace(/new T\.WebGLRenderer\(\{[^}]+\}\)/,'globalThis.fakeGPU')
assert.ok(world.includes('globalThis.fakeGPU'),'Renderer hook needs updating')
const cards=Array.from({length:8},(_,i)=>'data:image/jpeg;base64,'+readFileSync(new URL('./shots/stage'+(i+1)+'.jpg',import.meta.url),'base64'))
const game=source('game.js').replace("'@STAGE_IMAGES@'",()=>JSON.stringify(cards)).replace(/(['"])\.\/world\.js\1/,()=>"'"+moduleURL('world.js',world)+"'")
assert.ok(game.includes('data:text/javascript'),'Missing world import')
// Keep the graphics tests audio-device-independent. Exercise actual toggle
// plumbing here. audio-test.mjs also inspects which buffers start and stop.
const param=()=>({value:1,cancelScheduledValues:noop,setTargetAtTime:noop})
const node={connect:noop,disconnect:noop}
globalThis.AudioContext=class {
 state='running';destination=node
 get currentTime(){return now/1000}
 createGain(){return {...node,gain:param()}}
 createDynamicsCompressor(){return {...node,threshold:param(),ratio:param(),attack:param(),release:param(),knee:param()}}
 createBuffer(_,length){return {getChannelData:()=>new Float32Array(length)}}
 createBufferSource(){return {...node,playbackRate:param(),start:noop,stop(){this.onended?.()}}}
}
const {m}=await import(moduleURL('game.js',game))
assert.ok(m,'game.js must export its model as m')
assert.ok(!m.embedded&&!m.attract,'Standalone Web must open the launch menu')
function tick(n=1,seconds=dt){
 for(let i=0;i<n;i++){
  now+=seconds*1000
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
async function checkExport(stage,checkFallback=false){
 const before=JSON.stringify(openLog()),initial=downloads.length,shared=shares.length,encoded=encodes.length
 const filename='SpaceU-'+(stage?'Mission-'+String(stage).padStart(2,'0'):'Diploma')+'-'+(level+1)+'-'+m.cardLang+'.png'
 const action=!stage&&level===2&&tally(openLog().runs[level])===24?'challenge':'share'
 await click('save','card');await yieldToTasks()
 assert.equal(downloads.length,initial+1,'Save must request one PNG download')
 assert.equal(downloads.at(-1).filename,filename)
 assert.match(downloads.at(-1).url,/^blob:/)
 assert.equal(shares.length,shared)
 await click(action,'card');await yieldToTasks()
 assert.equal(shares.length,shared+1,'Share must use the browser file API when supported')
 assert.equal(downloads.length,initial+1,'A successful share must not also download')
 const {files,title,text}=shares.at(-1)
 assert.equal(files.length,1)
 assert.equal(files[0].name,filename)
 assert.ok(files[0].size&&files[0].type==='image/png')
 assert.equal(title,'SpaceU')
 assert.match(text,/SpaceU/)
 assert.equal(/[一-鿿]/.test(text),m.cardLang==='zh','Share text ignored the certificate language')
 if(checkFallback){
   const canShare=navigator.canShare
   navigator.canShare=()=>false
   try{await click(action,'card');await yieldToTasks()}finally{navigator.canShare=canShare}
   assert.equal(downloads.length,initial+2,'Unsupported file sharing must fall back to download')
   assert.equal(downloads.at(-1).filename,filename)
   assert.equal(captions.at(-1),text)
   assert.equal(shares.length,shared+1)
 }
 for(const info of encodes.slice(encoded))assert.deepEqual(info,[1440,1800,'image/png'])
 assert.equal(encodes.length-encoded,checkFallback?3:2)
 assert.equal(JSON.stringify(openLog()),before,'Export changed saved scores')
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
 const boxes=[],inset=safeInsets()
 for(const el of controls){
   const id=el.dataset.action||el.id
   const a=el.getBoundingClientRect(),label=key+' • '+id
   assert.ok(a.top>=inset.top-1&&a.left>=inset.left-1&&a.right<=innerWidth-inset.right+1&&a.bottom<=innerHeight-inset.bottom+1,label+' outside safe area '+JSON.stringify(a))
   if(['stick','keySpace','throttle'].includes(id))assert.ok(Math.min(a.width,a.height)>=35.9,label+' too small '+JSON.stringify(a))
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
 assert.equal(m.canVibrate,typeof navigator.vibrate==='function')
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
   window.dispatchEvent({type:'resize'});tick(3)
   phase('pause');assert.equal(m.s.t,time)
   assert.equal(captures.size,0,'Rotation left a pointer captured')
   lift();reset()
   await click('resume','play');tick(3);reset();checkLayout()
 }
 grab()
 doc.hidden=true;doc.visibilityState='hidden'
 doc.dispatchEvent({type:'visibilitychange'});tick()
 phase('pause');lift();reset()
 doc.hidden=false;doc.visibilityState='visible'
 doc.dispatchEvent({type:'visibilitychange'});tick()
 await click('resume','play');tick(2);reset()
 assert.equal(JSON.stringify(openLog()),start,'Touch probes changed a ranked record')
 console.log('PASS • '+layouts.size+' touch layouts, floating origin, dead zone, '+(level?'analog throttle and three fingers':'two fingers')+', tap, rapid re-press, cancel, adaptive resolution, rotation, backgrounding, '+(m.canVibrate?'vibration requests':'no vibration API'))
}

async function fly(stage){
 await click('launch','play')
 if(stage===1){
   tick(3)
   const pausedAt=m.s.t
   assert.ok(m.tutorial&&button('understood'),'First flight must offer the one-time attitude lesson')
   assert.ok(!button('stick')&&!button('pause'),'Lesson left live controls exposed')
   assert.ok([...visibleText].some(s=>lang==='zh'?s.includes('小白点'):/white dot/i.test(s)))
   tick(180)
   assert.equal(m.s.t,pausedAt,'Flight advanced behind tutorial')
   await click('understood','play');tick()
   assert.equal(fields.get('spaceu.attitude.1'),'ok','Tutorial dismissal did not persist')
 }
 assert.ok(!m.tutorial&&!button('understood'))
 const s=m.s
 assert.equal(s.stage,stage)
 assert.equal(s.level,level)
 const before=draws,bands=glassPasses,pilot=touchPilot()
 // The pilot drives keyboard or pointer events. All transitions, physics and progress
 // writes go through the same game loop as an actual player's flight.
 for(let i=0;i<Math.ceil(46/dt)&&m.screen==='play';i++){
  if(touch){if(i%15===1)checkLayout();pilot(i)}else steer(autopilot(m.s))
  tick()
 }
 steer();lift()
 phase('post','result')
 await until('result')
 tick(3)
 assert.equal(s.done,'win',state()+' t='+s.t+' err='+s.err)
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
for(let i=0;i<450&&m.screen==='loading';i++)await new Promise(done=>setTimeout(done,12))
await until('difficulty')
tick(4)
for(const i of [0,1,2])assert.ok(button('mode'+i).textContent.includes(modesU[i][+(lang==='en')]))
await click('back','home')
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
const booster=scene.getObjectByName('Starship · S43').parent.children.find(o=>o.userData.setFins)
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
for(let stage=1;stage<=8;stage++){
 assert.equal(m.stage,stage,state())
 await fly(stage)
 if(stage===4){
   const before=JSON.stringify(openLog())
   await click('cert','card')
   assert.equal(m.card,4)
   await checkExport(4)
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
assert.equal(m.perfect,tally(m.log.runs[level])===24,'Wrong honors for the current difficulty')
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
assert.equal(openLog().name,name.value)
const original=JSON.stringify(openLog())
await click('cardlang','card')
assert.notEqual(m.cardLang,lang)
await checkExport(0,true)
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
 assert.equal(m.perfect,!i&&tally(run)===24,'Perfect honors leaked between certificates')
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
assert.ok(!m.tutorial&&!button('understood'),'Tutorial repeated after graduation')
window.dispatchEvent({type:'blur'})
tick(2)
phase('pause')
const paused=m.s.t
tick(75)
assert.equal(m.s.t,paused)
window.dispatchEvent({type:'focus'})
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
for(let i=0;i<3400&&m.screen==='play';i++){steer({x:1,fire:true});tick()}
steer();tick(220)
phase('result')
assert.deepEqual(openLog(),failed,'Unranked play affected progress')
await click('retry','play')
assert.equal(m.practice,false)
for(let i=0;i<3600&&m.screen==='play';i++){steer(autopilot(m.s));tick()}
steer();tick(220);phase('result')
assert.equal(m.s.done,'win')
assert.equal(openLog().attempts,10)
assert.ok(!m.outcome.newBadges.includes('wings'))
assert.equal(openLog().runs[level].stages[0].stars,3)
console.log('PASS • '+(touch?'delayed multitouch':'keyboard')+' • 9 certificates, language, archive, demo, pause, loss, rewind, replay, best scores and unranked isolation')

if(touch)await probeTouch()

// Existing Web players keep their name and earned stars when taking the
// next difficulty, returning to a star hunt, or opening the perfect diploma.
if(touch){await click('pause','pause');await click('home','home')}
else{await click('map','map');await click('back','home')}
const earned=openLog().runs[level],nextMode=Math.min(2,level+1)
const missing=level<2?1:earned.stages.findIndex(r=>r.stars<3)+1
const actionLabel=button('challenge')?.textContent
assert.ok(actionLabel,'Missing post-graduation action on the home screen')
if(level<2)assert.ok(actionLabel.includes(modesU[nextMode][+(lang==='en')]))
await click('lang','home')
assert.notEqual(button('challenge')?.textContent,actionLabel)
await click('lang','home')
if(missing){
 await click('archive','archive');await click('card0','card')
 await click('challenge','play');tick(3)
 assert.deepEqual([m.level,m.stage,m.s.level,m.s.stage],[nextMode,missing,nextMode,missing])
 assert.ok(!m.tutorial&&!m.practice)
 assert.equal(openLog().level,nextMode)
}else{
 await click('challenge','card')
 assert.deepEqual([m.card,m.cardLevel],[0,2])
}
assert.deepEqual(openLog().runs[level],earned)
assert.equal(openLog().name,'Pilot U / 测试')
console.log('PASS • standalone Web onboarding, local career, PNG download, file sharing, caption fallback and promotion')

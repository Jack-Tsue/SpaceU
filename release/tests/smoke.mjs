// Production-smoke harness. Run node release/tests/smoke.mjs play. Loads only
// the delivered directory. The sole in-memory code substitution is the
// WebGLRenderer constructor. The DOM, images and clock are synthetic.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import vm from 'node:vm'
import {gzipSync} from 'node:zlib'
import {performance as timer} from 'node:perf_hooks'
import {setTimeout as sleep} from 'node:timers/promises'
const dir=process.argv[2]||'play',route=process.argv[3]
if(!route){
 for(const r of ['portrait','desktop','retry','reconnect','worker','worker-fallback','webkit-sandbox','returning']){
   const run=spawnSync(process.execPath,[process.argv[1],dir,r],{stdio:'inherit'})
   if(run.status!==0)process.exit(run.status||1)
 }
 console.log('PASS • production scripts, 8 routes. DOM, GPU, image decoding, clock and platform are simulated.')
 process.exit(0)
}
process.on('uncaughtException',e=>{
 // Avoid dumping entire minified lines when a production assertion fails.
 const lines=String(e.stack||e).split('\n').filter(l=>l.length<1200)
 process.stderr.write(lines.join('\n')+'\n')
 process.exit(1)
})
const lang=['portrait','reconnect'].includes(route)?'zh':'en',touch=route!=='desktop',notch=touch
const locale=lang==='zh'?'zh-CN':'en-US'
const [width,height]=!touch?[1440,900]:route==='retry'?[844,390]:process.env.MBPS?[390,844]:[393,852]
const terrain=touch?'marsh.bin':'coast.bin'
const fallback=route==='worker-fallback'
const failCount=route==='reconnect'||fallback?2:route==='retry'?1:0
const early=route==='retry'
const readAsset=file=>{
 assert.match(file,/^(?:[a-zA-Z0-9_-]+\/)?[a-zA-Z0-9_-]+\.[a-z0-9]+$/,'Local paths only')
 return readFileSync(join(dir,file))
}
// Optional constrained-link rehearsal. This measures JS and simulated HTTP
// transit. It does not stand in for browser decode, GPU or real feed timing.
const net=+process.env.MBPS||0,cache=new Map()
let nextByte=0,transferred=0,startComplete=false
function request(path){
 if(!net||startComplete)return Promise.resolve()
 if(cache.has(path))return cache.get(path)
 const buf=readAsset(path)
 const n=/\.(html|json|js)$/.test(path)?gzipSync(buf,{level:6}).length:buf.length
 transferred+=n
 nextByte=Math.max(timer.now()+80,nextByte)+n*8/net/1000
 const load=sleep(Math.ceil(nextByte-timer.now()))
 cache.set(path,load)
 return load
}
const begun=timer.now()
await request('index.html')
const html=readAsset('index.html').toString()
const scripts=request('spaceu.js')
request('stack.webp')
request(width/height<=.72?'tower.webp':'pad.webp')
await scripts
console.log('Smoke:',dir,route,width,height,locale)
const pulses=[],captures=new Map()
function safeInsets(){
 if(!notch)return {left:0,right:0,top:0,bottom:0}
 return innerWidth>innerHeight?{left:47,right:47,top:0,bottom:21}:{left:0,right:0,top:47,bottom:34}
}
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
for(const [,tag,pre,id,tail] of html.matchAll(/<(\w+)\b([^>]*?)\sid="([^"]+)"([^>]*)>/g)){
 const el=element(tag,id)
 el.hidden=(pre+tail).includes('hidden')
 body.append(el)
}
doc.head=element('head')
doc.createElementNS=(ns,tag)=>tag==='img'?new Image():element(tag)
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
  constructor(){events(this)}
  width=960;height=540;naturalWidth=960;naturalHeight=540;complete=false
  set src(value){
   if(!value.startsWith('data:')&&!value.startsWith('blob:')){
     assert.ok(readAsset(value).length>0,'Empty image: '+value)
     requested.add(value)
   }
   this.url=value;this.complete=true
   request(value).then(()=>this.dispatchEvent({type:'load'}))
  }
  get src(){return this.url}
  async decode(){}
 }
})
const requested=new Set(),outgoing=[],timers=[],visit=57,fetches=[],failures=[]
const packets=type=>outgoing.filter(p=>p.type===type)
const post=(type,fields={})=>window.dispatchEvent({type:'message',source:window.parent,data:{__h:1,type,...fields}})
const errors=[]
console.error=(...args)=>errors.push(args[0])
let preReady
Object.assign(globalThis,{
 parent:{postMessage(p,dst){
   assert.equal(dst,'*')
   assert.equal(p.__g,1)
   outgoing.push(structuredClone(p))
   if(p.type==='ready'){
     preReady=[...requested];startComplete=true
     if(net)console.log('Link simulation',net,'Mbps / 80 ms, through initial JS ready',Math.round(timer.now()-begun),'ms,',transferred,'bytes')
   }
 }},
 setInterval(f,ms){const rec={f,ms,at:now+ms};timers.push(rec);return rec},
 clearInterval(rec){rec.f=noop},
 fetch:async name=>{
   requested.add(name);fetches.push(name)
   if(!packets('ready').length)await request(name)
   if(name==='flight.bin'&&failures.length<failCount){
     failures.push(name)
     return new Response('simulated failure',{status:503})
   }
   return new Response(readAsset(name))
 }
})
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
function tick(n=1,seconds=dt){
 for(let i=0;i<n;i++){
  now+=seconds*1000;for(const timer of timers)if(now>=timer.at){timer.f();timer.at+=timer.ms}
  if(visibleText.size>1024)visibleText.clear()
  const batch=[...frames.values()]
  frames.clear()
  for(const cb of batch)cb(now)
 }
}
const dt=1/60
let disposals=0
Object.assign(fakeGPU,{dispose:()=>disposals++,coordinateSystem:2000,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,xr:{enabled:false}})
// Test the separate on-demand scene script in the non-worker path.
const gpu=/new [\w$]+\(\{canvas:[\w$]+,antialias:!0,powerPreference:"high-performance",alpha:!1\}\)/g
const sceneScript=readAsset('scene.js').toString()
new vm.Script(sceneScript,{filename:'scene.js'})
assert.equal(sceneScript.match(gpu)?.length,1)
const append=doc.head.appendChild.bind(doc.head)
doc.head.appendChild=child=>{
 if(child.tagName!=='SCRIPT')return append(child)
 assert.notEqual(route,'worker','Worker fell back to main')
 assert.equal(child.src,'scene.js')
 assert.equal(packets('ready').length,1)
 fakeGPU.domElement=$('scene')
 vm.runInThisContext(sceneScript.replace(gpu,'globalThis.fakeGPU'),{filename:'scene.js',displayErrors:false})
 child.onload()
}
// Exercise production message handling, including worker-relative assets,
// in a separate JS realm. No browser or hardware timing is inferred.
let workerFailures=0,terminations=0,workerStarts=0
const sandbox=route==='webkit-sandbox'
if(sandbox){
 globalThis.origin='null'
 navigator.vendor='Apple Computer, Inc.'
}
if(route==='worker'||fallback||sandbox){
 doc.baseURI='https://game.invalid/session/index.html'
 globalThis.OffscreenCanvas=class extends EventTarget {
   constructor(w,h){super();this.width=w;this.height=h;if(w===1&&h===1)fakeGPU.domElement=this}
   getContext(){return context(this)}
   transferToImageBitmap(){return {width:this.width,height:this.height,close:noop}}
 }
 globalThis.createImageBitmap=async()=>({width:1024,height:512})
 globalThis.Worker=class {
   constructor(){
     workerStarts++
     assert.equal(packets('ready').length,1)
     const hub=new EventTarget()
     const realm={AbortController,AbortSignal,URL,Event,EventTarget,TextDecoder,TextEncoder,Response,Request,Headers,DecompressionStream,Blob,ArrayBuffer,Uint8Array,DataView,
       performance,createImageBitmap,OffscreenCanvas,console,setTimeout,clearTimeout,navigator:{},fakeGPU,
       addEventListener:hub.addEventListener.bind(hub),dispatchEvent:hub.dispatchEvent.bind(hub),
       fetch:name=>fetch(new URL(name).pathname.split('/session/')[1]),
       postMessage:data=>queueMicrotask(()=>{
         if(fallback&&data.type==='error'){
           assert.equal(data.asset,'flight.bin')
           assert.equal(failures.length,2)
           workerFailures++
         }else assert.notEqual(data.type,'error',data.message)
         this.onmessage?.({data})
       })}
     realm.self=realm
     this.ctx=vm.createContext(realm)
     vm.runInContext(sceneScript.replace(gpu,'globalThis.fakeGPU'),this.ctx)
   }
   postMessage(data){queueMicrotask(()=>this.ctx.onmessage({data:structuredClone(data)}))}
   terminate(){terminations++}
 }
}
if(route==='returning')window.name=JSON.stringify({feedStore:{'spaceu.attitude.1':'ok'}})
let bundles=0,inline=0
for(const [,attrs,content] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
 const src=attrs.match(/src="([^"]+)"/)?.[1]
 let script=content
 if(src){
   assert.equal(src,'spaceu.js')
   const text=readAsset(src).toString()
   // Verify the unaltered minified JS is syntactically valid before stubbing the GPU.
   new vm.Script(text,{filename:src,displayErrors:false})
   script=text
   bundles++
 }else inline++
 vm.runInThisContext(script,{filename:src||'inline-'+inline,displayErrors:false})
}
assert.equal(inline,2);assert.equal(bundles,1)
const preloads=[...html.matchAll(/<link rel="preload" href="([^"]+)" /g)].map(m=>m[1])
const dynamic=doc.head.children.filter(l=>l.rel==='preload')
assert.equal(dynamic.length,1)
assert.equal(dynamic[0].as,'image')
assert.equal(dynamic[0].href,width/height<=.72?'tower.webp':'pad.webp')
preloads.push(dynamic[0].href)
assert.deepEqual(preloads.filter(l=>['coast.bin','marsh.bin'].includes(l)),[])
for(const path of preloads)assert.ok(readAsset(path).length)
const takeOver=()=>{
 post('mode',{mode:'human'})
 post('input',{ev:{type:'tap',x:.28,y:.46}})
}
post('init',{mode:'ai',lang:locale,safe:safeInsets(),muted:true})
post('run',{on:true,visit})
if(early)takeOver()
let reconnects=0
for(let i=0;i<500&&(!draws||!glassPasses);i++){
 tick()
 if(errors.length>reconnects){
   const e=errors.at(-1)
   if(route!=='reconnect'||e.asset!=='flight.bin'||reconnects)throw e
   assert.equal($('retry').hidden,false)
   assert.match($('notice').textContent,/飞行场景下载中断/)
   assert.equal(packets('ready').length,1);assert.equal(packets('level').length,0)
   $('retry').click();reconnects++
   assert.ok($('retry').hidden)
 }
 await sleep(8)
}
assert.equal(packets('ready').length,1,$('notice').textContent)
assert.equal(reconnects,+(route==='reconnect'))
assert.equal(failures.length,failCount)
assert.equal(workerStarts,+(route==='worker'||fallback))
assert.equal(workerFailures,+fallback)
assert.equal(terminations,+fallback)
assert.ok($('retry').hidden)
assert.equal(disposals,reconnects+workerFailures,'Failed setup leaked a renderer')
assert.equal(fetches.filter(f=>f==='flight.bin').length,1+failCount)
assert.deepEqual(fetches.filter(f=>f==='coast.bin'||f==='marsh.bin'),Array(1+reconnects+workerFailures).fill(terrain))
assert.ok(!preReady.some(name=>name.startsWith('packs/')||name.endsWith('.bin')||name.startsWith('initial-')),'HD pack loaded before ready')
for(const path of preloads)if(path!=='spaceu.js')assert.ok(preReady.includes(path),'Unused preload '+path)
assert.ok(preReady.includes(lang==='zh'?'locales/zh-CN.json':'locales/en.json'))
assert.ok($('boot').hidden&&draws>0&&glassPasses>0)
assert.ok(scene.getObjectByName('Starship · S43'))
if(!early){
 assert.equal(body.dataset.play,'demo');tick(84)
 assert.equal(packets('level').length+packets('round').length+packets('store').length,0)
 takeOver()
}
tick(6)
assert.equal(body.dataset.play,'play')
for(const i of [0,1,2])assert.ok($('u-mode'+i),'No difficulty '+i)
assert.equal(packets('level').length,0)
tick(180)
assert.equal(packets('level').length,0)
if(route==='desktop')window.dispatchEvent({type:'keydown',code:'Enter',target:body})
else $('u-mode0').click()
tick()
assert.ok(!$('u-mode0')&&!$('u-understood'))
if(route!=='returning')assert.ok(packets('store').some(e=>e.data['spaceu.attitude.1']==='ok'))
post('input',{ev:{type:'tap',x:.28,y:.46}})
tick(6)
const first=packets('level')
assert.equal(first.length,1)
assert.deepEqual(first[0],{__g:1,type:'level',action:'start',attempt:1,visit,level:1,mode:1,replay:false})
const key=type=>window.dispatchEvent({type,code:'KeyD',key:'d',target:doc.body,repeat:false})
key('keydown')
for(let i=0;i<1500&&body.dataset.play!=='result';i++){
 tick()
 if(i%15===0)await sleep(1)
}
key('keyup')
assert.equal(body.dataset.play,'result')
assert.deepEqual(packets('level').map(e=>e.action),['start','fail'])
assert.equal(packets('level')[1].reason,'collision')
assert.equal(packets('round').length,1)
assert.equal(packets('round')[0].score,0)
const retry=$('u-retry')
assert.ok(retry&&!retry.hidden&&!retry.disabled,'Missing retry control')
retry.click();tick()
assert.ok(!$('u-understood'))
assert.equal(body.dataset.play,'play')
let direction=0,taps=0
for(let i=0;i<1500&&body.dataset.play!=='result';i++){
 if(i%24===0){
   const cue=[...visibleText].join(' ')
   direction=cue.includes('←')?-1:cue.includes('→')?1:0
   await sleep(1)
 }
 if(i%24===9&&direction){
   const p={button:0,clientX:width*(direction<0?.25:.75),clientY:height*.46,pointerId:27,pointerType:touch?'touch':'mouse'}
   window.dispatchEvent({type:'pointerdown',target:$('scene')})
   for(const type of ['pointerdown','pointerup'])$('scene').dispatchEvent({type,...p})
   taps++
 }
 visibleText.clear();tick()
}
assert.equal(body.dataset.play,'result')
assert.deepEqual(packets('level').map(e=>e.action),['start','fail','start','win'])
assert.deepEqual(packets('level').map(e=>e.attempt),[1,1,2,2])
assert.equal(packets('round').length,2)
assert.ok(packets('round').every(e=>e.visit===visit))
assert.ok(packets('round')[1].score>0&&taps>0)
assert.equal(packets('ready').length,1)
assert.equal(errors.length,reconnects)
for(const asset of ['noaa.jpg','detail.jpg','space.jpg','iss.jpg','engines.bin'])assert.ok(requested.has('packs/'+asset),'Missing '+asset)
console.log('PASS •',terrain,'ready ×1, automatic retries',Number(failCount>0),'manual reconnects',reconnects,
  'level 1 start → fail → retry → win, score',packets('round')[1].score,'taps',taps)

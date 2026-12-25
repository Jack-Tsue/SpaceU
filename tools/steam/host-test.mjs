// Run the packaged main process against a small Electron facade. No OS profile or GPU required.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {EventEmitter} from 'node:events'
import {createHash} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import path from 'node:path'

const code=readFileSync(new URL('./main.cjs',import.meta.url),'utf8')
const marker='<meta name="spaceu-desktop" content="1">'
const home='spaceu://game/index.html'
const turn=()=>new Promise(resolve=>setImmediate(resolve))
async function start({saved,verify=false,html=marker+'<script>game()</script>',gpu,wrongHash=false}={}){
 const bytes=Buffer.from(html)
 const disk=new Map([['index.html',bytes],['display.json',saved]])
 const fs={
   readFileSync:file=>disk.get(path.basename(file)),
   writeFileSync:(file,data)=>disk.set(path.basename(file),data),
   renameSync:(from,to)=>{disk.set(path.basename(to),disk.get(path.basename(from)));disk.delete(path.basename(from))}
 }
 const result={disk,events:[],display:{displayFrequency:144,scaleFactor:1.5},gpu}
 const app=result.app=Object.assign(new EventEmitter(),{
   whenReady:()=>Promise.resolve(),enableSandbox:()=>{result.sandbox=true},
   setName(){},getLocale:()=>'zh-CN',getPath:()=>'/test',
   getGPUInfo:async()=>{if(!result.gpu)throw Error('Unavailable');return result.gpu},
   exit:code=>{result.exit=code}
 })
 const powerMonitor=result.power=Object.assign(new EventEmitter(),{isOnBatteryPower:()=>false})
 const screen=result.screen=Object.assign(new EventEmitter(),{getDisplayMatching:()=>result.display})
 const renderer={
   window:{dispatchEvent:e=>{result.events.push(e);return true}},CustomEvent,
   location:{href:home},document:{querySelector:()=>({content:'1',getAttribute:()=>'Scene'})}
 }
 class BrowserWindow extends EventEmitter{
   constructor(opts){
     super()
     result.options=opts
     result.win=this
     this.webContents=Object.assign(new EventEmitter(),{
       setWindowOpenHandler:fn=>{result.open=fn},isDestroyed:()=>false,getURL:()=>result.url,
       executeJavaScript:async js=>runInNewContext(js,renderer)
     })
   }
   async loadURL(url){result.url=url}
   setMenu(menu){result.menu=menu}
   setMenuBarVisibility(value){result.bar=value}
   isFullScreen(){return !!result.full}
   setFullScreen(value){result.full=value;this.emit(value?'enter-full-screen':'leave-full-screen')}
   show(){result.show=true}
   getBounds(){return {}}
 }
 const Menu={buildFromTemplate:([entry])=>({
   items:entry.submenu,getMenuItemById:id=>entry.submenu.find(item=>item.id===id)
 })}
 const session={defaultSession:{
   setPermissionCheckHandler:fn=>{result.permissions=fn},setPermissionRequestHandler(){},
   protocol:{handle:(_,fn)=>{result.handler=fn}}
 }}
 const electron={app,screen,powerMonitor,Menu,BrowserWindow,session,protocol:{registerSchemesAsPrivileged(){}},
   dialog:{showErrorBox:(_,error)=>{result.error=error}}}
 const modules={'node:fs':fs,'node:path':path,'node:crypto':{createHash},electron,
   './package.json':{htmlSha256:wrongHash?'bad':createHash('sha256').update(bytes).digest('hex')}}
 runInNewContext(code,{__dirname:'/test',process:{argv:verify?['--verify-shell']:[],pid:42},
   Response,require:name=>{assert.ok(Object.hasOwn(modules,name));return modules[name]}})
 await turn()
 result.press=key=>result.menu.items.find(x=>x.accelerator===key).click()
 result.latest=()=>JSON.parse(JSON.stringify(result.events.at(-1).detail))
 return result
}

test('offline host verifies desktop marker, content hash, strict CSP and sandbox without a GPU',async()=>{
 const r=await start({verify:true,saved:'{"mode":"quality","fullscreen":true}'})
 assert.equal(r.exit,0)
 assert.ok(!r.show&&!r.full&&r.sandbox)
 const prefs=r.options.webPreferences
 assert.ok(prefs.contextIsolation&&prefs.sandbox&&prefs.webSecurity)
 assert.ok(!prefs.nodeIntegration&&!prefs.preload&&!prefs.webviewTag&&!prefs.devTools)
 assert.equal(r.permissions(null,'camera'),false)
 assert.equal(r.open().action,'deny')
 const response=r.handler({url:home,method:'GET'})
 assert.equal(response.status,200)
 const csp=response.headers.get('Content-Security-Policy')
 assert.ok(csp.includes("script-src 'sha256-"+createHash('sha256').update('game()').digest('base64')+"'"))
 assert.doesNotMatch(csp,/unsafe-eval|script-src [^;]*unsafe-inline/)
 assert.equal(r.handler({url:home+'/extra',method:'GET'}).status,404)
 assert.equal((await start({verify:true,html:'web'})).exit,1)
 assert.equal((await start({verify:true,wrongHash:true})).exit,1)
 assert.equal(r.disk.get('display.json'),'{"mode":"quality","fullscreen":true}')
})

test('fullscreen and display modes persist and corrupt preferences fall back to auto',async()=>{
 const r=await start({saved:'invalid'})
 assert.equal(r.show,true)
 assert.equal(r.events[0].type,'spaceu-host')
 assert.deepEqual(r.latest(),{platform:'windows',gpuTier:'balanced',scale:1.5,refreshHz:144,
   lowPower:false,thermal:'nominal',mode:'auto'})
 r.press('F11')
 assert.ok(r.full&&!r.bar)
 for(const [key,mode] of [['Ctrl+3','performance'],['Ctrl+1','auto'],['Ctrl+2','quality']]){
   r.press(key)
   assert.equal(r.latest().mode,mode)
 }
 const restored=await start({saved:r.disk.get('display.json')})
 assert.ok(restored.full&&!restored.bar)
 assert.equal(restored.latest().mode,'quality')
 restored.press('F11')
 assert.ok(!restored.full&&restored.bar)
 assert.deepEqual(JSON.parse(restored.disk.get('display.json')),{fullscreen:false,mode:'quality'})
})

test('only sanitized GPU, display, battery and throttling signals reach the game',async()=>{
 const r=await start({gpu:{gpuDevice:[{active:true,deviceString:'GeForce RTX 4070; private-adapter-id'}]}})
 assert.equal(r.latest().gpuTier,'high')
 assert.ok(!JSON.stringify(r.latest()).includes('private-adapter-id'))
 r.gpu={auxAttributes:{softwareRendering:true}}
 r.app.emit('gpu-info-update')
 await turn()
 assert.equal(r.latest().gpuTier,'low')
 r.power.emit('on-battery')
 assert.equal(r.latest().lowPower,true)
 r.power.emit('on-ac')
 assert.equal(r.latest().lowPower,false)
 for(const [limit,expected] of [[90,'fair'],[60,'serious'],[25,'critical'],[100,'nominal']]){
   r.power.emit('speed-limit-change',{}, {limit})
   assert.equal(r.latest().thermal,expected)
 }
 r.display={displayFrequency:0,scaleFactor:NaN}
 r.screen.emit('display-metrics-changed')
 assert.equal(r.latest().refreshHz,60)
 assert.equal(r.latest().scale,1)
 r.display={displayFrequency:120,scaleFactor:2}
 r.win.emit('move')
 assert.equal(r.latest().refreshHz,120)
 assert.equal(r.latest().scale,2)
 const count=r.events.length
 r.win.emit('resize')
 r.win.emit('closed')
 r.power.emit('on-battery')
 assert.equal(r.events.length,count)
})

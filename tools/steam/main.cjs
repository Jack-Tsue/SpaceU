// Only the verified desktop document receives sanitized display hints. No preload or IPC.
'use strict'
const {app, BrowserWindow, protocol, session, dialog, Menu, powerMonitor, screen} = require('electron')
const {readFileSync,writeFileSync,renameSync} = require('node:fs')
const {join} = require('node:path')
const {createHash} = require('node:crypto')
const {htmlSha256} = require('./package.json')
const home = 'spaceu://game/index.html'
const verifying = process.argv.includes('--verify-shell')
let window
const modes = ['auto','quality','performance']

function gpuTier(info){
  const devices=info?.gpuDevice || []
  const active=devices.find(device=>device.active) || devices[0]
  const name=[info?.auxAttributes?.glRenderer,active?.deviceString].join(' ')
  if(info?.auxAttributes?.softwareRendering || active?.vendorId===0x1414 ||
    /swiftshader|llvmpipe|basic render|microsoft warp|intel.*(?:uhd|hd graphics)/i.test(name))return 'low'
  if(/\b(?:RTX\s*[2-6]\d{3}|GTX\s*(?:10[678]0|16[56]0)|RX\s*(?:[56][6-9]00|[79][6-9]00)|Arc.*[AB][5-7]\d\d)\b/i.test(name))return 'high'
  return 'balanced'
}

function hostControls(win){
  const view=win.webContents, prefs=join(app.getPath('userData'),'display.json')
  const zh=app.getLocale().startsWith('zh')
  const labels=zh?['自动','画质优先','性能优先']:['Automatic','Quality','Performance']
  let mode='auto',fullscreen=false
  if(!verifying)try{
    const saved=JSON.parse(readFileSync(prefs,'utf8'))
    if(modes.includes(saved.mode))mode=saved.mode
    fullscreen=saved.fullscreen===true
  }catch{/* First launch or stale preferences. */}
  function persist(){
    if(verifying)return
    try{
      const tmp=prefs+'.'+process.pid+'.tmp'
      writeFileSync(tmp,JSON.stringify({mode,fullscreen}),{mode:0o600})
      renameSync(tmp,prefs)
    }catch{/* Read-only profiles can still run and change settings for this session. */}
  }
  let tier='balanced',thermal='nominal',ready=false,last='',closed=false
  const battery=()=>{try{return powerMonitor.isOnBatteryPower()===true}catch{return false}}
  let lowPower=battery()
  function state(){
    const display=screen.getDisplayMatching(win.getBounds())
    const hz=display?.displayFrequency,scale=display?.scaleFactor
    return {platform:'windows',gpuTier:tier,refreshHz:Number.isFinite(hz)&&hz>1?hz:60,
      scale:Number.isFinite(scale)&&scale>0?scale:1,lowPower,thermal,mode}
  }
  async function emit(){
    if(!ready||closed||view.isDestroyed()||view.getURL()!==home)return
    const json=JSON.stringify(state())
    if(last===json)return
    last=json
    // JSON contains only validated numbers, booleans and enums. Never inject adapter strings.
    await view.executeJavaScript('window.__SPACEU_HOST__=Object.freeze('+json+');'+
      'window.dispatchEvent(new CustomEvent("spaceu-host",{detail:window.__SPACEU_HOST__}))')
  }
  function update(){emit().catch(()=>{last=''})}
  const menu=Menu.buildFromTemplate([
    {label:zh?'显示':'Display',submenu:[
      {id:'fullscreen',type:'checkbox',label:zh?'全屏':'Full screen',accelerator:'F11',checked:fullscreen,
        click:()=>win.setFullScreen(!win.isFullScreen())},
      {type:'separator'},
      ...modes.map((value,i)=>({type:'radio',label:labels[i],accelerator:'Ctrl+'+(i+1),checked:mode===value,
        click:()=>{mode=value;persist();update()}}))
    ]}
  ])
  win.setMenu(menu)
  const listeners=[]
  function listen(emitter,name,fn){
    emitter.on(name,fn)
    listeners.push(()=>emitter.removeListener(name,fn))
  }
  function setFull(value){
    fullscreen=value
    menu.getMenuItemById('fullscreen').checked=value
    win.setMenuBarVisibility(!value)
    persist()
    update()
  }
  listen(win,'enter-full-screen',()=>setFull(true))
  listen(win,'leave-full-screen',()=>setFull(false))
  if(fullscreen)win.setFullScreen(true)
  for(const name of ['move','resize'])listen(win,name,update)
  for(const name of ['display-metrics-changed','display-added','display-removed'])listen(screen,name,update)
  listen(powerMonitor,'on-battery',()=>{lowPower=true;update()})
  listen(powerMonitor,'on-ac',()=>{lowPower=false;update()})
  // Windows reports CPU speed limits rather than temperatures. These are conservative hints.
  listen(powerMonitor,'speed-limit-change',(_e,{limit})=>{
    if(!Number.isFinite(limit)||limit<0||limit>100)return
    thermal=limit<50?'critical':limit<75?'serious':limit<100?'fair':'nominal'
    update()
  })
  let probing=false
  async function probe(){
    if(probing||closed)return
    probing=true
    try{
      const info=await app.getGPUInfo('complete')
      tier=gpuTier(info)
      update()
    }catch{/* Keep balanced defaults on machines with no available GPU information. */}
    finally{probing=false}
  }
  listen(app,'gpu-info-update',probe)
  listen(powerMonitor,'resume',()=>{lowPower=battery();update();probe()})
  win.once('closed',()=>{closed=true;for(const remove of listeners)remove()})
  probe()
  return async()=>{ready=true;await emit()}
}

app.enableSandbox()
app.setName('SpaceU')
protocol.registerSchemesAsPrivileged([
  {scheme:'spaceu',privileges:{standard:true,secure:true}}
])

async function start(){
  const html = readFileSync(join(__dirname, 'index.html'))
  if(createHash('sha256').update(html).digest('hex') !== htmlSha256 ||
      !html.includes('<meta name="spaceu-desktop" content="1">'))
    throw new Error('SpaceU game files are incomplete. Verify installed files.')
  // Hash exactly the inline scripts in the single-file game. Chromium normalizes CRLF.
  const scripts = [...html.toString('utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(([,s])=>"'sha256-"+createHash('sha256').update(s.replace(/\r\n?/g,'\n')).digest('base64')+"'")
  const csp = [
    "default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
    "style-src 'unsafe-inline'", 'script-src '+scripts.join(' '), 'img-src data: blob:',
    'font-src data:', 'media-src data: blob:', 'connect-src data: blob:', 'worker-src blob:'
  ].join('; ')
  const sandbox = session.defaultSession
  sandbox.setPermissionCheckHandler((_wc,permission)=>permission==='fullscreen')
  sandbox.setPermissionRequestHandler((_wc,permission,reply)=>reply(permission==='fullscreen'))
  sandbox.protocol.handle('spaceu', req=>{
    if(req.url!==home || req.method!=='GET') return new Response(null,{status:404})
    return new Response(html,{headers:{
      'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':csp,
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
    }})
  })
  window = new BrowserWindow({
    width:1440,height:900,minWidth:720,minHeight:480,show:false,
    title:'SpaceU',backgroundColor:'#000000',autoHideMenuBar:false,
    webPreferences:{
      sandbox:true,nodeIntegration:false,contextIsolation:true,
      webSecurity:true,webviewTag:false,devTools:false
    }
  })
  const view = window.webContents
  view.setWindowOpenHandler(()=>({action:'deny'}))
  view.on('will-navigate',event=>event.preventDefault())
  view.on('will-attach-webview',event=>event.preventDefault())
  const sendInitialState=hostControls(window)
  window.on('closed',()=>{window=null})
  await window.loadURL(home)
  await sendInitialState()
  if(verifying){
    // Packaging and renderer-isolation smoke test. GPU gameplay is tested separately.
    const ok = await view.executeJavaScript(`location.href==='spaceu://game/index.html'
      && !!document.querySelector('canvas#scene') && !!document.querySelector('canvas#overlay')
      && document.querySelector('#scene').getAttribute('aria-label')!=='SpaceU'
      && document.querySelector('meta[name="spaceu-desktop"]')?.content==='1'
      && window.__SPACEU_HOST__?.platform==='windows' && window.__SPACEU_HOST__.mode==='auto'
      && window.__SPACEU_HOST__.refreshHz>1 && window.__SPACEU_HOST__.scale>0
      && typeof window.require==='undefined' && typeof window.process==='undefined'`)
    app.exit(ok?0:2)
  }else window.show()
}

app.on('window-all-closed',()=>app.quit())
app.whenReady().then(start).catch(error=>{
  if(!verifying)dialog.showErrorBox('SpaceU',error.message)
  app.exit(1)
})

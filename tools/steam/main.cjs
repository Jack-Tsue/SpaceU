// The renderer gets the same offline document as Web, no preload and no bridge.
'use strict'
const {app, BrowserWindow, protocol, session, dialog} = require('electron')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {createHash} = require('node:crypto')
const {htmlSha256} = require('./package.json')
const home = 'spaceu://game/index.html'
const verifying = process.argv.includes('--verify-shell')
let window

app.enableSandbox()
app.setName('SpaceU')
protocol.registerSchemesAsPrivileged([
  {scheme:'spaceu',privileges:{standard:true,secure:true}}
])

async function start(){
  const html = readFileSync(join(__dirname, 'index.html'))
  if(createHash('sha256').update(html).digest('hex') !== htmlSha256)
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
    title:'SpaceU',backgroundColor:'#000000',autoHideMenuBar:true,
    webPreferences:{
      sandbox:true,nodeIntegration:false,contextIsolation:true,
      webSecurity:true,webviewTag:false,devTools:false
    }
  })
  window.removeMenu()
  const view = window.webContents
  view.setWindowOpenHandler(()=>({action:'deny'}))
  view.on('will-navigate',event=>event.preventDefault())
  view.on('will-attach-webview',event=>event.preventDefault())
  view.on('before-input-event',(event,key)=>{
    if(key.type==='keyDown' && key.key==='F11' && !key.isAutoRepeat){
      event.preventDefault()
      window.setFullScreen(!window.isFullScreen())
    }
  })
  window.on('closed',()=>{window=null})
  await window.loadURL(home)
  if(verifying){
    // Packaging and renderer-isolation smoke test. GPU gameplay is tested separately.
    const ok = await view.executeJavaScript(`location.href==='spaceu://game/index.html'
      && !!document.querySelector('canvas#scene') && !!document.querySelector('canvas#overlay')
      && document.querySelector('#scene').getAttribute('aria-label')!=='SpaceU'
      && typeof window.require==='undefined' && typeof window.process==='undefined'`)
    app.exit(ok?0:2)
  }else window.show()
}

app.on('window-all-closed',()=>app.quit())
app.whenReady().then(start).catch(error=>{
  if(!verifying)dialog.showErrorBox('SpaceU',error.message)
  app.exit(1)
})

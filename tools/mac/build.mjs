// Requires Xcode's macOS SDK, targeting Apple silicon.
// The app serves one immutable document under a stable origin. Ad hoc signing is local only.
import fs from 'node:fs'
import path from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const here=import.meta.dirname,root=path.resolve(here,'../..')
const build=path.join(root,'build'),dest=path.join(build,'mac')
const run=(tool,...args)=>execFileSync('/usr/bin/'+tool,args,{stdio:'inherit',cwd:here})
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
const digest=data=>createHash('sha256').update(data).digest('base64')
assert.equal(process.platform,'darwin','Build the native macOS app with Xcode on macOS')
const {version}=JSON.parse(read('package.json'))
assert.match(version,/^\d+\.\d+\.\d+$/)
const html=read('build/desktop/index.html')
assert.ok(html.includes('name="spaceu-version" content="'+version+'"')&&html.includes('spaceuDesktop')&&
  html.includes('id="scene"')&&html.includes('id="overlay"')&&!/<(?:script|link)\b[^>]*(?:src|href)\s*=/i.test(html),
  'Expected the self-contained desktop build for this version')
const scripts=Array.from(html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi),
  ([,s])=>"'sha256-"+digest(s.replace(/\r\n?/g,'\n'))+"'")
assert.ok(scripts.length)
// Staging outside iCloud Drive prevents Finder metadata from changing the signed bundle.
const stage=fs.mkdtempSync(path.join(tmpdir(),'SpaceU-mac-'))
const app=path.join(stage,'SpaceU.app'),contents=path.join(app,'Contents')
const mac=path.join(contents,'MacOS'),assets=path.join(contents,'Resources')
const binary=path.join(mac,'SpaceU'),zip='SpaceU-macOS-arm64.zip'
try{
  fs.mkdirSync(mac,{recursive:true})
  fs.mkdirSync(assets)
  const info={
    CFBundleDevelopmentRegion:'en',CFBundleIdentifier:'com.spaceu.flight',CFBundleDisplayName:'SpaceU',
    CFBundleName:'SpaceU',CFBundleExecutable:'SpaceU',CFBundlePackageType:'APPL',CFBundleInfoDictionaryVersion:'6.0',
    CFBundleShortVersionString:version,CFBundleVersion:version,LSMinimumSystemVersion:'14.0',
    LSApplicationCategoryType:'public.app-category.simulation-games',NSHighResolutionCapable:true,LSSupportsGameMode:true,
    NSSupportsAutomaticGraphicsSwitching:true,NSPrincipalClass:'NSApplication',
    SpaceUHTMLDigest:digest(html),SpaceUScripts:scripts.join(' ')
  }
  const icon=path.join(here,'AppIcon.icns')
  if(fs.existsSync(icon)){
    info.CFBundleIconFile='AppIcon.icns'
    fs.writeFileSync(path.join(assets,info.CFBundleIconFile),fs.readFileSync(icon))
  }
  const plist=path.join(contents,'Info.plist')
  fs.writeFileSync(plist,JSON.stringify(info))
  run('plutil','-convert','xml1',plist)
  fs.writeFileSync(path.join(assets,'index.html'),html)
  run('xcrun','--sdk','macosx','swiftc','-swift-version','5','-parse-as-library','-O',
    '-target','arm64-apple-macosx14.0','-module-name','SpaceU','Shell.swift','Verification.swift','Campaign.swift','-o',binary)
  assert.equal(execFileSync('/usr/bin/lipo',['-archs',binary],{encoding:'utf8'}).trim(),'arm64')
  run('codesign','--force','--sign','-','--options','runtime','--timestamp=none',app)
  run('codesign','--verify','--strict','--verbose=2',app)
  run('ditto','-c','-k','--keepParent','--norsrc',app,path.join(stage,zip))
  fs.mkdirSync(dest,{recursive:true})
  for(const name of ['SpaceU.app',zip]){
    const target=path.join(dest,name)
    if(fs.existsSync(target)){
      if(name.endsWith('.app'))assert.ok(fs.existsSync(path.join(target,'Contents/MacOS/SpaceU')),'Refusing to overwrite unknown app')
      fs.renameSync(target,path.join(stage,'old-'+name))
    }
    fs.renameSync(path.join(stage,name),target)
  }
  console.log('SpaceU '+version+' · macOS 14+ arm64 · ad hoc signature · build/mac/'+zip)
}finally{fs.rmSync(stage,{recursive:true,force:true})}

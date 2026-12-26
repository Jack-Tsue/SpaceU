import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {buildId,deploy} from './deploy.mjs'
import {mirrorArtifact} from '../gate.mjs'

const sha=data=>createHash('sha256').update(data).digest('hex')
const head='1'.repeat(40),version='2.5.0',app='content/resources/app/'
const stdout='[2026-01-01 10:00:00] Successfully finished AppID 7642180 build (BuildID 88719).\r\n'
const never=()=>assert.fail('SteamCMD must not run')
function fixture(t){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'SpaceU test-')),root=path.join(tmp,'checkout')
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}))
 const file=name=>path.join(root,name)
 const write=(name,data)=>{
   fs.mkdirSync(path.dirname(file(name)),{recursive:true})
   fs.writeFileSync(file(name),data)
 }
 const web='<meta name="spaceu-version" content="'+version+'">'
 const desktop=web+'<meta name="spaceu-desktop" content="1">'
 const runtime={version:'45.8.2',sha256:'2'.repeat(64)}
 const meta={version,target:'win32-x64',kind:'desktop-candidate',entry:'content/SpaceU.exe',htmlSha256:sha(desktop),webSha256:sha(web),runtime,previewOnly:true}
 const exe=Buffer.alloc(256)
 exe.write('MZ');exe.writeUInt32LE(128,60);exe.writeUInt32LE(0x4550,128);exe.writeUInt16LE(0x8664,132)
 const shared={
   [app+'index.html']:desktop,[app+'main.cjs']:'fixture',
   [app+'package.json']:JSON.stringify({version,main:'main.cjs',htmlSha256:sha(desktop)}),
   'scripts/app_build.vdf.in':'preview','scripts/depot_build.vdf.in':'preview'
 }
 const report={tested:true,version,commit:head,web:sha(web),desktop:sha(desktop),
   steam:Object.fromEntries(Object.entries(shared).map(([key,data])=>[key,sha(data)]))}
 const files={...shared,'candidate.json':JSON.stringify(meta),'content/SpaceU.exe':exe,'content/version':runtime.version,
   'content/LICENSE':'a','content/LICENSES.chromium.html':'b','content/resources.pak':'c','content/icudtl.dat':'d'}
 const env={STEAM_APP_ID:'7642180',STEAM_DEPOT_ID:'7642181',STEAM_BUILD_ACCOUNT:'test_builder',
   STEAMCMD_PATH:path.join(tmp,'steamcmd.exe'),STEAM_PASSWORD:'never-forward'}
 const options={root,head,mode:'--upload',env}
 write('package.json',JSON.stringify({version}))
 write('tools/steam/runtime.json',JSON.stringify(runtime))
 write('tools/steam/main.cjs',shared[app+'main.cjs'])
 write('dist/index.html',web)
 write('build/desktop/index.html',desktop)
 fs.writeFileSync(env.STEAMCMD_PATH,'inert')
 const refresh=()=>{
   write('build/manifest.json',JSON.stringify(report))
   const lines=[]
   for(const [name,data] of Object.entries(files)){
     write('build/steam/'+name,data)
     lines.push(sha(data)+'  '+name)
   }
   const sums=lines.join('\n')+'\n'
   write('build/steam/SHA256SUMS',sums)
   env.STEAM_SUMS_SHA256=sha(sums)
 }
 refresh()
 return {file,write,options,env,files,refresh,meta,report}
}
test('keep app staging stable across repeated builds in a synced folder',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spaceu-mirror-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const src=path.join(dir,'candidate'),dest=path.join(dir,'build','steam-app')
 fs.mkdirSync(path.join(src,'content'),{recursive:true})
 fs.writeFileSync(path.join(src,'candidate.json'),'{}')
 fs.writeFileSync(path.join(src,'content','resource'),'a')
 mirrorArtifact(src,dest)
 const metadata=path.join(dest,'candidate.json')
 fs.utimesSync(metadata,1000000,1000000)
 const before=fs.statSync(dest)
 fs.writeFileSync(path.join(dest,'candidate 2.json'),'stale')
 fs.mkdirSync(path.join(dest,'content 2'))
 fs.writeFileSync(path.join(src,'content','resource'),'b')
 mirrorArtifact(src,dest)
 assert.equal(fs.statSync(dest).ino,before.ino)
 assert.equal(fs.statSync(metadata).mtimeMs,1000000000)
 assert.deepEqual(fs.readdirSync(dest).sort(),['candidate.json','content'])
 assert.equal(fs.readFileSync(path.join(dest,'content','resource'),'utf8'),'b')
 for(const dst of ['play','build/steam','build','release'])
   assert.throws(()=>mirrorArtifact(src,path.join(dir,dst)),/disposable/)
 if(process.platform!=='win32'){
   fs.unlinkSync(metadata)
   fs.symlinkSync(path.join(src,'candidate.json'),metadata)
   assert.throws(()=>mirrorArtifact(src,dest),/regular build file/)
 }
})

test('offline preview needs neither credentials nor SteamCMD and cannot upload sample IDs',t=>{
 const {options,env,file,report}=fixture(t)
 Object.assign(env,{STEAM_APP_ID:'1000000001',STEAM_DEPOT_ID:'1000000002'})
 delete env.STEAMCMD_PATH
 delete env.STEAM_BUILD_ACCOUNT
 const receipt=deploy({...options,mode:'--dry-run'},never)
 assert.equal(receipt.status,'dry-run')
 assert.equal(receipt.htmlSha256,report.desktop)
 assert.equal(receipt.webSha256,report.web)
 assert.notEqual(receipt.webSha256,receipt.htmlSha256)
 assert.throws(()=>deploy(options,never),/placeholder/)
 assert.ok(!fs.existsSync(file('build/steam-receipt.json')))
})
for(const branch of ['','qa-flight'])test('stage only verified game data and sanitize receipt '+(branch||'upload only'),t=>{
 const {options,env,file}=fixture(t)
 env.STEAM_BRANCH=branch
 let calls=0
 const receipt=deploy(options,(cmd,args,opts)=>{
   calls++
   assert.equal(cmd,env.STEAMCMD_PATH)
   assert.deepEqual(args,['+login','test_builder','+run_app_build',args[3],'+quit'])
   assert.deepEqual(opts.stdio,['ignore','pipe','pipe'])
   assert.equal(opts.shell,false)
   assert.ok(!JSON.stringify(opts.env).includes('never-forward'))
   const vdf=fs.readFileSync(args[3],'utf8'),scripts=path.dirname(args[3])
   assert.match(vdf,/"AppID" "7642180"/)
   assert.match(vdf,/"Preview" "0"/)
   assert.match(vdf,/"ContentRoot" "\.\.\/content\/"/)
   if(branch)assert.match(vdf,/"SetLive" "qa-flight"/)
   else assert.doesNotMatch(vdf,/SetLive/)
   assert.match(fs.readFileSync(path.join(scripts,'depot_build.vdf'),'utf8'),/"DepotID" "7642181"/)
   assert.ok(fs.existsSync(path.join(scripts,'../content/SpaceU.exe')))
   assert.ok(!fs.existsSync(path.join(scripts,'../content/candidate.json')))
   return {status:0,stdout,stderr:'test_builder never-forward'}
 })
 assert.equal(calls,1)
 assert.equal(receipt.buildId,'88719')
 assert.equal(receipt.testBranchRequested,!!branch)
 const disk=fs.readFileSync(file('build/steam-receipt.json'),'utf8')
 assert.deepEqual(JSON.parse(disk),receipt)
 assert.doesNotMatch(disk,/test_builder|never-forward|764218|qa-flight|steamcmd/i)
 assert.ok(!fs.readdirSync(file('build')).some(x=>x.startsWith('.steampipe-')))
})
test('refuse placeholders, command injection, anonymous and public branches',t=>{
 const {options,env}=fixture(t)
 for(const [key,values] of Object.entries({
   STEAM_APP_ID:['','0','480','123456','{{APP_ID}}','7642181','4294967296'],
   STEAM_DEPOT_ID:['','1001','7642180','7891234"'],
   STEAM_BRANCH:['default','Public','PROD','bad\nbranch','../escape','"SetLive"'],
   STEAM_BUILD_ACCOUNT:['anonymous','bad +quit',''],STEAMCMD_PATH:['./steamcmd','']
 }))for(const val of values)assert.throws(()=>deploy({...options,env:{...env,[key]:val}},never),/Steam|branch|account/)
})
test('wrong head, untested manifest, version and build inputs are rejected',t=>{
 const {options,refresh,report,files,meta,write,file}=fixture(t)
 write('steamcmd.exe','inert')
 assert.throws(()=>deploy({...options,env:{...options.env,STEAMCMD_PATH:file('steamcmd.exe')}},never),/outside/)
 assert.throws(()=>deploy({...options,head:'a'.repeat(40)},never),/commit/)
 report.tested=false;refresh()
 assert.throws(()=>deploy(options,never),/commit/)
 report.tested=true;report.version='0.0.0';refresh()
 assert.throws(()=>deploy(options,never),/Version/)
 report.version=version;files['candidate.json']=JSON.stringify({...meta,kind:'app-only'});refresh()
 assert.throws(()=>deploy(options,never),/candidate/)
 files['candidate.json']=JSON.stringify(meta);files['content/SpaceU.exe'].writeUInt16LE(0,132);refresh()
 assert.throws(()=>deploy(options,never),/x64/)
 files[app+'index.html']='swapped';refresh()
 assert.throws(()=>deploy(options,never),/Packaged/)
 write('dist/index.html','changed')
 assert.throws(()=>deploy(options,never),/Web/)
})
test('reject mismatched desktop payload, even if repackaged with updated checksums',t=>{
 const {options,report,write,refresh,files,file}=fixture(t)
 const web=fs.readFileSync(file('dist/index.html'))
 files[app+'index.html']=web
 refresh()
 assert.throws(()=>deploy(options,never),/Packaged/)
 write('build/desktop/index.html',web)
 assert.throws(()=>deploy(options,never),/Desktop/)
 report.desktop=sha(web)
 refresh()
 assert.throws(()=>deploy(options,never),/Desktop/)
})
test('untrusted checksum paths, unexpected files, links and modified payloads fail closed',t=>{
 const {options,file,write,env,refresh}=fixture(t)
 env.STEAM_SUMS_SHA256='f'.repeat(64)
 assert.throws(()=>deploy(options,never),/digest/)
 const bad=sha('outside')+'  ../../escape\n'
 write('build/steam/SHA256SUMS',bad);env.STEAM_SUMS_SHA256=sha(bad)
 assert.throws(()=>deploy(options,never),/inventory/)
 refresh()
 write('build/steam/content/SpaceU.exe','changed')
 assert.throws(()=>deploy(options,never),/inventory/)
 refresh()
 write('build/steam/content/extra','unexpected')
 assert.throws(()=>deploy(options,never),/inventory/)
 fs.linkSync(file('build/steam/content/extra'),file('build/steam/content/link'))
 assert.throws(()=>deploy(options,never),/link/)
 fs.unlinkSync(file('build/steam/content/link'))
 fs.symlinkSync(file('tools'),file('build/steam/content/alias'),'junction')
 assert.throws(()=>deploy(options,never),/link/)
})
test('success requires one matching positive BuildID and no failure signal',t=>{
 const {options,file}=fixture(t)
 for(const bad of [{status:1},{signal:'SIGTERM'},{error:Error('timeout')},{stderr:'ERROR! failed to set live'},
   {stdout:''},{stdout:'BuildID 88719'},{stdout:stdout+stdout},{stdout:stdout.replace('88719','0')},
   {stdout:stdout.replace('Successfully','Not successfully')},
   {stdout:stdout.replace('7642180','7642181')}])
   assert.throws(()=>buildId({status:0,stdout,...bad},'7642180'),/Steam/)
 assert.throws(()=>deploy(options,()=>({status:0,stdout:'no receipt'})),/Steam/)
 assert.ok(!fs.existsSync(file('build/steam-receipt.json')))
})

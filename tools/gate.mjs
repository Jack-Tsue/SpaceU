import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
export const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
export const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n')
export const checksum=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex')
// Only refresh disposable build outputs. Replacing the directory itself
// can cause a cloud sync client to restore duplicate "file 2" entries while
// the campaign tests are running. Keep unchanged files and directories.
export function mirrorArtifact(from,to){
 const dest=path.resolve(to),dir=path.dirname(dest)
 if(path.basename(dir)!=='build'||!['taptap','steam-app'].includes(path.basename(dest)))
   throw Error('Expected a disposable build target')
 const parent=fs.lstatSync(dir,{throwIfNoEntry:false})
 if(parent&&!parent.isDirectory())throw Error('Expected a build directory')
 copyArtifact(from,dest)
}
function copyArtifact(from,to){
 const root=fs.lstatSync(to,{throwIfNoEntry:false})
 if(root&&!root.isDirectory())throw Error('Expected a build directory')
 fs.mkdirSync(to,{recursive:true})
 const names=new Set(fs.readdirSync(from))
 for(const name of fs.readdirSync(to)){
   if(!names.has(name))fs.rmSync(path.join(to,name),{recursive:true,force:true})
 }
 for(const name of names){
   const src=path.join(from,name),dest=path.join(to,name)
   const input=fs.lstatSync(src)
   if(input.isDirectory()){copyArtifact(src,dest);continue}
   const file=fs.lstatSync(dest,{throwIfNoEntry:false})
   if(!input.isFile()||(file&&(!file.isFile()||file.nlink!==1)))throw Error('Expected a regular build file')
   if(file&&file.size===input.size&&fs.readFileSync(src).equals(fs.readFileSync(dest)))continue
   fs.copyFileSync(src,dest)
 }
}
export function files(dir){
 const names=[]
 function walk(prefix){
  for(const e of fs.readdirSync(dir+'/'+prefix,{withFileTypes:true})){
   if(e.name==='.DS_Store'||(dir==='play'&&!prefix&&e.name==='.taptap-play.json'))continue
   const name=prefix+e.name
   assert.ok(!e.name.startsWith('.')&&!e.isSymbolicLink(),'Unexpected hidden file or symlink: '+name)
   if(e.isDirectory())walk(name+'/')
   else names.push(name)
  }
 }
 walk('')
 return Object.fromEntries(names.sort().map(name=>[name,checksum(dir+'/'+name)]))
}
export function sourceHash(){
 const inputs=['package.json','package-lock.json','build.mjs','check.mjs','integration.mjs','audio-test.mjs','missions-test.mjs','flight16-test.mjs','tools/browser-source.mjs','tools/version.mjs','tools/gate.mjs','tools/pipeline.mjs','tools/web-tests.mjs']
 for(const dir of ['src','vendor/three','shots','release','tools/desktop','tools/mac','tools/steam','tools/deploy','geo']){
  for(const name of fs.readdirSync(dir,{recursive:true})){
   const key=dir+'/'+name.replaceAll('\\','/')
   if(key.split('/').some(s=>s.startsWith('.'))||!fs.statSync(key).isFile())continue
   if(key==='tools/deploy/target.json')continue
   if(dir==='geo'&&!/\.(jpg|deflate)$/.test(key))continue
   if(dir==='release'&&(/\/(taptap-play\.mjs|receipt\.json|receipts\/.*)$/.test(key)||key.endsWith('.png')))continue
   if(/\.(md|log|tmp)$/.test(key))continue
   inputs.push(key)
  }
 }
 const hash=createHash('sha256')
 for(const name of inputs.sort())hash.update(name+'\0'+checksum(name)+'\n')
 return hash.digest('hex')
}
export function manifest(tested){
 const pkg=read('package.json'), web=checksum('dist/index.html'), tap=files('build/taptap')
 const desktop=checksum('build/desktop/index.html'),steam=read('build/steam-app/candidate.json')
 assert.notEqual(desktop,web,'Desktop renderer was not built')
 assert.equal(steam.htmlSha256,desktop)
 assert.equal(steam.webSha256,web)
 assert.equal(steam.version,pkg.version)
 for(const file of ['dist/index.html','build/taptap/index.html','build/desktop/index.html']){
  const html=fs.readFileSync(file,'utf8')
  assert.equal(html.includes('<meta name="spaceu-desktop" content="1">'),file==='build/desktop/index.html')
  assert.ok(html.includes('name="spaceu-version" content="'+pkg.version+'"'),file+' version')
  assert.ok(!html.includes('@STAGE_IMAGES@')&&!html.includes('@SPACEU_VERSION@'))
 }
 assert.deepEqual(files('play'),tap,'play/ differs from the clean TapTap artifact')
 const core=files('src')
 for(const [name,hash] of Object.entries(core)){
  if(['graphics.js','platform.js','surveyData.js','page.html'].includes(name))continue
  assert.equal(checksum('.tap-next/stage/'+name),hash,'Platform changed shared source: '+name)
 }
 let commit=null
 try{commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}catch{}
 return {version:pkg.version,commit,inputs:sourceHash(),tested,web,desktop,tap,steam:files('build/steam-app')}
}
export function verify(){
 const report=read('build/manifest.json')
 assert.equal(report.tested,true,'Run npm run ci before preparing a release')
 const actual=manifest(true)
 // A subsequent commit may contain only docs or the same tested tree.
 assert.deepEqual({...actual,commit:report.commit},report,'Unverified build or input changes. Run npm run ci.')
 return report
}
export function readCandidate(){
 const ticket=read('.tap-next/ready.json'),report=verify()
 assert.equal(ticket.manifest,checksum('build/manifest.json'),'Re-run npm run prepare:taptap')
 assert.equal(report.version,ticket.version)
 assert.match(ticket.expected,/^[0-9a-f]{20}$/)
 assert.match(ticket.revision,/^[0-9a-f]{20}$/)
 return ticket
}

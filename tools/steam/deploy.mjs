// Stage only verified files. Never evaluate scripts or run executables from the artifact.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync,spawnSync} from 'node:child_process'
import {isDeepStrictEqual} from 'node:util'

class Refusal extends Error {}
function check(ok,message){if(!ok)throw new Refusal(message)}
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const hex=/^[0-9a-f]{64}$/
function regular(file){
 const stat=fs.lstatSync(file)
 check(stat.isFile()&&stat.nlink===1,'Unexpected link or non-file')
 return fs.readFileSync(file)
}
function directory(dir){
 check(fs.lstatSync(dir).isDirectory(),'Expected an unlinked directory')
 return dir
}
function stage(root,temp,head,expected){
 const build=directory(path.join(root,'build')),base=directory(path.join(build,'steam'))
 const json=file=>JSON.parse(regular(path.join(root,file)))
 const report=json('build/manifest.json'),version=json('package.json').version
 check(/^[0-9a-f]{40}$/.test(head)&&report.commit===head&&report.tested===true,'Wrong or untested commit')
 check(typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version)&&version===report.version,'Version mismatch')
 const web=regular(path.join(directory(path.join(root,'dist')),'index.html'))
 const desktop=regular(path.join(directory(path.join(build,'desktop')),'index.html'))
 const marker='<meta name="spaceu-desktop" content="1">',tag='name="spaceu-version" content="'+version+'"'
 check(sha(web)===report.web&&web.includes(tag)&&!web.includes(marker),'Web build mismatch')
 check(sha(desktop)===report.desktop&&desktop.includes(tag)&&desktop.includes(marker),'Desktop build mismatch')
 const sums=regular(path.join(base,'SHA256SUMS'))
 check(hex.test(expected)&&sha(sums)===expected,'Missing or mismatched Windows checksums digest')
 const actual=[],hashes=new Map(),seen=new Set()
 function walk(prefix){
   for(const name of fs.readdirSync(path.join(base,prefix))){
     const file=prefix+name
     if(file==='SHA256SUMS')continue
     check(/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(name)&&!name.endsWith('.')&&
       !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)&&!seen.has(file.toLowerCase()),'Unsafe or duplicate file name')
     seen.add(file.toLowerCase())
     const source=path.join(base,file),dest=path.join(temp,file)
     if(fs.lstatSync(source).isDirectory()){
       check(['content','scripts','content/resources','content/resources/app','content/locales'].includes(file),'Unexpected directory')
       fs.mkdirSync(dest)
       walk(file+'/')
       continue
     }
     check(file==='candidate.json'||file.startsWith('content/')||/^scripts\/(app|depot)_build\.vdf\.in$/.test(file),'Unexpected file')
     check(!/steam_appid\.txt$|default_app\.asar$|\.(env|pem|pfx|key|p12|vdf|ini|log|bat|cmd|sh)$/i.test(file),'Unexpected private or executable configuration')
     const data=regular(source),hash=sha(data)
     hashes.set(file,hash)
     actual.push(hash+'  '+file)
     fs.writeFileSync(dest,data,{flag:'wx'})
   }
 }
 walk('')
 // Never join a path supplied by SHA256SUMS. Compare against the copied bytes.
 check(isDeepStrictEqual(actual.sort(),sums.toString().trimEnd().split(/\r?\n/).sort()),'Windows file inventory mismatch')
 const read=file=>regular(path.join(temp,file)),app='content/resources/app/'
 const meta=JSON.parse(read('candidate.json')),pkg=JSON.parse(read(app+'package.json'))
 const tools=directory(path.join(directory(path.join(root,'tools')),'steam'))
 const runtime=JSON.parse(regular(path.join(tools,'runtime.json')))
 check(meta.kind==='desktop-candidate'&&meta.entry==='content/SpaceU.exe'&&meta.target==='win32-x64'&&
   meta.previewOnly===true&&meta.version===version&&meta.htmlSha256===report.desktop&&meta.webSha256===report.web,'Not the tested Windows candidate')
 check(hex.test(runtime.sha256)&&isDeepStrictEqual(meta.runtime,runtime)&&read('content/version').toString().trim()===runtime.version,'Runtime mismatch')
 check(pkg.version===version&&pkg.main==='main.cjs'&&pkg.htmlSha256===report.desktop&&hashes.get(app+'index.html')===report.desktop&&
   hashes.get(app+'main.cjs')===sha(regular(path.join(tools,'main.cjs'))),'Packaged game mismatch')
 // The cross-platform CI manifest has the common app files, not the Windows runtime.
 for(const key of [app+'index.html',app+'main.cjs',app+'package.json','scripts/app_build.vdf.in','scripts/depot_build.vdf.in'])
   check(hashes.has(key)&&hashes.get(key)===report.steam?.[key],'Shared application files differ from CI')
 for(const file of ['LICENSE','LICENSES.chromium.html','icudtl.dat','resources.pak'])
   check(hashes.has('content/'+file)&&hashes.get('content/'+file)!==sha(''),'Missing runtime data')
 const exe=read(meta.entry),offset=exe.readUInt32LE(60)
 check(exe.readUInt16LE()===0x5a4d&&offset>=64&&offset+6<=exe.length&&exe.readUInt32LE(offset)===0x4550&&exe.readUInt16LE(offset+4)===0x8664,'Expected Windows x64')
 return {version,commit:head,htmlSha256:report.desktop,webSha256:report.web,sumsSha256:expected}
}

export function buildId(result,app){
 const log=String(result.stdout)+'\n'+String(result.stderr)
 check(!result.error&&!result.signal&&result.status===0&&!/\b(?:error|failed|failure|aborted|denied|timed out)\b/i.test(log),'SteamCMD failed. Check Steamworks before retrying.')
 const matches=[...log.matchAll(/^[ \t]*(?:\[[^\r\n\]]+\][ \t]*)?Successfully finished AppID (\d+) build \(BuildID ([1-9]\d*)\)\.?[ \t]*$/gim)]
 check(matches.length===1&&matches[0][1]===app,'No unique confirmed Steam build. Check Steamworks before retrying.')
 return matches[0][2]
}

export function deploy({root,head,mode,env},run=spawnSync){
 const dry=mode==='--dry-run'
 check(dry||mode==='--upload','Specify --dry-run or --upload')
 const {STEAM_APP_ID:app,STEAM_DEPOT_ID:depot,STEAM_BRANCH:branch='',STEAMCMD_PATH:cmd,STEAM_BUILD_ACCOUNT:user}=env
 const sample=app==='1000000001'&&depot==='1000000002'
 const valid=id=>/^[1-9]\d{3,9}$/.test(id)&&Number(id)>1001&&Number(id)<4294967295&&
   !/^(?:12345(?:6(?:7(?:8(?:90?)?)?)?)?|100000000[12]|(\d)\1+)$/.test(id)
 check((dry&&sample)||(app!==depot&&valid(app)&&valid(depot)),'Invalid or placeholder Steam IDs')
 check(!branch||(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,31}$/.test(branch)&&!/^(?:default|public|production|prod|live|stable|main|master)$/i.test(branch)),'Choose a test branch or leave it empty')
 const build=directory(path.join(root,'build'))
 const temp=fs.mkdtempSync(path.join(build,'.steampipe-'))
 try{
   const receipt=stage(root,temp,head,env.STEAM_SUMS_SHA256?.toLowerCase())
   fs.mkdirSync(path.join(temp,'output'))
   const script=path.join(temp,'scripts','app_build.vdf')
   const write=(file,value)=>fs.writeFileSync(file,value,{flag:'wx'})
   // Do not substitute into untrusted VDF. Fixed paths are relative to scripts/.
   const live=branch&&!dry?'\n  "SetLive" "'+branch+'"':''
   write(script,`"AppBuild"
{
  "AppID" "${app}"
  "Desc" "SpaceU ${receipt.version} / ${head.slice(0,12)}"
  "Preview" "${dry?'1':'0'}"${live}
  "ContentRoot" "../content/"
  "BuildOutput" "../output/"
  "Depots"
  {
    "${depot}" "depot_build.vdf"
  }
}
`)
   write(path.join(temp,'scripts','depot_build.vdf'),`"DepotBuild"
{
  "DepotID" "${depot}"
  "FileMapping"
  {
    "LocalPath" "*"
    "DepotPath" "."
    "Recursive" "1"
  }
}
`)
   if(dry)return {...receipt,status:'dry-run'}
   check(typeof cmd==='string'&&path.isAbsolute(cmd)&&/^steamcmd(?:\.exe|\.sh)?$/i.test(path.basename(cmd))&&
     fs.statSync(cmd).isFile()&&!/[\r\n"+;]/.test(script),'Expected an installed SteamCMD executable')
   const relative=path.relative(fs.realpathSync(root),fs.realpathSync(cmd))
   check(path.isAbsolute(relative)||relative.startsWith('..'+path.sep),'Use SteamCMD installed outside this checkout')
   check(typeof user==='string'&&/^[A-Za-z0-9_]{2,64}$/.test(user)&&!/^anonymous$/i.test(user),'Missing dedicated build account')
   const safeEnv=Object.fromEntries(Object.entries(env).filter(([k])=>/^(PATH|HOME|USER|USERPROFILE|USERNAME|SYSTEMROOT|SYSTEMDRIVE|WINDIR|APPDATA|LOCALAPPDATA|PROGRAMDATA|TEMP|TMP|TMPDIR|LANG|LC_ALL)$/i.test(k)))
   const result=run(cmd,['+login',user,'+run_app_build',script,'+quit'],{
     cwd:path.dirname(cmd),env:safeEnv,encoding:'utf8',stdio:['ignore','pipe','pipe'],shell:false,
     windowsHide:true,timeout:30*60*1000,maxBuffer:16*1024*1024
   })
   const out={...receipt,status:'uploaded',buildId:buildId(result,app),testBranchRequested:!!branch,verifiedAt:new Date().toISOString()}
   const pending=path.join(temp,'receipt.json')
   write(pending,JSON.stringify(out,null,2)+'\n')
   fs.renameSync(pending,path.join(build,'steam-receipt.json'))
   return out
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
}

if(import.meta.main){
 try{
   const root=path.resolve(import.meta.dirname,'../..')
   check(process.argv.length===3,'Specify only --dry-run or --upload')
   const head=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
   console.log(JSON.stringify(deploy({root,head,mode:process.argv[2],env:process.env})))
 }catch(e){
   console.error(e instanceof Refusal?e.message:'Steam deployment stopped. Check artifacts, configuration and Steamworks before retrying.')
   process.exitCode=1
 }
}

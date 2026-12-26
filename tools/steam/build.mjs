// Offline by default. Only --windows --download requests the pinned Electron ZIP.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  renameSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, resolve, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {mirrorArtifact} from '../gate.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here,'../..')
const read = file=>readFileSync(file,'utf8')
const json = (file,obj)=>writeFileSync(file,JSON.stringify(obj,null,2)+'\n')
const sha = data=>createHash('sha256').update(data).digest('hex')
const game = JSON.parse(read(join(root,'package.json')))
const runtime = JSON.parse(read(join(here,'runtime.json')))
const zip = 'electron-v'+runtime.version+'-win32-x64.zip'
const url = 'https://github.com/electron/electron/releases/download/v'+runtime.version+'/'
const {values:args} = parseArgs({options:{
  windows:{type:'boolean'},download:{type:'boolean'},archive:{type:'string'},'test-dir':{type:'boolean'}
}})
if(Boolean(args.windows)!==Boolean(args.download||args.archive) || (args.download&&args.archive))
  throw Error('Use no flags for local staging, or --windows with exactly one of --archive FILE or --download.')
if(!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(game.version))throw Error('Invalid package version')
const target = args['test-dir'] ? join(here,'.test-stage') : join(root,'build',args.windows?'steam':'steam-app')
const source = join(root,'build/desktop/index.html')
const html = readFileSync(source)
const web = readFileSync(join(root,'dist/index.html'))
const marker = '<meta name="spaceu-desktop" content="1">'
const versionTag = 'name="spaceu-version" content="'+game.version+'"'
if(!web.includes(versionTag)||web.includes(marker))throw Error('Web build is missing or not the current Web version.')
if(!html.includes(marker)||!html.includes(versionTag)||!html.includes('id="scene"') || !html.includes('id="overlay"') || html.includes('@STAGE_IMAGES@') ||
   /<(?:script|link)\b[^>]*(?:src|href)\s*=\s*["'](?!data:)/i.test(html.toString('utf8')))
  throw Error('Expected a self-contained build/desktop/index.html for this version.')
const hash = sha(html),webHash=sha(web)
if(args.windows){
  const report=JSON.parse(read(join(root,'build/manifest.json')))
  if(report.tested!==true||report.version!==game.version||report.web!==webHash||report.desktop!==hash)
    throw Error('Expected both tested Web and desktop builds from the same manifest.')
}
mkdirSync(dirname(target),{recursive:true})
const temp = mkdtempSync(join(dirname(target),'.spaceu-candidate-'))
const output = join(temp,'steam'), content = join(output,'content')
const scripts = join(output,'scripts'), app = join(content,'resources','app')
async function fetchAsset(name){
  const response = await fetch(url+name,{signal:AbortSignal.timeout(900000)})
  if(!response.ok)throw Error(name+' unavailable: HTTP '+response.status)
  return response
}
async function desktop(){
  let bytes
  if(args.download&&process.env.SPACEU_ELECTRON_ARCHIVE)bytes=readFileSync(process.env.SPACEU_ELECTRON_ARCHIVE)
  else if(args.download){
    const list = await (await fetchAsset('SHASUMS256.txt')).text()
    const found = list.split(/\r?\n/).some(line=>{
      const [digest,filename] = line.trim().split(/\s+/)
      return filename?.replace(/^\*/,'')===zip && digest===runtime.sha256
    })
    if(!found)throw Error('Upstream Electron checksum differs from runtime.json')
    bytes = Buffer.from(await (await fetchAsset(zip)).arrayBuffer())
  }else bytes=readFileSync(args.archive)
  if(sha(bytes)!==runtime.sha256)throw Error('Electron archive checksum mismatch')
  const verified = join(temp,zip)
  writeFileSync(verified,bytes)
  if(process.platform==='win32')execFileSync('tar.exe',['-xf',verified,'-C',content])
  else execFileSync('unzip',['-q',verified,'-d',content])
  if(read(join(content,'version')).trim()!==runtime.version)throw Error('Unexpected Electron version')
  for(const filename of ['LICENSE','LICENSES.chromium.html','resources.pak','icudtl.dat'])
    if(!existsSync(join(content,filename)))throw Error('Incomplete runtime: '+filename)
  rmSync(join(content,'resources','default_app.asar'),{force:true})
  renameSync(join(content,'electron.exe'),join(content,'SpaceU.exe'))
}

try{
  mkdirSync(content,{recursive:true})
  if(args.windows)await desktop()
  mkdirSync(app,{recursive:true})
  writeFileSync(join(app,'index.html'),html)
  copyFileSync(join(here,'main.cjs'),join(app,'main.cjs'))
  json(join(app,'package.json'),{name:'spaceu',productName:'SpaceU',version:game.version,
    private:true,main:'main.cjs',htmlSha256:hash})
  // Templates remain outside content. Neither the CI job nor these scripts publish.
  mkdirSync(scripts)
  writeFileSync(join(scripts,'app_build.vdf.in'),String.raw`"AppBuild"
{
  "AppID" "{{APP_ID}}"
  "Desc" "SpaceU ${game.version} / ${hash.slice(0,12)}"
  "Preview" "1"
  "ContentRoot" "..\content\"
  "BuildOutput" "..\output\"
  "Depots"
  {
    "{{DEPOT_ID}}" "depot_build.vdf"
  }
}
`)
  writeFileSync(join(scripts,'depot_build.vdf.in'),`"DepotBuild"
{
  "DepotID" "{{DEPOT_ID}}"
  "FileMapping"
  {
    "LocalPath" "*"
    "DepotPath" "."
    "Recursive" "1"
  }
}
`)
  json(join(output,'candidate.json'),{
    version:game.version,target:'win32-x64',kind:args.windows?'desktop-candidate':'app-only',
    entry:args.windows?'content/SpaceU.exe':null,
    htmlSha256:hash,webSha256:webHash,runtime:args.windows?runtime:null,previewOnly:true
  })
  const files=[]
  function list(dir,prefix=''){
    for(const name of readdirSync(dir).sort()){
      const file=join(dir,name),path=prefix+name
      if(lstatSync(file).isDirectory())list(file,path+'/')
      else if(lstatSync(file).isFile())files.push(sha(readFileSync(file))+'  '+path)
      else throw Error('Unsupported entry: '+path)
    }
  }
  list(output)
  writeFileSync(join(output,'SHA256SUMS'),files.join('\n')+'\n')
  if(existsSync(target)&&!existsSync(join(target,'candidate.json')))
    throw Error('Refusing to replace unknown output '+target)
  if(!args.windows&&!args['test-dir']){
    // This tree is hashed before and after the full test suite. Keep
    // directory identities stable in cloud-synced working copies.
    mirrorArtifact(output,target)
  }else{
    // Install each complete Windows runtime as one unit.
    if(existsSync(target))renameSync(target,join(temp,'old'))
    try{renameSync(output,target)}catch(e){
      if(existsSync(join(temp,'old')))renameSync(join(temp,'old'),target)
      throw e
    }
  }
  console.log('SpaceU '+game.version+' · '+(args.windows?'Windows x64 candidate':'app-only (no runtime)')+' · '+target)
}finally{rmSync(temp,{recursive:true,force:true})}

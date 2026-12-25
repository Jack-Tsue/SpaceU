import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync, readdirSync, existsSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here,'../..')
const {values:args} = parseArgs({options:{windows:{type:'boolean'},'test-dir':{type:'boolean'}}})
const target = args['test-dir'] ? join(here,'.test-stage') : join(root,'build',args.windows?'steam':'steam-app')
const read = file=>readFileSync(join(target,file))
const digest = data=>createHash('sha256').update(data).digest('hex')
const host = 'content/resources/app/'
const meta = JSON.parse(read('candidate.json'))
const runtime = JSON.parse(readFileSync(join(here,'runtime.json')))
assert.match(runtime.sha256,/^[\da-f]{64}$/)
assert.match(runtime.version,/^\d+\.\d+\.\d+$/)
const manifest = JSON.parse(read(host+'package.json'))
const version = JSON.parse(readFileSync(join(root,'package.json'))).version
assert.equal(meta.version,version)
assert.equal(meta.target,'win32-x64')
assert.equal(meta.previewOnly,true)
assert.equal(meta.kind,args.windows?'desktop-candidate':'app-only')
assert.equal(manifest.version,version)
assert.equal(manifest.main,'main.cjs')
const web=readFileSync(join(root,'dist/index.html')), desktop=readFileSync(join(root,'build/desktop/index.html'))
const marker='<meta name="spaceu-desktop" content="1">'
assert.ok(desktop.includes(marker)&&!web.includes(marker))
assert.equal(meta.htmlSha256,digest(desktop))
assert.equal(meta.webSha256,digest(web))
assert.notEqual(meta.htmlSha256,meta.webSha256)
assert.equal(digest(read(host+'index.html')),meta.htmlSha256)
assert.equal(manifest.htmlSha256,meta.htmlSha256)
assert.deepEqual(read(host+'main.cjs'),readFileSync(join(here,'main.cjs')))
execFileSync(process.execPath,['--check',join(target,host,'main.cjs')])

// Include unknown files as well. A stray credential/config or stale runtime fails the check.
const files = readdirSync(target,{recursive:true,withFileTypes:true})
  .filter(f=>!f.isDirectory())
  .map(f=>{
    assert.ok(f.isFile(),'Unexpected symlink or device')
    return join(f.parentPath,f.name).slice(target.length+1).replaceAll('\\','/')
  })
  .filter(p=>p!=='SHA256SUMS').sort()
const expected = files.map(p=>digest(read(p))+'  '+p)
assert.deepEqual(read('SHA256SUMS').toString().trimEnd().split('\n').sort(),expected.sort())
const app = read('scripts/app_build.vdf.in').toString()
const depot = read('scripts/depot_build.vdf.in').toString()
assert.match(app,/"Preview"\s+"1"/)
assert.ok(app.includes('{{APP_ID}}') && app.includes('{{DEPOT_ID}}') && depot.includes('{{DEPOT_ID}}'))
assert.doesNotMatch(app+depot,/SetLive|login|password|steamcmd/i)
assert.ok(files.every(p=>!/steam_appid\.txt|\.env$|\.taptap-play|\.pfx$|\.pem$/i.test(p)))

if(!args.windows){
  assert.equal(meta.entry,null)
  assert.equal(meta.runtime,null)
  assert.equal(files.length,6)
  console.log('PASS · app-only staging contains the desktop game, separate preview templates and no Windows runtime')
}else{
  const report=JSON.parse(readFileSync(join(root,'build/manifest.json')))
  assert.equal(report.tested,true)
  assert.equal(report.version,version)
  assert.equal(report.desktop,meta.htmlSha256)
  assert.equal(report.web,meta.webSha256)
  assert.deepEqual(meta.runtime,runtime)
  assert.equal(meta.entry,'content/SpaceU.exe')
  const binary = read(meta.entry)
  const pe = binary.readUInt32LE(60)
  assert.equal(binary.toString('ascii',0,2),'MZ')
  assert.equal(binary.readUInt32LE(pe),0x4550)
  assert.equal(binary.readUInt16LE(pe+4),0x8664)
  assert.equal(read('content/version').toString().trim(),runtime.version)
  for(const license of ['LICENSE','LICENSES.chromium.html'])assert.ok(read('content/'+license).length)
  assert.ok(!existsSync(join(target,'content/resources/default_app.asar')))
  if(process.platform==='win32'){
    execFileSync(join(target,meta.entry),['--verify-shell'],{cwd:join(target,'content'),timeout:60000,stdio:'inherit'})
    console.log('PASS · Windows x64 packaged window ran initialization with Node APIs isolated')
  }else console.log('PASS · Windows x64 files verified. Desktop launch requires Windows.')
}

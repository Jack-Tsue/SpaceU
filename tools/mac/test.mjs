import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync,readdirSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {read,checksum} from '../gate.mjs'

const launch=process.argv.includes('--launch')
const input='build/desktop/index.html'
const hash=checksum(input), {version}=read('package.json')
assert.match(readFileSync(input,'utf8'),/<meta name="spaceu-desktop" content="1">/)
if(!launch){
  const report=read('build/manifest.json')
  assert.equal(report.tested,true)
  assert.equal(report.commit,execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim())
  assert.equal(report.version,version)
  assert.notEqual(report.web,hash)
  assert.equal(report.desktop,hash)
}
if(process.argv.includes('--input'))process.exit(0)
const temp=mkdtempSync(join(tmpdir(),'spaceu-package-'))
const run=(exe,...args)=>execFileSync('/usr/bin/'+exe,args,{encoding:'utf8',timeout:60000})
try{
  // Unpack outside cloud-synced folders to check the actual distribution.
  run('ditto','-x','-k','build/mac/SpaceU-macOS-arm64.zip',temp)
  const bundle=join(temp,'SpaceU.app'),contents=join(bundle,'Contents')
  const bin=join(contents,'MacOS/SpaceU'),assets=join(contents,'Resources')
  run('codesign','--verify','--strict','--deep',bundle)
  assert.equal(run('lipo','-archs',bin).trim(),'arm64')
  assert.equal(run('plutil','-extract','CFBundleShortVersionString','raw','-o','-',join(contents,'Info.plist')).trim(),version)
  assert.equal(run('plutil','-extract','LSSupportsGameMode','raw','-o','-',join(contents,'Info.plist')).trim(),'true')
  assert.deepEqual(readdirSync(assets).sort(),['AppIcon.icns','index.html'])
  assert.equal(checksum(join(assets,'index.html')),hash)
  assert.equal(checksum(join(assets,'AppIcon.icns')),checksum('tools/mac/AppIcon.icns'))
  console.log('PASS · macOS arm64, ad hoc signature, icons and tested desktop payload')
  if(launch)execFileSync(bin,['--verify-shell'],{stdio:'inherit',timeout:100000})
}finally{rmSync(temp,{recursive:true,force:true})}

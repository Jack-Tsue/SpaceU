// Local runs and Actions share this script. No command here publishes anything.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {rmSync} from 'node:fs'
import assert from 'node:assert/strict'
import {validateCli} from './deploy/taptap.mjs'
import {recordPlan} from './deploy/plan.mjs'
import {version} from './version.mjs'
import {read,write,checksum,sourceHash,manifest,verify,readCandidate} from './gate.mjs'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const cmd=process.argv[2]
const node=(...args)=>execFileSync(process.execPath,args,{stdio:'inherit'})
if(cmd==='prepare'){
 const report=verify(),receipt=read('release/receipt.json')
 assert.equal(receipt.game,'u-pde9st7xcg')
 validateCli()
 const check=JSON.parse(execFileSync(process.execPath,['release/taptap-play.mjs','check','play','--json'],{encoding:'utf8'}))
 assert.ok(check.ok&&!check.initialTransfer.over&&check.files===Object.keys(report.tap).length)
 const candidate={version,expected:check.snapshot,revision:receipt.snapshot,manifest:checksum('build/manifest.json')}
 write('.tap-next/ready.json',candidate)
 readCandidate()
 console.log('Checked locally. TapTap snapshot '+candidate.expected+', previous '+candidate.revision)
}else if(cmd==='verify'){
 const result=verify()
 node('tools/steam/test.mjs')
 console.log('Validated v'+version+' • Web, '+Object.keys(result.tap).length+' TapTap files, desktop content')
}else{
 assert.ok(cmd==='build'||cmd==='ci','Expected build, ci, verify or prepare')
 const tested=cmd==='ci',start=sourceHash()
 rmSync('build/manifest.json',{force:true})
 rmSync('.tap-next/ready.json',{force:true})
 node('build.mjs')
 node('build.mjs','--desktop')
 node('release/build.mjs','--test')
 node('tools/steam/build.mjs')
 node('tools/steam/test.mjs')
 const report=manifest(tested)
 if(tested){
  node('--test','tools/deploy/test.mjs','tools/steam/deploy-test.mjs','tools/steam/host-test.mjs','tools/desktop/visuals-test.mjs')
  node('tools/web-tests.mjs')
  node('release/test.mjs')
 }
 assert.equal(start,sourceHash(),'Inputs changed during build')
 assert.deepEqual(manifest(tested),report,'Build outputs changed during tests')
 if(tested)recordPlan(report)
 write('build/manifest.json',report)
 console.log('SpaceU v'+version+' • '+(tested?'tests passed':'built only')+' • build/manifest.json')
}

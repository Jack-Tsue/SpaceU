import fs from 'node:fs'
import assert from 'node:assert/strict'
import {checkContext,verifyArtifact,binding,cliPath} from './plan.mjs'
import {validateCli,cli,authenticate,publish} from './taptap.mjs'
import {isRecommended} from './live.mjs'
import {files,read,write} from '../gate.mjs'

function save(r,target){
  write('build/receipt.json',{...r,version:target.version,commit:process.env.GITHUB_SHA})
}
try{
  checkContext(process.env,process.env.MAIN_SHA)
  const target=verifyArtifact(process.env.GITHUB_SHA)
  const stage=process.argv[2]
  if(stage==='stage'){
    assert.ok(!process.env.TAPTAP_PLAY_TOKEN)
    assert.ok(!fs.existsSync('play')&&!fs.existsSync(cliPath))
    const res=await fetch(new URL('/create/taptap-play.mjs',binding.api),{
      signal:AbortSignal.timeout(45000),redirect:'error'})
    if(!res.ok)throw Error('无法下载官方 CLI，HTTP '+res.status)
    fs.mkdirSync('release',{recursive:true})
    fs.writeFileSync(cliPath,new Uint8Array(await res.arrayBuffer()),{flag:'wx'})
    validateCli()
    fs.cpSync('build/taptap','play',{recursive:true})
    write('play/.taptap-play.json',{...binding,base:target.previous,ignore:['*.md','LICENSE','LICENSE.txt']})
    const check=cli('check','play')
    assert.equal(check.snapshot,target.snapshot)
    assert.ok(!check.initialTransfer?.over&&!check.package?.over)
    console.log('核验完成',target.snapshot,check.files,'files')
    // Deduplicate a deployment already approved on both public channels, including local releases.
    const live=await isRecommended(target.snapshot)
    if(live){
      save({game:binding.game,url:binding.url,snapshot:target.snapshot,recommended:true,verifiedAt:new Date().toISOString()},target)
      const line='TapTap · '+target.snapshot+' already live on both channels, no upload'
      console.log(line)
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,line+'\n')
    }
    fs.appendFileSync(process.env.GITHUB_OUTPUT,'live='+live+'\n')
  }else if(stage==='publish'){
    validateCli()
    assert.deepEqual(files('play'),read('build/manifest.json').tap)
    const user=await authenticate(process.env.TAPTAP_PLAY_TOKEN)
    const receipt=publish(target,cli,r=>save(r,target),user)
    const review=receipt.review?'#'+receipt.review.id+' · '+receipt.review.status:'already recommended'
    const line='SpaceU v'+target.version+' · [TapTap]('+binding.url+') · '+target.snapshot+' · '+review
    console.log(line)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,line+'\n')
  }else throw Error('Use stage or publish')
}catch(e){
  console.error(e.message)
  process.exitCode=1
}

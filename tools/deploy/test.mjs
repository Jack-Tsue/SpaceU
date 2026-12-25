import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync,rmSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {repo,repositoryId,binding,checkContext,snapshot,verifyArtifact,nextPlan,releaseBase} from './plan.mjs'
import {publish,deviceName,checkPublisher,validateCli} from './taptap.mjs'
import {files,write} from '../gate.mjs'

const sha='1'.repeat(40),previous='a'.repeat(20),id='b'.repeat(20)
const target={version:'2.4.0',previous,snapshot:id}
const context={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:repositoryId,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_SHA:sha}
Object.assign(context,{GITHUB_REPOSITORY_OWNER:repo.split('/')[0],GITHUB_REPOSITORY_OWNER_ID:'123',
  GITHUB_ACTOR:repo.split('/')[0],GITHUB_ACTOR_ID:'123',GITHUB_TRIGGERING_ACTOR:repo.split('/')[0],
  GITHUB_WORKFLOW_REF:repo+'/.github/workflows/ci.yml@refs/heads/main'})
function scratch(fn){
  const root=process.cwd(),tmp=mkdtempSync(path.join(os.tmpdir(),'spaceu-test-'))
  try{
    process.chdir(tmp)
    mkdirSync('play')
    write('play/.taptap-play.json',{...binding,base:previous})
    fn()
  }finally{process.chdir(root);rmSync(tmp,{recursive:true,force:true})}
}
test('production accepts only current main push and manual main retry',()=>{
  checkContext(context,sha)
  for(const changed of [{GITHUB_ACTOR:'collaborator'},{GITHUB_TRIGGERING_ACTOR:'other'},
    {GITHUB_ACTOR_ID:'234'},{GITHUB_WORKFLOW_REF:'other.yml'}])
    assert.throws(()=>checkContext({...context,...changed},sha))
  checkContext({...context,GITHUB_EVENT_NAME:'workflow_dispatch'},sha)
  for(const changed of [{GITHUB_REPOSITORY_ID:'123'},{GITHUB_REPOSITORY:'fork/SpaceU'},{GITHUB_REF:'refs/tags/v2.4.0'},
    {GITHUB_REF:'refs/heads/pr'},{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_ACTIONS:'false'},{GITHUB_SHA:'0'.repeat(40)}])
    assert.throws(()=>checkContext({...context,...changed},sha))
})
test('release plan advances only when content changes',()=>{
  const r={tested:true,version:'2.4.1',tap:{'index.html':sha}}
  const p=nextPlan(target,r)
  assert.equal(p.previous,id)
  assert.deepEqual(nextPlan(p,r),p)
  assert.throws(()=>nextPlan(target,{...r,tested:false}))
})
test('a successful cloud update takes precedence over a stale local receipt',()=>{
  const old={game:binding.game,snapshot:previous}
  const current={...target,snapshot:'c'.repeat(20)}
  const report={tested:true,version:'2.5.1',tap:{'index.html':sha}}
  assert.equal(nextPlan(releaseBase(current,target,old),report).previous,id)
  assert.equal(nextPlan(releaseBase(current,null,old),report).previous,previous)
  assert.throws(()=>releaseBase(current,null,{...old,game:'unrelated'}))
})
test('downloaded artifacts must match tested commit and release intent',()=>scratch(()=>{
  for(const d of ['tools/deploy','build/taptap'])mkdirSync(d,{recursive:true})
  writeFileSync('build/taptap/index.html','game')
  const tap=files('build/taptap')
  write('tools/deploy/target.json',{...target,snapshot:snapshot(tap)})
  write('package.json',{version:target.version})
  const report={commit:sha,tested:true,version:target.version,tap}
  write('build/manifest.json',report)
  verifyArtifact(sha)
  assert.throws(()=>verifyArtifact('2'.repeat(40)))
  write('build/manifest.json',{...report,tested:false})
  assert.throws(()=>verifyArtifact(sha))
  write('build/manifest.json',report)
  writeFileSync('build/taptap/index.html','altered')
  assert.throws(()=>verifyArtifact(sha))
}))
function flight(options={}){
  const events=[],receipts=[]
  const app={id:1234,game:binding.game,kind:'update',status:'queued',snapshot:id}
  let community=options.live??previous,review=options.review??null
  const cli=(...args)=>{
    events.push(args)
    if(args[0]==='check')return {snapshot:options.local||id,initialTransfer:{over:!!options.over}}
    if(args[0]==='whoami')return {user:{id:options.user||912345}}
    if(args[0]==='status'){
      if(args.includes('--wait')&&!options.failWait)community=id
      return {base:previous,game:{...binding,id:options.game||binding.game,
        community:{snapshot:community,url:binding.url},communityPending:options.pending},
        localSnapshot:id,latest:options.latest,optimization:options.optimization,application:review}
    }
    if(args[0]==='publish'){
      assert.deepEqual(args,['publish','play','--no-wait','--no-wish'])
      return {snapshot:{id:options.returned??id}}
    }
    if(args[1]==='apply'){
      assert.deepEqual(args,['recommend','apply','--dir','play','--snapshot',id])
      assert.equal(community,id)
      review=app
    }
    return {application:review}
  }
  const go=()=>publish(target,cli,r=>receipts.push(structuredClone(r)),912345)
  const count=name=>events.filter(x=>x.includes(name)).length
  return {go,events,receipts,count}
}
test('publish then apply once, repeat is idempotent',()=>scratch(()=>{
  const f=flight()
  f.go();f.go()
  assert.equal(f.count('publish'),1)
  assert.equal(f.count('apply'),1)
  assert.equal(f.receipts.at(-1).review.snapshot,id)
}))
test('resume after interrupted upload or after community publication',()=>scratch(()=>{
  for(const v of [{pending:{snapshot:id}},{live:id}]){
    const f=flight(v)
    f.go()
    assert.equal(f.count('publish'),0)
    assert.equal(f.count('apply'),1)
  }
}))
for(const [label,opts] of Object.entries({
  user:{user:555},game:{game:'wrong'},snapshot:{local:previous},budget:{over:true},drift:{live:'3'.repeat(20)},
  pending:{pending:'other'},running:{latest:{id:previous,check:'running'}},
  stopped:{latest:{id,check:'rejected'}},superseded:{review:{id:1,snapshot:id,status:'superseded'}},review:{review:{snapshot:previous,status:'reviewing'}},
  'changes requested':{review:{snapshot:previous,status:'changes_requested'}},
  'wrong return':{returned:previous},timeout:{failWait:true},optimization:{optimization:{platform:previous}},
  rejection:{live:id,review:{id:2,snapshot:id,status:'rejected'}}
}))test('block '+label,()=>scratch(()=>{
  const f=flight(opts)
  assert.throws(f.go)
  assert.equal(f.count('apply'),0)
  if(!['wrong return','timeout'].includes(label))assert.equal(f.count('publish'),0)
}))
test('publisher requires a dedicated unexpired device and explicit consent to bundled scopes',()=>{
  const device={name:deviceName,expiresAt:new Date(Date.now()+3600000).toISOString(),scopes:['games:read','games:publish']}
  const bundled={...device,scopes:[...device.scopes,'comments:write','comments:read','comments:reply']}
  checkPublisher(device)
  assert.throws(()=>checkPublisher(bundled))
  checkPublisher(bundled,true)
  for(const extra of [{name:'personal'},{expiresAt:'2000-01-01'},{scopes:['games:read']},{scopes:[...bundled.scopes,'other']}])
    assert.throws(()=>checkPublisher({...device,...extra},true))
})
test('the secret is confined to one main-only step and actions are pinned',()=>{
  const yaml=readFileSync('.github/workflows/ci.yml','utf8')
  assert.equal(yaml.match(/secrets\.TAPTAP_PLAY_TOKEN/g)?.length,1)
  assert.ok(!yaml.includes('pull_request_target'))
  for(const line of yaml.split('\n').filter(l=>l.includes('uses:')))assert.match(line,/@[0-9a-f]{40}\s/)
  assert.ok(yaml.includes("github.ref == 'refs/heads/main'"))
  assert.ok(yaml.includes('github.actor_id == github.repository_owner_id'))
  assert.ok(yaml.includes('github.triggering_actor == github.repository_owner'))
  assert.ok(yaml.includes("github.workflow_ref == 'Jack-Tsue/SpaceU/.github/workflows/ci.yml@refs/heads/main'"))
  assert.ok(yaml.includes('name: taptap-production'))
})

test('public launch requires the original game and both channels on the exact release',async()=>{
  const {isRecommended}=await import('./live.mjs')
  const mock=(recommended,alt=id,game=binding.game)=>async (url,options)=>{
    assert.equal(url,binding.api)
    assert.equal(options.redirect,'error')
    assert.ok(!options.headers.Authorization)
    const snapshot=JSON.parse(options.body).channel==='g'?alt:id
    return {ok:true,json:async()=>({game:{snapshot,src:'https://games.tap.dev/'+game+'/'+snapshot+'/',recommended}})}
  }
  assert.equal(await isRecommended(id,mock(true)),true)
  assert.equal(await isRecommended(id,mock(false)),false)
  assert.equal(await isRecommended(id,mock(true,previous)),false)
  await assert.rejects(isRecommended(id,mock(true,id,'other-game')))
  await assert.rejects(isRecommended(id,async()=>({ok:false,status:503})))
})

test('unknown publishing CLI is refused before execution',()=>scratch(()=>{
  mkdirSync('release')
  writeFileSync('release/taptap-play.mjs','// unreviewed')
  assert.throws(()=>validateCli(),/官方工具摘要/)
}))

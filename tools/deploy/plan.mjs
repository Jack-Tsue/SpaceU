import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {read,write,files} from '../gate.mjs'

export const targetFile='tools/deploy/target.json'
export const repositoryId='1511011465'
export const repo='Jack-Tsue/SpaceU', environment='taptap-production'
export const binding={api:'https://play.taptap.com/api/xd/',game:'u-pde9st7xcg',code:'82dj5w',url:'https://play.taptap.com/p/82dj5w-spaceu'}
export const cliHashes=Object.freeze([
  'bb75fac60115695eacf430ac5041c9ffade8b8afc78f88e4919b881d4bf56081', // 0411b2e58b
  '7b264828e10d2c053d66399aae0db092dcaf8b6e913a29b7fed6f63eaefbae8b'  // f663ae0c93
])
export const cliPath='release/taptap-play.mjs'
export const digest=data=>createHash('sha256').update(data).digest('hex')
export const snapshot=tap=>digest(JSON.stringify(Object.keys(tap).sort().map(p=>[p,tap[p]]))).slice(0,20)

export function validatePlan(p){
  assert.match(p.version,/^\d+\.\d+\.\d+$/)
  for(const s of [p.previous,p.snapshot])assert.match(s,/^[0-9a-f]{20}$/)
  return p
}
export function nextPlan(base,report){
  validatePlan(base)
  assert.equal(report.tested,true)
  const id=snapshot(report.tap)
  return validatePlan({version:report.version,previous:base.snapshot===id?base.previous:base.snapshot,snapshot:id})
}
// GitHub deployments do not update the developer's local receipt. Prefer the
// fetched main target and fail closed at publish time if it isn't actually live.
export function releaseBase(current,main,receipt){
  if(main)return validatePlan(main)
  if(!receipt)return {...current,snapshot:current.previous}
  assert.equal(receipt.game,binding.game)
  assert.match(receipt.snapshot,/^[0-9a-f]{20}$/)
  return {...current,snapshot:receipt.snapshot}
}
export function recordPlan(report){
  const current=validatePlan(read(targetFile))
  if(process.env.CI||process.env.GITHUB_ACTIONS){
    assert.equal(current.snapshot,snapshot(report.tap),'TapTap payload changed. Run npm run ci locally and commit tools/deploy/target.json.')
    assert.equal(current.version,report.version)
    return
  }
  let raw
  try{
    raw=execFileSync('git',['show','refs/remotes/origin/main:'+targetFile],{encoding:'utf8',stdio:['ignore','pipe','ignore']})
  }catch{
    // First adoption, or a standalone source archive without origin/main.
  }
  const base=releaseBase(current,raw&&JSON.parse(raw),
    !raw&&existsSync('release/receipt.json')?read('release/receipt.json'):null)
  const next=nextPlan(base,report)
  if(JSON.stringify(next)!==JSON.stringify(current))write(targetFile,next)
}

export function verifyArtifact(sha){
  const target=validatePlan(read(targetFile)), report=read('build/manifest.json')
  assert.match(sha,/^[0-9a-f]{40}$/)
  assert.equal(report.commit,sha,'Build came from another commit')
  assert.equal(report.tested,true,'Untested build')
  assert.equal(report.version,read('package.json').version)
  assert.equal(report.version,target.version)
  assert.deepEqual(files('build/taptap'),report.tap,'Artifact contents changed')
  assert.equal(snapshot(report.tap),target.snapshot,'Release intent mismatch')
  return target
}
export function checkContext(env,head){
  assert.equal(env.GITHUB_ACTIONS,'true')
  assert.equal(env.GITHUB_REPOSITORY,repo)
  assert.equal(env.GITHUB_REPOSITORY_ID,repositoryId)
  assert.equal(env.GITHUB_REPOSITORY_OWNER,repo.split('/')[0])
  assert.match(env.GITHUB_REPOSITORY_OWNER_ID,/^[1-9]\d*$/)
  assert.equal(env.GITHUB_ACTOR_ID,env.GITHUB_REPOSITORY_OWNER_ID)
  assert.equal(env.GITHUB_ACTOR,env.GITHUB_REPOSITORY_OWNER)
  assert.equal(env.GITHUB_TRIGGERING_ACTOR,env.GITHUB_REPOSITORY_OWNER)
  assert.equal(env.GITHUB_WORKFLOW_REF,repo+'/.github/workflows/ci.yml@refs/heads/main')
  assert.ok(['push','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME))
  assert.equal(env.GITHUB_REF,'refs/heads/main')
  assert.match(head,/^[0-9a-f]{40}$/)
  assert.equal(env.GITHUB_SHA,head,'Stale release, main has advanced')
}

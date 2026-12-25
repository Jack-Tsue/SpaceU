import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {binding} from '../../tools/deploy/plan.mjs'
import {publish} from '../../tools/deploy/taptap.mjs'

const snapshot='b'.repeat(20),before='a'.repeat(20),old='0'.repeat(20)
const blocked={
 'returned':/另一版本仍在审核/,'unrelated':/另一版本仍在审核/,'other-application':/另一版本仍在审核/,
 'bad-account':/账号/,'other-project':/作品或本地版本/,'other-version':/社区版已变化/,
 'not-live':/尚未确认社区版/,'upload-mismatch':/上传快照不一致/,'bad-local':/快照或首屏预算/
}
function exercise(id){
 let uploads=0,applications=0,receipts=[],community=id==='repeat'?snapshot:id==='other-version'?'other':before
 let app={snapshot:old,status:id==='other-application'?'reviewing':'approved',id:12}
 if(id==='repeat')app.snapshot=snapshot
 if(['returned','unrelated'].includes(id))app={snapshot:before,status:'changes_requested',kind:'update',id:id==='returned'?2690:2691}
 const run=(verb,arg,...args)=>{
   const command=[verb,arg,...args]
   for(const x of ['publish-now','--force','withdraw','leave','--replace'])assert.ok(!command.includes(x))
   if(verb==='check')return {snapshot:id==='bad-local'?'bad':snapshot}
   if(verb==='whoami')return {user:{id:id==='bad-account'?333:912345}}
   if(verb==='status'){
     if(args.includes('--wait')&&id!=='not-live')community=snapshot
     const pending=id==='pending'?snapshot:null
     return {base:before,localSnapshot:snapshot,pending,latest:{id:pending||community},
       game:{id:id==='other-project'?'other':binding.game,community:{snapshot:community,url:'mock'}},
       application:id==='other-application'?app:null}
   }
   if(verb==='publish'){
     assert.deepEqual(command,['publish','play','--no-wait','--no-wish'])
     uploads++
     return {snapshot:{id:id==='upload-mismatch'?'bad':snapshot}}
   }
   if(verb==='recommend'){
     if(arg==='apply'){
       assert.equal(community,snapshot)
       assert.deepEqual(command,['recommend','apply','--dir','play','--snapshot',snapshot])
       applications++
       app={snapshot,status:id==='initial-pass'?'approved':'queued',id:13}
     }else assert.deepEqual(command,['recommend','status','--dir','play'])
     return {application:app}
   }
   assert.fail(verb)
 }
 const launch=()=>publish({snapshot,previous:before},run,r=>receipts.push(structuredClone(r)),912345)
 if(blocked[id]){
   assert.throws(launch,blocked[id])
   assert.equal(receipts.length,0)
 }else{
   launch()
   assert.equal(receipts.at(-1).review.snapshot,snapshot)
   assert.equal(receipts.at(-1).review.status,['repeat','initial-pass'].includes(id)?'approved':'queued')
 }
 assert.equal(uploads,+['update','not-live','upload-mismatch','initial-pass'].includes(id))
 assert.equal(applications,+['update','pending','initial-pass'].includes(id))
 console.log(id,'ok')
}

// Use an isolated binding and injected calls only. Never run the platform CLI.
const root=process.cwd(),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'spaceu-publish-test-'))
try{
 process.chdir(tmp)
 fs.mkdirSync('play')
 fs.writeFileSync('play/.taptap-play.json',JSON.stringify({...binding,base:before}))
 for(const id of ['update','repeat','pending','initial-pass',...Object.keys(blocked)])exercise(id)
}finally{
 process.chdir(root)
 fs.rmSync(tmp,{recursive:true,force:true})
}

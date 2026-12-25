import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {binding,cliPath,cliHashes,digest} from './plan.mjs'

const active=new Set(['queued','reviewing','changes_requested'])
const ensure=(v,message)=>{if(!v)throw Error(message)}
export function validateCli(){
  ensure(cliHashes.includes(digest(readFileSync(cliPath))),'官方工具摘要有变化，需先复核版本。')
}
export function cli(...args){
  const childEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>
    /^(?:PATH|HOME|USERPROFILE|SYSTEMROOT|TMP|TEMP|TMPDIR|LANG|TAPTAP_PLAY_CONFIG|TAPTAP_PLAY_TOKEN)$/i.test(key)))
  const run=spawnSync(process.execPath,[cliPath,...args,'--json','--server',binding.api],{
    env:childEnv,encoding:'utf8',timeout:235000,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']})
  let v
  try{v=JSON.parse(run.stdout)}catch{throw Error('TapTap CLI '+args[0]+' 未返回 JSON 或超时。')}
  if(run.status!==0||!v.ok){
    // Never echo raw responses, interactive login links or credentials into CI logs.
    const code=[v.error?.code,v.code,v.error].find(x=>typeof x==='string'&&/^[a-z_0-9]{2,60}$/.test(x))
    throw Error('TapTap CLI '+args[0]+' 失败 · '+(code||'检查账号、授权和平台状态'))
  }
  return v
}
export const deviceName='SpaceU GitHub Actions'
export function checkPublisher(info,allowBundled=false){
  ensure(info?.name===deviceName,'仅允许 SpaceU 专用设备。')
  const names=Array.isArray(info.scopes)?[...info.scopes].sort().join(','):''
  const games='games:publish,games:read'
  const bundled='comments:read,comments:reply,comments:write,'+games
  ensure(names===games||(allowBundled&&names===bundled),'TapTap 实际签发的权限与授权范围不符。请检查设备权限。')
  ensure(Date.parse(info.expiresAt)>Date.now(),'TapTap 授权已过期或有效期未知。')
}
export async function authenticate(token,allowBundled=false){
  ensure(!!token,'缺少生产环境密钥 TAPTAP_PLAY_TOKEN。')
  const r=await fetch(binding.api,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
    body:JSON.stringify({op:'auth.me'})})
  ensure(r.ok,'TapTap 授权无效或已过期，请重新初始化。')
  const me=await r.json()
  ensure(/^\d+$/.test(String(me.user?.id)),'TapTap 账号不匹配。')
  checkPublisher(me.token,allowBundled)
  if(me.token.expiresAt&&Date.parse(me.token.expiresAt)<Date.now()+7*86400000)
    console.warn('::warning::TapTap 凭证即将过期，请重新授权。')
  return me.user.id
}
export function publish({snapshot,previous},call,save,verifiedUser){
  const {api,game,code,url}=binding
  const project=JSON.parse(readFileSync('play/.taptap-play.json','utf8'))
  ensure(project.game===game&&project.code===code&&project.api===api,'本地项目没有绑定原作品。')
  const local=call('check','play')
  ensure(local.snapshot===snapshot&&!local.initialTransfer?.over&&!local.package?.over,'快照或首屏预算未通过验收。')
  const me=call('whoami','--if-signed-in')
  const current=me.user?.id??verifiedUser
  ensure(/^\d+$/.test(String(current))&&String(current)===String(verifiedUser)&&me.signedIn!==false&&me.termsAccepted!==false&&!me.suspended,'账号、登录或创作者协议未通过核对。')
  const status=(...opts)=>{
    const s=call('status','play',...opts)
    ensure(s.game?.id===game&&(!s.game.code||s.game.code===code)&&s.localSnapshot===snapshot,'作品或本地版本发生了变化。')
    return s
  }
  const review=()=>call('recommend','status','--dir','play').application
  function guard(a){
    if(!a)return
    ensure(!a.game||a.game===game,'推荐申请作品不匹配。')
    if(a.snapshot===snapshot)ensure(['queued','reviewing','approved'].includes(a.status),'当前推荐申请需要作者处理，已停止。')
    ensure(a.snapshot===snapshot||!active.has(a.status),'另一版本仍在审核，保留该申请，稍后重跑。')
  }
  function writable(state){
    ensure(!state.optimization&&!state.merge&&!state.conflicts?.length&&!state.application?.optimization,'检测到平台优化，须先复核合并内容。')
    guard(state.application)
    guard(state.game?.application)
  }
  let s=status()
  guard(s.application)
  guard(review())
  if(s.game.community?.snapshot!==snapshot){
    writable(s)
    if(s.latest?.id===snapshot)ensure(!['rejected','superseded'].includes(s.latest.check),'当前快照已被平台拒绝或取代。')
    if(s.latest?.id&&['pending','running','checking','manual'].includes(s.latest.check))
      ensure(s.latest.id===snapshot,'有不同的快照正在检查。')
    ensure(s.game.community?.snapshot===previous&&s.base===previous,'社区版已变化，停止以免覆盖。')
    const pending=s.game.communityPending
    const remote=typeof pending==='string'?pending:pending?.snapshot||pending?.id
    ensure(!(s.pending&&s.pending!==snapshot||remote&&remote!==snapshot||pending&&!remote&&s.latest?.id!==snapshot),'另一个版本正在检查。')
    if(s.pending!==snapshot&&remote!==snapshot&&!(s.latest?.id===snapshot&&['pending','running','checking','manual'].includes(s.latest?.check))){
      const out=call('publish','play','--no-wait','--no-wish')
      ensure(out.snapshot?.id===snapshot,'上传快照不一致，未提交推荐。')
    }
    s=status('--wait','150')
  }
  ensure(s.game.community?.snapshot===snapshot&&s.game.community.url,'尚未确认社区版上线，请核对后重跑。')
  const receipt={game,snapshot,url,verifiedAt:new Date().toISOString()}
  save(receipt)
  let app=review()
  guard(app)
  if(app?.snapshot!==snapshot){
    if(s.game.recommended&&s.game.live===snapshot){
      receipt.recommended=true
      save(receipt)
      return receipt
    }
    writable(s)
    app=call('recommend','apply','--dir','play','--snapshot',snapshot).application
  }
  ensure(app?.snapshot===snapshot&&(!app.game||app.game===game)&&/^\d+$/.test(String(app.id)),'推荐申请回执不匹配。')
  ensure(['queued','reviewing','approved','changes_requested','rejected','withdrawn','cancelled'].includes(app.status),'推荐申请状态未知。')
  receipt.review={id:app.id,status:app.status,snapshot,kind:app.kind==='update'?'update':'recommend'}
  save(receipt)
  ensure(['queued','reviewing','approved'].includes(app.status),'请在创作者后台处理现有推荐意见。')
  return receipt
}

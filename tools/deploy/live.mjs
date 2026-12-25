// Read only the same public records a player receives. A missing record never counts as a deployment.
import {binding,targetFile} from './plan.mjs'
import {read} from '../gate.mjs'

export async function publicSnapshot(channel,request=fetch){
  const token=new URL(binding.url).pathname.split('/').at(-1)
  const response=await request(binding.api,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op:'open.game.public',token,channel,locale:'zh-CN'})
  })
  if(!response.ok)throw Error('TapTap public lookup failed, HTTP '+response.status)
  const {game}=await response.json()
  if(!/^[a-f0-9]{20}$/.test(game?.snapshot)||game.src!=='https://games.tap.dev/'+binding.game+'/'+game.snapshot+'/')
    throw Error('TapTap public game or asset origin mismatch')
  return {snapshot:game.snapshot,recommended:game.recommended===true}
}
export async function isRecommended(expected,request){
  const [community,recommendation]=await Promise.all(['p','g'].map(c=>publicSnapshot(c,request)))
  return community.snapshot===expected&&recommendation.snapshot===expected&&recommendation.recommended
}
if(import.meta.main){
  const {snapshot}=read(targetFile)
  if(!await isRecommended(snapshot))throw Error('社区版和推荐版尚未同时切换到目标版本。')
  console.log('TapTap · 已验证两个公开入口',snapshot,binding.url)
}

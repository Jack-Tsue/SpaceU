import {spawnSync} from 'node:child_process'
import {repo,binding} from './plan.mjs'
const checks=['https://github.com/','https://api.github.com/','https://registry.npmjs.org/esbuild/latest',new URL('/create/',binding.api).href]
if(process.env.CODEX_SANDBOX_NETWORK_DISABLED==='1')
  console.error('当前会话禁止命令行联网。请在受信任的 SpaceU 本地项目中选择 Custom 或检查管理策略。')
await Promise.all(checks.map(async url=>{
  try{
    const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(10000)})
    await r.body?.cancel()
    console.log(new URL(url).host,'HTTP',r.status)
    if(r.status>=400)process.exitCode=1
  }catch(e){
    console.error(new URL(url).host,e.cause?.code||e.name)
    process.exitCode=1
  }
}))
const run=(cmd,args)=>spawnSync(cmd,args,{encoding:'utf8',timeout:16000,env:{...process.env,GH_PROMPT_DISABLED:'1',GIT_TERMINAL_PROMPT:'0'}})
if(!process.exitCode){
  const gh=run('gh',['api','repos/'+repo,'--jq','.permissions.admin'])
  const git=run('git',['ls-remote','origin','refs/heads/main'])
  const admin=gh.status===0&&gh.stdout.trim()==='true', branch=git.status===0&&!!git.stdout.trim()
  console.log('GitHub 托管仓库管理权限',admin?'OK':'未确认','· 远端 main',branch?'OK':'未确认')
  if(!admin||!branch)process.exitCode=1
}

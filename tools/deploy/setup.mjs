// Local provisioning only. No Git ref changes, no workflow dispatch or platform writes.
import {spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {read} from '../gate.mjs'
import {binding,cliPath,environment,repo,repositoryId} from './plan.mjs'
import {validateCli,cli,authenticate,deviceName,checkPublisher} from './taptap.mjs'

const endpoint='repos/'+repo, scope=endpoint+'/environments/'+environment
const secretName='TAPTAP_PLAY_TOKEN'
const assert=(v,m)=>{if(!v)throw Error(m)}
function gh(args,input){
  const {status,stdout}=spawnSync('gh',args,{
    input,timeout:60000,encoding:'utf8',stdio:[input===undefined?'ignore':'pipe','pipe','pipe'],
    env:{...process.env,GH_HOST:'github.com',GH_PROMPT_DISABLED:'1',GH_DEBUG:''}
  })
  assert(status===0,'GitHub 环境操作失败，请检查 gh 登录、管理员权限和网络。')
  return stdout
}
function api(path,method='GET',body){
  const result=gh(['api',path,'--method',method,...(body?['--input','-']:[])],body?JSON.stringify(body):undefined)
  return JSON.parse(result)
}
function restrict(){
  const v=api(endpoint)
  assert(String(v.id)===repositoryId&&v.full_name===repo&&v.permissions?.admin&&v.default_branch==='main'&&!v.archived,'仓库或管理员权限不匹配。')
  assert(api('user').login===v.owner.login,'请使用原仓库所有者账号。')
  const names=gh(['api',endpoint+'/environments?per_page=100','--paginate','--jq','.environments[].name']).trim().split('\n')
  if(!names.some(n=>n.toLowerCase()===environment)||api(scope).deployment_branch_policy===null)
    api(scope,'PUT',{deployment_branch_policy:{protected_branches:false,custom_branch_policies:true}})
  const policy=api(scope).deployment_branch_policy
  assert(policy?.custom_branch_policies&&!policy.protected_branches,'环境已有其他限制，请先核查。')
  const path=scope+'/deployment-branch-policies'
  if(api(path).total_count===0)api(path,'POST',{type:'branch',name:'main'})
  const rules=api(path)
  assert(rules.total_count===1&&rules.branch_policies[0].type==='branch'&&rules.branch_policies[0].name==='main','环境必须仅允许 main 分支。')
}
const hasKey=()=>api(scope+'/secrets?per_page=100').secrets.some(s=>s.name===secretName)
async function setup(){
  assert(!process.env.GITHUB_ACTIONS,'请在原作者的受信任电脑执行。')
  validateCli()
  const owner=cli('whoami','--if-signed-in').user?.id
  assert(owner&&cli('status','play').game?.id===binding.game,'请确认本机已登录原作者账号，并已绑定原作品。')
  restrict()
  if(hasKey()&&!process.argv.includes('--rotate'))return console.log('保留现有环境密钥。')
  const dir=mkdtempSync(join(tmpdir(),'spaceu-setup-'))
  try{
    const config=join(dir,'device.json')
    const clean=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(PATH|HOME|USERPROFILE|SYSTEMROOT|TMP|TEMP|TMPDIR|LANG)$/i.test(k)))
    console.log('请在官方页面授权 SpaceU GitHub Actions 读取和发布游戏。不要将授权信息粘贴到聊天或仓库。')
    const login=spawnSync(process.execPath,[cliPath,'login','--name',deviceName,'--server',binding.api],
      {env:{...clean,TAPTAP_PLAY_CONFIG:config},timeout:660000,stdio:'inherit'})
    assert(login.status===0,'未完成设备授权。')
    const entry=read(config).servers?.[binding.api]
    assert(entry?.token&&String(entry.user?.id)===String(owner),'授权账号与本机原作者不一致。')
    const allow=process.argv.includes('--allow-bundled-comments')
    checkPublisher(entry.tokenInfo,allow)
    assert(String(await authenticate(entry.token,allow))===String(owner),'授权复核失败。')
    restrict()
    gh(['variable','set','TAPTAP_ALLOW_BUNDLED_COMMENTS','--repo',repo,'--env',environment,'--body',String(allow&&entry.tokenInfo.scopes.length===5)])
    gh(['secret','set',secretName,'--repo',repo,'--env',environment],entry.token)
    assert(hasKey(),'环境密钥保存后复核失败。')
    console.log('main 专用发布凭据已配置，有效期至 '+String(entry.tokenInfo.expiresAt).slice(0,10))
  }finally{rmSync(dir,{recursive:true,force:true})}
}
setup().catch(e=>{console.error(e.message);process.exitCode=1})

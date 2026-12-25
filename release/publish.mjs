import {fileURLToPath} from 'node:url'
import {readCandidate,write} from '../tools/gate.mjs'
import {publish,validateCli,cli} from '../tools/deploy/taptap.mjs'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
try{
  const {version,expected,revision}=readCandidate()
  validateCli()
  console.log('SpaceU v'+version+' · 核对原作品和作者账号，保留当前推荐')
  const owner=cli('whoami','--if-signed-in').user?.id
  if(!owner)throw Error('请先使用原作者登录官方 CLI。')
  const receipt=publish({snapshot:expected,previous:revision},cli,r=>write('release/receipt.json',r),owner)
  console.log('社区版已核实',receipt.snapshot,receipt.url)
  if(receipt.review)console.log('推荐申请',receipt.review.id,receipt.review.status)
  else console.log('该快照已在推荐中。')
}catch(e){console.error(e.message);process.exitCode=1}

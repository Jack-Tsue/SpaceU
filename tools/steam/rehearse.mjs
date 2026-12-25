// Exercise the real packaging and staging code without any Steam login or network.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {deploy} from './deploy.mjs'

const root=resolve(import.meta.dirname,'../..')
process.chdir(root)
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
const sums=createHash('sha256').update(readFileSync('build/steam/SHA256SUMS')).digest('hex')
const receipt=deploy({root,head,mode:'--dry-run',env:{
  STEAM_SUMS_SHA256:sums,STEAM_APP_ID:'1000000001',STEAM_DEPOT_ID:'1000000002'
}})
if(receipt.status!=='dry-run')throw Error('Unexpected SteamPipe result')
writeFileSync('build/steam-preview.json',JSON.stringify(receipt,null,2)+'\n')
const message='SteamPipe · Windows x64 · v'+receipt.version+' · verified offline · no upload'
console.log(message)
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,message+'\n')

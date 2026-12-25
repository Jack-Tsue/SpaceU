// Inspect the tracked tree before packaging. Do not log matched paths, tokens or author records.
import {execFileSync} from 'node:child_process'
import {lstatSync,readFileSync} from 'node:fs'
import {zstdDecompressSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {read} from '../gate.mjs'

const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:10*1024*1024})
const paths=git('ls-files','-z').split('\0').filter(Boolean)
const local=/(^|\/)(?:\.codex|\.env(?:\..*)?|\.taptap-play\.json|receipt\.json|receipts|taptap-play\.mjs|steamcmd|steam_appid\.txt|ssfn\d+)(\/|$)|\.(?:pfx|pem|p12|key|vdf)$|^(?:play|build|\.tap-next|node_modules)\//i
const privatePath=/(?:\/(?:Users|home)\/[^/]+|[A-Z]:\\Users\\[^\\]+|(?<!\btools|\bbuild)\/Desktop\/[^/\s]+\/|\/private\/var\/folders\/)/i
for(const f of paths){
  assert.ok(!local.test(f),'Tracked local configuration or secret file')
  assert.ok(lstatSync(f).isFile(),'Linked or missing Git input')
  if(f.endsWith('.blend')){
    const b=zstdDecompressSync(readFileSync(f),{maxOutputLength:256*1024*1024})
    assert.ok(b.subarray(0,7).toString()==='BLENDER'&&!privatePath.test(b.toString('latin1')),'Check Blender for saved home-directory paths')
  }else if(/\.(js|mjs|cjs|json|html|py|md|sh|swift|yml)$/.test(f)){
    assert.ok(!privatePath.test(readFileSync(f,'utf8')),'Check tracked text for private local paths')
  }
}
const lock=read('package-lock.json')
for(const pkg of Object.values(lock.packages)){
  if(!pkg.resolved||pkg.link)continue
  const url=new URL(pkg.resolved)
  assert.ok(url.origin==='https://registry.npmjs.org'&&!url.username&&!url.password&&!url.search&&!url.hash,'Unexpected npm source')
  assert.ok(/^sha512-[A-Za-z0-9+/]{86}==$/.test(pkg.integrity),'Missing npm integrity')
}
for(const mail of git('log','HEAD','--format=%ae%n%ce').trim().split('\n')){
  assert.ok(mail==='noreply@github.com'||/@(?:users\.)?noreply\.github\.com$/i.test(mail),'Use a GitHub private email before publishing history')
}
console.log('Verified '+paths.length+' tracked paths, Blender metadata, npm checksums and commit email privacy.')

import {execFileSync} from 'node:child_process'
if(process.platform==='darwin'){
  execFileSync(process.execPath,['tools/mac/build.mjs'],{stdio:'inherit'})
  execFileSync(process.execPath,['tools/mac/test.mjs'],{stdio:'inherit'})
}else console.log('macOS application builds on the macOS CI runner.')

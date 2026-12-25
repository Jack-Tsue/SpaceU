// From the game root: node release/test.mjs. Needs the production build
// and a stage generated with SPACEU_TEST=1 node release/build.mjs.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
for(const name of ['compare','mesh-test','fallback-test','onboarding-test','trim-test','levels-test','editions-test','smoke','publish-test','campaign']){
 execFileSync(process.execPath,['release/tests/'+name+'.mjs',...name==='campaign'?['--suite']:[]],{stdio:'inherit',env:{...process.env,CHECK_LEVELS:'1'}})
}

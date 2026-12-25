import {execFileSync} from 'node:child_process'
for(const file of ['check','flight16-test','missions-test','audio-test']){
 execFileSync(process.execPath,[file+'.mjs'],{stdio:'inherit'})
}
const runs=['zh 0 1440 900','en 1 1440 900','en 2 1440 900','zh 0 375 667 touch','zh 1 844 390 touch notch novibrate','en 2 393 852 touch notch']
for(const run of runs)execFileSync(process.execPath,['integration.mjs',...run.split(' ')],{stdio:'inherit'})
console.log('PASS • '+runs.length+' Web campaigns')

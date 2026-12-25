// Exclude desktop hooks *before* esbuild assigns short names. Even discarded
// branches affect its frequency table and would change the live TapTap snapshot.
// Markers span non-nested, additive segments in either JavaScript or shader source.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
export function browserSource(text){
  const pieces=text.split(/(\/\*@desktop\*\/|\/\*@end\*\/)/)
  let out='',inside=false
  for(const part of pieces){
    if(part==='/*@desktop*/'||part==='/*@end*/'){
      if(inside===(part==='/*@desktop*/'))throw Error('Unmatched desktop marker')
      inside=!inside
    }else if(!inside)out+=part
  }
  if(inside)throw Error('Unclosed desktop marker')
  return out
}
// Use only on a disposable copy after saving the unchanged shared test sources.
export function prepareBrowser(dir){
  for(const file of readdirSync(dir)){
    if(!file.endsWith('.js'))continue
    const path=join(dir,file),text=readFileSync(path,'utf8')
    const code=browserSource(text)
    if(code!==text)writeFileSync(path,code)
  }
}

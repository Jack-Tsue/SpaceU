import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
import {prepareBrowser} from './tools/browser-source.mjs'
const read=f=>fs.readFileSync(f,'utf8')
import {compiler as bin,version} from './tools/version.mjs'
const desktop=process.argv.includes('--desktop')
const dir=desktop?'build/desktop':'dist'
fs.mkdirSync(dir,{recursive:true})
function compile(){
 const temp=desktop?null:fs.mkdtempSync(path.resolve('.play-build-'))
 try{
  if(temp){
    fs.cpSync('src',temp+'/src',{recursive:true})
    prepareBrowser(temp+'/src')
  }
  return execFileSync(bin,[desktop?'tools/desktop/game.js':temp+'/src/game.js','--bundle','--minify','--format=iife','--legal-comments=inline','--target=es2020'],{maxBuffer:60000000,encoding:'utf8'})
 }finally{if(temp)fs.rmSync(temp,{recursive:true,force:true})}
}
const js=compile().replace(/@([a-z]+[.]jpg)@/g,(_,name)=>'data:image/jpeg;base64,'+fs.readFileSync('geo/'+name).toString('base64'))
 .replace(/@([a-z]+[.]deflate)@/g,(_,name)=>fs.readFileSync('geo/'+name).toString('base64'))
const cards=Array.from({length:8},(_,i)=>'data:image/jpeg;base64,'+fs.readFileSync('shots/stage'+(i+1)+'.jpg').toString('base64'))
const html=read('src/page.html').replace('@SPACEU_VERSION@',version).replace('<!--PLATFORM_HEAD-->',desktop?'<meta name="spaceu-desktop" content="1">':'').replace('<!--PLATFORM_SCENE-->','').replace('/*LOCALE*/','').replace('/*STYLE*/',()=>read('src/style.css')).replace('/*SCRIPT*/',()=>js.replace(/["']@STAGE_IMAGES@['"]/,()=>JSON.stringify(cards)).replace(/<\/script/gi,'<\\/script'))+'\n<!--\n'+read('node_modules/three/LICENSE')+'-->\n'
fs.writeFileSync(dir+'/index.html',html)
console.log(path.resolve(dir,'index.html'),html.length)

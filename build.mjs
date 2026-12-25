import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
const read=f=>fs.readFileSync(f,'utf8')
import {compiler as bin,version} from './tools/version.mjs'
fs.mkdirSync('dist',{recursive:true})
const js=execFileSync(bin,['src/game.js','--bundle','--minify','--format=iife','--legal-comments=inline','--target=es2020'],{maxBuffer:60000000,encoding:'utf8'}).replace(/@([a-z]+[.]jpg)@/g,(_,name)=>'data:image/jpeg;base64,'+fs.readFileSync('geo/'+name).toString('base64'))
const cards=Array.from({length:8},(_,i)=>'data:image/jpeg;base64,'+fs.readFileSync('shots/stage'+(i+1)+'.jpg').toString('base64'))
const html=read('src/page.html').replace('@SPACEU_VERSION@',version).replace('<!--PLATFORM_HEAD-->','').replace('<!--PLATFORM_SCENE-->','').replace('/*LOCALE*/','').replace('/*STYLE*/',()=>read('src/style.css')).replace('/*SCRIPT*/',()=>js.replace(/["']@STAGE_IMAGES@['"]/,()=>JSON.stringify(cards)).replace(/<\/script/gi,'<\\/script'))+'\n<!--\n'+read('node_modules/three/LICENSE')+'-->\n'
fs.writeFileSync('dist/index.html',html)
console.log(path.resolve('dist/index.html'),html.length)

import {prepareBrowser} from '../tools/browser-source.mjs'
import {encode} from './mesh-codec.js'
import {terrain} from './dem.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {deflateSync,inflateSync} from 'node:zlib'
import {game,locales} from './catalog.mjs'
import {tiles,shore} from '../src/surveyData.js'
import * as booster from '../src/superheavyData.js'
import * as ship from '../src/block3data.js'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
import {compiler as bin,version} from '../tools/version.mjs'
const tmp=fs.mkdtempSync(path.resolve('.play-build-'))
const target=path.join(tmp,'out')
const read=f=>fs.readFileSync(f,'utf8')
const out=(f,v)=>fs.writeFileSync(path.join(target,f),v)
// Node distributions may use different zlib builds. Only reuse a verified pack
// when its decompressed bytes still match the current geometry or terrain.
function writePacked(name,computed){
 const canonical='release/packed/'+name
 if(fs.existsSync(canonical)){
   const original=fs.readFileSync(canonical)
   if(inflateSync(original).equals(inflateSync(computed)))return out(name,original)
 }
 if(process.env.CI||process.env.GITHUB_ACTIONS)throw Error('Refresh and commit '+canonical+' with npm run build:taptap')
 fs.writeFileSync(canonical,computed)
 out(name,computed)
}
// Mirror only the disposable artifact. Replacing the entire directory can
// make a sync client restore "file 2.ext" copies while the tests are running.
// Keep unchanged files intact. Never prune play/ or its private CLI binding.
function mirrorArtifact(from,to){
 const root=fs.lstatSync(to,{throwIfNoEntry:false})
 if(root&&!root.isDirectory())throw Error('Expected a build directory')
 fs.mkdirSync(to,{recursive:true})
 const names=new Set(fs.readdirSync(from))
 for(const name of fs.readdirSync(to)){
   if(!names.has(name))fs.rmSync(path.join(to,name),{recursive:true,force:true})
 }
 for(const name of names){
   const src=path.join(from,name),dest=path.join(to,name)
   const input=fs.lstatSync(src)
   if(input.isDirectory()){mirrorArtifact(src,dest);continue}
   const file=fs.lstatSync(dest,{throwIfNoEntry:false})
   if(!input.isFile()||(file&&!file.isFile()))throw Error('Expected a regular build file')
   if(file&&file.size===input.size&&fs.readFileSync(src).equals(fs.readFileSync(dest)))continue
   fs.copyFileSync(src,dest)
 }
}
const json=(f,v)=>out(f,JSON.stringify(v))
try {
 for(const dir of ['','packs','locales'])fs.mkdirSync(path.join(target,dir),{recursive:true})
 // Only host services and asset delivery differ. No campaign or UI patches.
 fs.cpSync('src',tmp+'/src',{recursive:true})
 for(const name of ['platform.js','graphics.js','locale.js','levels.js','tap.js','meshPack.js','mesh-codec.js','pack.js','fallback.js','scene-thread.js','front.js','launch-camera.js'])fs.copyFileSync('release/'+name,tmp+'/src/'+name)
 const shell=read('src/page.html').replace('@SPACEU_VERSION@',version).replace('<!--PLATFORM_HEAD-->',()=>read('release/preload.html')).replace('<!--PLATFORM_SCENE-->','<canvas id="lift" aria-hidden="true" hidden></canvas>')
 fs.writeFileSync(tmp+'/src/page.html',shell)
 for(const [lang,pack] of Object.entries(locales))json('locales/'+lang+'.json',pack)
 json('game.json',game)
 out('cover.webp',fs.readFileSync('release/cover.webp'))
 const meshes={...booster,...ship}
 function meshPack(filename,names){
   const sections=[]
   for(const name of names){
     const buf=Buffer.from(meshes[name],'base64'),length=Buffer.alloc(4)
     length.writeUInt32LE(buf.length)
     sections.push(length,buf)
   }
   const raw=Buffer.concat(sections)
   const packed=encode(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
   writePacked(filename,deflateSync(new Uint8Array(packed),{level:9}))
 }
 meshPack('flight.bin',['fittings','seaLow','vacLow','boosterHardware','boosterSLLow'])
 meshPack('packs/engines.bin',['sea','vac','boosterSL'])
 writePacked('marsh.bin',terrain(true))
 writePacked('coast.bin',terrain(false))
 const elevation=tiles.map(({data,...meta})=>meta)
 fs.writeFileSync(tmp+'/src/surveyData.js','export const tiles='+JSON.stringify(elevation)+',shore='+JSON.stringify(shore))
 for(const name of ['noaa','detail','space','iss']){
   out('initial-'+name+'.webp',fs.readFileSync('release/previews/initial-'+name+'.webp'))
   out('packs/'+name+'.jpg',fs.readFileSync('geo/'+name+'.jpg'))
 }
 const cards=Array.from({length:8},(_,i)=>{
   const name='stage'+(i+1)+'.jpg'
   out('packs/'+name,fs.readFileSync('shots/'+name))
   return 'packs/'+name
 })
 if(process.env.SPACEU_TEST||process.argv.includes('--test')){
   fs.rmSync('.tap-next/stage',{recursive:true,force:true})
   fs.cpSync(tmp+'/src','.tap-next/stage',{recursive:true})
 }
 for(const name of ['tower','pad','stack'])out(name+'.webp',fs.readFileSync('release/previews/'+name+'.webp'))
 prepareBrowser(tmp+'/src')
 const full=execFileSync(bin,[tmp+'/src/scene-thread.js','--bundle','--minify','--charset=utf8','--format=iife','--define:__TAPBUILD__=true','--legal-comments=inline','--target=es2020'],{encoding:'utf8',maxBuffer:60000000})
   .replace(/@([a-z]+)\.jpg@/g,(_,name)=>'initial-'+name+'.webp')
 out('scene.js',full+'\n/*\n'+read('node_modules/three/LICENSE')+'*/\n')
 fs.writeFileSync(tmp+'/src/game.js',read(tmp+'/src/game.js').replace("from './world.js'","from './front.js'"))
 const js=execFileSync(bin,[tmp+'/src/game.js','--bundle','--minify','--charset=utf8','--format=iife','--define:__TAPBUILD__=true','--legal-comments=inline','--target=es2020'],{encoding:'utf8',maxBuffer:60000000})
    .replace(/@([a-z]+)\.jpg@/g,(_,name)=>'initial-'+name+'.webp')
    .replace(/["']@STAGE_IMAGES@["']/,()=>JSON.stringify(cards))
 out('spaceu.js',js+'\n/*\n'+read('node_modules/three/LICENSE')+'*/\n')
 out('index.html',read(tmp+'/src/page.html').replace('/*STYLE*/',()=>read(tmp+'/src/style.css')).replace('/*LOCALE*/',()=>read('release/locale.js')).replace('/*SCRIPT*/','</script>\n<script src="spaceu.js">'))
 // Produce a clean, upload-safe artifact. Preserve the local CLI binding in play/.
 const dest='play'
 fs.mkdirSync(dest,{recursive:true})
 mirrorArtifact(target,'build/taptap')
 for(const name of fs.readdirSync(target))fs.cpSync(target+'/'+name,dest+'/'+name,{recursive:true})
 for(const name of ['terrain0.bin','terrain1.bin'])fs.rmSync(dest+'/'+name,{force:true})
 console.log('Built SpaceU in '+dest)
}finally{fs.rmSync(tmp,{recursive:true,force:true})}

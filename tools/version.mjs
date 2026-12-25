import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const file=p=>fileURLToPath(new URL('../'+p,import.meta.url))
const read=p=>JSON.parse(fs.readFileSync(file(p),'utf8'))
const pkg=read('package.json'),lock=read('package-lock.json')
export const version=pkg.version
if(!/^\d+\.\d+\.\d+$/.test(version)||lock.version!==version||lock.packages[''].version!==version)
 throw Error('Update package.json and package-lock.json together with npm version.')
if(process.env.GITHUB_REF?.startsWith('refs/tags/')&&process.env.GITHUB_REF!=='refs/tags/v'+version)
 throw Error('Tag does not match v'+version)
export const compiler=process.env.ESBUILD||file('node_modules/'+(process.platform==='win32'?'@esbuild/win32-'+process.arch+'/esbuild.exe':'.bin/esbuild'))
const tools={three:read('node_modules/three/package.json').version,esbuild:execFileSync(compiler,['--version'],{encoding:'utf8'}).trim()}
for(const [name,v] of Object.entries(tools)){
 if(name==='three'){
  if(pkg.dependencies.three!=='file:vendor/three'||lock.packages['vendor/three']?.version!==v||v!=='0.180.0')throw Error('Three.js distribution mismatch')
  for(const item of ['package.json','LICENSE','build/three.module.min.js','build/three.core.min.js','examples/jsm/utils/BufferGeometryUtils.js']){
   if(!fs.readFileSync(file('node_modules/three/'+item)).equals(fs.readFileSync(file('vendor/three/'+item))))throw Error('Run npm ci to restore '+item)
  }
  continue
 }
 const required=pkg.dependencies[name]||pkg.devDependencies[name]
 if(required!==v||lock.packages['node_modules/'+name]?.version!==v)throw Error('Version mismatch: '+name+' '+v+' / '+required)
}

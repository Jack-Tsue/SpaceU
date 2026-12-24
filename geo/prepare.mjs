import fs from 'node:fs'
import {deflateSync} from 'node:zlib'
// Source USGS_1M_14_x68y288_TX_LowerRioGrande_D22.tif, band 1 as little-endian Float32.
const src=fs.readFileSync(process.argv[2] || '/tmp/boca_dem.f32')
if(src.length!==10012*10012*4) throw new Error('Unexpected USGS tile size')
const raster=new Float32Array(src.buffer,src.byteOffset,10012**2)
const raw=(x,z)=>raster[(z+3363)*10012+x+4347]
const pack=a=>deflateSync(a,{level:9}).toString('base64')
function tile(x0,z0,dx,nx,nz){
 const a=new Uint8Array(nx*nz)
 let k=0,missing=0
 for(let j=0;j<nz;j++){
   let last=0
   for(let i=0;i<nx;i++){
     const val=raw(x0+i*dx,z0+j*dx)
     if(val < -100)missing++
     const q=val < -100?0:Math.min(255,Math.max(1,Math.round(val*20)+24))
     a[k++]=q-last;last=q
   }
 }
 console.log({x0,z0,nx,nz,missing})
 return {x0,z0,dx,nx,nz,data:pack(a)}
}
const tiles=[tile(-1024,-1024,1,2049,2049),tile(-4320,-3328,5,1201,1985)]
let shore=[]
for(let z=-3328;z<=6592;z+=4){
 let x=1595
 while(x>320&&!(raw(x,z)>.13))x--
 shore.push(x)
}
fs.writeFileSync('src/surveyData.js','// USGS 3DEP 1 m · TX Lower Rio Grande D22 · UTM 14N\nexport const tiles='+JSON.stringify(tiles)+'\nexport const shore='+JSON.stringify(shore)+'\n')


import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {deflateSync,inflateSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {encode,decode} from '../mesh-codec.js'

import * as booster from '../../src/superheavyData.js'
import * as ship from '../../src/block3data.js'
const data={...ship,...booster},release='play'
function originalMesh(path){
 const names=path==='flight.bin'?['fittings','seaLow','vacLow','boosterHardware','boosterSLLow']:['sea','vac','boosterSL']
 return Buffer.concat(names.flatMap(name=>{
   const mesh=Buffer.from(data[name],'base64'),n=Buffer.alloc(4)
   n.writeUInt32LE(mesh.length)
   return [n,mesh]
 }))
}
const bytes=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
function verify(a,b,description){
 assert.ok(b instanceof ArrayBuffer,description+' must return an ArrayBuffer')
 assert.ok(Buffer.from(a).equals(Buffer.from(b)),description+' differs byte-for-byte')
}
// Match pack.js: inflate with the browser API, then decode in plain JS.
async function browserRead(packed){
 const body=new Response(packed).body.pipeThrough(new DecompressionStream('deflate'))
 return decode(await new Response(body).arrayBuffer())
}
function time(fn,rounds){
 const times=[]
 for(let i=0;i<rounds;i++){
   const start=performance.now()
   fn()
   times.push(performance.now()-start)
 }
 const first=times[0]
 times.sort((a,b)=>a-b)
 const ms=x=>x.toFixed(2)+' ms'
 return [ms(first),ms(times[Math.floor(times.length*.50)]),ms(times[Math.ceil(times.length*.95)-1])].join(' / ')
}
for(const [path,expected] of [['flight.bin',5],['packs/engines.bin',3]]){
 const raw=originalMesh(path),old=deflateSync(raw,{level:9}),original=bytes(raw)
 let n=0,vertices=0,triangles=0,pos=0
 while(pos<raw.length){
   const len=raw.readUInt32LE(pos),count=raw.readUInt16LE(pos+4),indices=len-4-12*count
   assert.ok(indices>=0&&indices%6===0)
   vertices+=count;triangles+=indices/6;n++;pos+=4+len
 }
 assert.equal(n,expected);assert.equal(pos,raw.length)
 const filtered=encode(original)
 assert.ok(filtered instanceof ArrayBuffer)
 const packed=deflateSync(new Uint8Array(filtered),{level:9})
 assert.ok(packed.byteLength<old.byteLength*.5,'Expected more than 50% savings')
 console.log(path,n+' meshes, '+vertices+' vertices, '+triangles+' triangles')
 console.log('bytes (raw / filtered / old zlib / new zlib)',raw.length,filtered.byteLength,old.length,packed.length,
   'saved '+(100*(1-packed.length/old.length)).toFixed(2)+'%')
 console.log('first / median / p95, local Node '+process.version)
 console.log('decode ×40 (excludes zlib)',time(()=>decode(filtered),40))
 console.log('old inflate ×20',time(()=>inflateSync(old),20))
 console.log('new inflate + decode ×20',time(()=>decode(bytes(inflateSync(packed))),20))
 console.log('offline encode ×8',time(()=>encode(original),8))
 verify(raw,original,'source mutation')
 verify(filtered,encode(original),'deterministic encoding')
 verify(raw,decode(filtered),'decode')
 verify(raw,await browserRead(packed),'DecompressionStream')
 if(release){
   const asset=readFileSync(join(release,path))
   verify(raw,await browserRead(asset),path+' in '+release)
   console.log('verified on-disk release:',join(release,path),asset.byteLength+' B')
 }
 for(const k of [0,3,8,20,filtered.byteLength>>1,filtered.byteLength-1])
   assert.throws(()=>decode(filtered.slice(0,k)),'Did not reject truncation at '+k)
 assert.throws(()=>decode(bytes(Buffer.concat([Buffer.from(filtered),Buffer.of(0)]))))
 const invalid=filtered.slice()
 new DataView(invalid).setUint32(0,0xffffffff,true)
 assert.throws(()=>decode(invalid))
 console.log('PASS • original bytes, deterministic coding, browser decompression, truncation checks')
}

// Test values beyond the current data, including overflow of signed deltas,
// palette width changes and far forward/backward triangle references.
function mesh(count,unique){
 const ids=[count-1,0,count>>1,0,count-1,count-1]
 const bytes=8+12*count+2*ids.length
 const data=Buffer.alloc(bytes)
 data.writeUInt32LE(bytes-4,0)
 data.writeUInt16LE(count,4);data.writeUInt16LE(6000,6)
 for(let i=0,p=8;i<count;i++,p+=12){
   const key=unique?i:0
   data.writeUInt16LE((key*32769)&65535,p)
   data.writeUInt16LE((key*65535)&65535,p+2)
   data.writeUInt16LE((key*7)&65535,p+4)
   data[p+6]=key;data[p+7]=key*129;data[p+8]=key*255
   data[p+9]=key;data[p+10]=key>>8;data[p+11]=key*3
 }
 ids.forEach((v,j)=>data.writeUInt16LE(v,8+12*count+2*j))
 return data
}
const edgeCases=Buffer.concat([mesh(1,true),mesh(256,true),mesh(257,true),mesh(65535,true),mesh(65535,false)])
verify(edgeCases,decode(encode(bytes(edgeCases))),'extremes')
console.log('PASS • full 16-bit range, repeated and unique vertices, 256/257/65535 colours, index jumps')

import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {deflateSync,inflateSync,constants} from 'node:zlib'
import {inflateFallback} from '../fallback.js'

const exact=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
function check(packed,raw){
 const input=exact(packed)
 const result=inflateFallback(input)
 assert.ok(result instanceof ArrayBuffer)
 assert.ok(Buffer.from(result).equals(raw),'wrong decompressed bytes')
 assert.ok(Buffer.from(input).equals(packed),'decoder modified its input')
}
function reject(data,name,reason=/Invalid deflate asset/){
 assert.throws(()=>inflateFallback(exact(data)),reason,name)
}
for(const path of ['flight.bin','coast.bin','marsh.bin','packs/engines.bin']){
 const data=readFileSync(new URL('../../play/'+path,import.meta.url))
 const native=Buffer.from(await new Response(new Response(data).body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())
 assert.ok(inflateSync(data).equals(native))
 check(data,native)
 const corrupt=data.slice().subarray(0,data.length-9)
 reject(Buffer.concat([corrupt,data.subarray(-4)]),path+' truncated')
 console.log('PASS',path,data.length,'->',native.length,'bytes, matching Node and DecompressionStream')
}

let seed=13
function noise(n){
 const b=Buffer.alloc(n)
 for(let i=0;i<n;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   b[i]=seed>>>24
 }
 return b
}
const phrase=Buffer.from('SpaceU • 请靠左，控制轨迹 '.repeat(5000))
const blocks=[
 [noise(180000),{level:0}],
 [phrase,{strategy:constants.Z_FIXED}],
 [phrase,{level:9}]
]
for(const [kind,[raw,opts]] of blocks.entries()){
 const packed=deflateSync(raw,opts)
 assert.equal((packed[2]>>>1)&3,kind)
 check(packed,raw)
}
for(let i=0;i<125;i++){
 const len=i<16?i:Math.round(2**(i%18))+(i%19)
 const data=noise(len)
 for(let j=0;j<len;j++)if(j%5!==0)data[j]%=1+(i%8)
 check(deflateSync(data,{level:i%10,strategy:i%5,windowBits:9+i%7}),data)
}
const long=Buffer.concat([noise(32760),noise(5000)])
check(deflateSync(Buffer.concat([long,long])),Buffer.concat([long,long]))
check(deflateSync(long.subarray(0,100)),long.subarray(0,100))
const full=Buffer.alloc(8*1024*1024)
check(deflateSync(full),full)
reject(deflateSync(Buffer.alloc(full.length+1)),'over output limit',/exceeds 8 MiB/)

const tiny=deflateSync(Buffer.from('SpaceU'))
for(let n=0;n<tiny.length;n++)reject(tiny.subarray(0,n),'truncated '+n)
for(const i of [0,1,tiny.length-4,tiny.length-3,tiny.length-2,tiny.length-1]){
 const data=Buffer.from(tiny)
 data[i]^=1;reject(data,'bad header or checksum '+i)
}
for(const head of [[0x78,0x20],[0x88,0x1c],[0x77,0x09]]){
 reject(Buffer.concat([Buffer.from(head),tiny.subarray(2)]),'unsupported header')
}
reject(Buffer.concat([tiny,Buffer.from([0])]),'trailing bytes')
reject(Buffer.concat([tiny.subarray(0,-4),Buffer.from([0]),tiny.subarray(-4)]),'extra block after end')
const stored=deflateSync(phrase,{level:0})
stored[5]^=1;reject(stored,'stored length complement')

// Construct tiny bit streams with a correct empty-output checksum. Invalid
// symbols must be rejected by the decoder, even if no bytes are emitted.
function packed(...fields){
 const data=[0x78,0x01]
 let bit=0
 for(const [v,n] of fields)for(let j=0;j<n;j++,bit++){
   if(!(bit%8))data.push(0)
   data[data.length-1]|=((v>>j)&1)<<(bit%8)
 }
 return Buffer.from([...data,0,0,0,1])
}
reject(packed([7,3],[0,8]),'reserved block kind')
reject(packed([3,3],[64,7],[0,5]),'distance without history')
reject(packed([3,3],[99,8],[0,7]),'reserved literal')
reject(packed([3,3],[64,7],[15,5]),'reserved distance')
reject(packed([5,3],[31,5],[0,9]),'too many literal codes')
reject(packed([5,3],[0,5],[31,5],[0,4]),'too many distance codes')
const header=[[5,3],[0,5],[0,5],[0,4]]
const alphabet=(...values)=>values.map(n=>[n,3])
reject(packed(...header,...alphabet(0,0,0,0)),'empty code alphabet')
reject(packed(...header,...alphabet(1,1,1,1)),'oversubscribed alphabet')
reject(packed(...header,...alphabet(2,2,0,0)),'incomplete alphabet')
reject(packed(...header,...alphabet(1,0,0,1),[1,1],[0,2]),'repeat without previous symbol')
reject(packed(...header,...alphabet(0,0,1,1),[1,1],[127,7],[1,1],[127,7]),'repeat beyond table')
reject(packed(...header,...alphabet(0,0,1,1),[1,1],[127,7],[1,1],[109,7]),'missing end-of-block')
// Single end-of-block code and one distance code form a valid empty block.
const single=packed([5,3],[0,5],[0,5],[14,4],...alphabet(0,0,1,...Array(14).fill(0),1),[1,1],[127,7],[1,1],[107,7],[0,3])
assert.equal(inflateSync(single).length,0)
check(single,Buffer.alloc(0))
console.log('PASS stored/fixed/dynamic, single-symbol table, 125 generated streams, exact 8 MiB cap, malformed headers, invalid Huffman trees, distance checks, checksum and truncation')

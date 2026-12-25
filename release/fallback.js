// RFC 1950/1951 decoder for the game's small, dictionary-free zlib assets.
// An older WebView only pays for lookup tables when actually decoding.
const limit=8*1024*1024
function invalid(){throw Error('Invalid deflate asset')}

// Build canonical Huffman codes, then reverse them for a little-endian
// bit window. The low nibble is the number of bits consumed (0 = invalid).
function tree(lengths,type){
 const counts=new Uint16Array(16),next=new Uint16Array(16)
 let width=0
 for(const n of lengths)if(n){counts[n]++;if(n>width)width=n}
 if(!width){
   if(type==='dist')return null // a literals-only dynamic block
   invalid()
 }
 let slots=1
 for(let n=1;n<=width;n++){
   slots=2*slots-counts[n]
   if(slots<0)invalid()
   next[n]=2*(next[n-1]+counts[n-1])
 }
 if(slots&&(type==='codes'||width!==1))invalid()
 const table=new Uint16Array(1<<width)
 for(let i=0;i<lengths.length;i++){
   const n=lengths[i]
   if(!n)continue
   let code=next[n]++,key=0
   for(let j=0;j<n;j++){key=(key<<1)|(code&1);code>>>=1}
   for(let k=key;k<table.length;k+=1<<n)table[k]=(i<<4)|n
 }
 return table
}

let fixed
function fixedTrees(){
 if(!fixed){
   const lit=new Uint8Array(288).fill(8).fill(9,144,256).fill(7,256,280)
   fixed=[tree(lit,'lit'),tree(new Uint8Array(32).fill(5),'dist')]
 }
 return fixed
}

const order=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]
const lengths=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258]
const distances=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577]

export function inflateFallback(arrayBuffer){
 const src=new Uint8Array(arrayBuffer),end=src.length-4
 if(end<4||end>limit*2||(src[0]&15)!==8||src[0]>0x78||
    (src[1]&32)||((src[0]<<8)+src[1])%31)invalid()
 const bits=end*8,windowSize=1<<(8+(src[0]>>>4))
 let bit=16,pos=0,out=new Uint8Array(Math.min(limit,Math.max(1024,src.length*2)))
 function reserve(n){
   const need=pos+n
   if(need>limit)throw Error('Deflate asset exceeds 8 MiB')
   if(need<=out.length)return
   const next=new Uint8Array(Math.min(limit,Math.max(out.length*2,need)))
   next.set(out);out=next
 }
 // At most 16 bits can be consumed per read. The checksum supplies safe
 // lookahead bytes, never data: every consumed bit must precede it.
 function peek(){
   const i=bit>>>3
   return (src[i]|src[i+1]<<8|src[i+2]<<16)>>>(bit&7)
 }
 function read(n){
   if(bit+n>bits)invalid()
   const v=peek()&((1<<n)-1)
   bit+=n
   return v
 }
 function symbol(table){
   if(!table||bit>=bits)invalid()
   const v=table[peek()&(table.length-1)]
   if(!v||(bit+=v&15)>bits)invalid()
   return v>>>4
 }
 function dynamicTrees(){
   const nl=257+read(5),nd=1+read(5),nc=4+read(4)
   if(nl>286||nd>30)invalid()
   const codes=new Uint8Array(19)
   for(let i=0;i<nc;i++)codes[order[i]]=read(3)
   const alphabet=tree(codes,'codes'),lens=new Uint8Array(nl+nd)
   for(let i=0;i<lens.length;){
     const k=symbol(alphabet)
     if(k<16){lens[i++]=k;continue}
     if(k===16&&!i)invalid()
     const count=k===16?3+read(2):k===17?3+read(3):11+read(7)
     if(i+count>lens.length)invalid()
     lens.fill(k===16?lens[i-1]:0,i,i+count)
     i+=count
   }
   if(!lens[256])invalid()
   return [tree(lens.subarray(0,nl),'lit'),tree(lens.subarray(nl),'dist')]
 }
 let last
 do{
   last=read(1)
   const kind=read(2)
   if(kind===3)invalid()
   if(kind===0){
     bit=(bit+7)&~7
     const n=read(16)
     if((n^read(16))!==65535||bit+n*8>bits)invalid()
     reserve(n)
     out.set(src.subarray(bit>>>3,(bit>>>3)+n),pos)
     pos+=n;bit+=n*8
     continue
   }
   const [lit,dist]=kind===1?fixedTrees():dynamicTrees()
   for(;;){
     const k=symbol(lit)
     if(k<256){
       if(pos===out.length)reserve(1)
       out[pos++]=k
       continue
     }
     if(k===256)break
     if(k>285)invalid()
     const ix=k-257
     const n=lengths[ix]+(ix<8||ix===28?0:read((ix>>>2)-1))
     const d=symbol(dist)
     if(d>29)invalid()
     const back=distances[d]+(d<4?0:read((d>>>1)-1))
     if(back>pos||back>windowSize)invalid()
     reserve(n)
     // DEFLATE allows self-overlap for repeated strings.
     for(let stop=pos+n;pos<stop;pos++)out[pos]=out[pos-back]
   }
 }while(!last)
 if(((bit+7)>>>3)!==end)invalid()
 let a=1,b=0
 for(let i=0;i<pos;){
   const stop=Math.min(i+4096,pos)
   while(i<stop){a+=out[i++];b+=a}
   a%=65521;b%=65521
 }
 const checksum=new DataView(src.buffer,src.byteOffset+end,4).getUint32(0)
 if((((b<<16)|a)>>>0)!==checksum)invalid()
 return pos===out.length?out.buffer:out.buffer.slice(0,pos)
}

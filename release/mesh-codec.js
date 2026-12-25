// Reversible filter between SpaceU's raw mesh pack and DEFLATE. No vertex
// reordering, floating-point conversion or requantisation. All numbers LE.
// Stream: raw byte length (u32), then blocks with their original 8-byte
// length/count/scale header, XYZ, normals, RGB palette, triangle indices.
function check(ok){
 if(!ok)throw new Error('Invalid mesh stream')
}
function zig(x,bits){
 // Wrap differences to the original component width before zig-zag coding.
 x=x<<(32-bits)>>(32-bits)
 return (x<<1)^(x>>31)
}
function unzig(x){return (x>>>1)^-(x&1)}

export function encode(buffer){
 const src=new DataView(buffer),out=new Uint8Array(4+2*buffer.byteLength)
 const dst=new DataView(out.buffer)
 dst.setUint32(0,buffer.byteLength,true)
 let at=4
 for(let block=0;block<buffer.byteLength;){
   const end=block+4+src.getUint32(block,true),count=src.getUint16(block+4,true)
   const start=block+8,indices=start+12*count
   check(end<=buffer.byteLength&&indices<=end&&(end-indices)%6===0)
   out.set(new Uint8Array(buffer,block,8),at);at+=8
   // Positions and normals often recur on different sides of a seam.
   // Record distance to the previous identical tuple, zero for literals.
   for(const width of [2,1]){
     const seen=new Map(),rows=[]
     const refs=at+2
     for(let i=0,p=start+(width===2?0:6);i<count;i++,p+=12){
       // A 48-bit tuple is exactly representable as an integer in JS.
       const key=width===2?src.getUint32(p,true)+4294967296*src.getUint16(p+4,true):
         src.getUint16(p,true)+65536*src.getUint8(p+2)
       const last=seen.get(key)
       const distance=last===undefined?0:i-last
       if(!distance)rows.push(p)
       seen.set(key,i)
       out[refs+i]=distance;out[refs+count+i]=distance>>>8
     }
     const n=rows.length
     dst.setUint16(at,n,true);at=refs+2*count
     for(let axis=0;axis<3;axis++){
       let prev=0
       for(let i=0;i<n;i++){
         const p=rows[i]+axis*width
         const value=width===2?src.getUint16(p,true):src.getUint8(p)
         const code=zig(value-prev,8*width)
         prev=value
         out[at+i]=code
         if(width===2)out[at+n+i]=code>>>8
       }
       at+=width*n
     }
   }
   // RGB is a small palette, usually <=256 colours.
   const palette=new Map(),ids=new Uint16Array(count)
   const header=at;at+=2
   for(let i=0,p=start+9;i<count;i++,p+=12){
     const key=src.getUint16(p,true)+65536*src.getUint8(p+2)
     if(!palette.has(key)){
       palette.set(key,palette.size)
       out[at++]=key;out[at++]=key>>>8;out[at++]=key>>>16
     }
     ids[i]=palette.get(key)
   }
   dst.setUint16(header,palette.size,true)
   for(const id of ids)out[at++]=id
   if(palette.size>256)for(const id of ids)out[at++]=id>>>8
   // A high-water mark encodes the next new vertex as zero. Reserve 255
   // for non-local jumps. Their signed deltas follow in low/high planes.
   const jumps=[]
   let next=0,prev=0
   for(let p=indices;p<end;p+=2){
     const index=src.getUint16(p,true),distance=next-index
     check(index<count)
     if(distance>=0&&distance<255)out[at++]=distance
     else{out[at++]=255;jumps.push(zig(index-prev,16))}
     prev=index;next=Math.max(next,index+1)
   }
   for(const code of jumps)out[at++]=code
   for(const code of jumps)out[at++]=code>>>8
   block=end
 }
 check(at<=out.length)
 return out.buffer.slice(0,at)
}

export function decode(buffer){
 const src=new Uint8Array(buffer),view=new DataView(buffer)
 const size=view.getUint32(0,true)
 // Bound allocation even if the length field was damaged.
 check(size<=4*(src.length-4))
 const out=new Uint8Array(size),dst=new DataView(out.buffer)
 let at=4
 for(let block=0;block<size;){
   const end=block+4+view.getUint32(at,true),count=view.getUint16(at+4,true)
   const start=block+8,indices=start+12*count
   check(end<=size&&indices<=end&&(end-indices)%6===0)
   out.set(src.subarray(at,at+8),block);at+=8
   for(const width of [2,1]){
     const n=view.getUint16(at,true),refs=at+2,values=refs+2*count
     at=values+3*width*n
     check(n<=count&&at<=src.length)
     const prev=[0,0,0]
     let literal=0
     for(let i=0,p=start+(width===2?0:6);i<count;i++,p+=12){
       const distance=src[refs+i]|(src[refs+count+i]<<8)
       if(distance){
         check(distance<=i)
         const q=p-12*distance
         for(let j=0;j<3*width;j++)out[p+j]=out[q+j]
       }else{
         check(literal<n)
         for(let axis=0;axis<3;axis++){
           const q=values+literal+axis*width*n
           const code=width===2?src[q]|(src[q+n]<<8):src[q]
           const value=prev[axis]+=unzig(code)
           out[p+axis*width]=value
           if(width===2)out[p+axis*width+1]=value>>>8
         }
         literal++
       }
     }
     check(literal===n)
   }
   const colors=view.getUint16(at,true),palette=at+2,refs=palette+3*colors
   at=refs+count*(colors>256?2:1)
   check(colors<=count&&at<=src.length)
   for(let i=0,p=start+9;i<count;i++,p+=12){
     const id=colors>256?src[refs+i]|(src[refs+count+i]<<8):src[refs+i]
     check(id<colors)
     const q=palette+id*3
     out[p]=src[q];out[p+1]=src[q+1];out[p+2]=src[q+2]
   }
   const len=(end-indices)/2,base=at,extra=base+len
   check(extra<=src.length)
   let jumps=0
   for(let i=base;i<extra;i++)if(src[i]===255)jumps++
   at=extra+jumps*2
   check(at<=src.length)
   let next=0,prev=0,j=extra
   for(let i=0;i<len;i++){
     const distance=src[base+i]
     let index=next-distance
     if(distance===255){
       index=(prev+unzig(src[j]|(src[j+jumps]<<8)))&65535
       j++
     }
     check(index>=0&&index<count)
     dst.setUint16(indices+2*i,index,true)
     prev=index;next=Math.max(next,index+1)
   }
   block=end
 }
 check(at===src.length)
 return out.buffer
}

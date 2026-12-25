import fs from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three'
const soil=await import('../../src/coast.js')
const next=await import('../../.tap-next/stage/coast.js')
const folder=process.env.TAP_ASSETS||'play'
globalThis.fetch=path=>Promise.resolve(new Response(fs.readFileSync(folder+'/'+path)))
for(const small of [true,false]){
 const base=await soil.makeCoast(new T.Group(),new T.Vector3(),new T.Color(),small)
 const test=await next.makeCoast(new T.Group(),new T.Vector3(),new T.Color(),small)
 for(const kind of ['ground','ocean']){
   const a=base[kind].geometry,b=test[kind].geometry
   assert.deepEqual(Object.keys(a.attributes),Object.keys(b.attributes))
   for(const key of ['index',...Object.keys(a.attributes)]){
     const attr=g=>(key==='index'?g.index:g.attributes[key]).array
     const x=attr(a),y=attr(b)
     assert.equal(x.constructor,y.constructor)
     if(!Buffer.from(x.buffer).equals(Buffer.from(y.buffer))){
       const j=x.findIndex((v,i)=>v!==y[i])
       throw new Error(kind+' '+key+' DIFF '+j+' '+x[j]+' '+y[j])
     }
   }
   console.log('Identical',small?'mobile':'desktop',kind,a.attributes.position.count,'vertices',a.index.count/3,'triangles',Object.keys(a.attributes))
 }
}

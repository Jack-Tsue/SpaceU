import {decode} from './mesh-codec.js'
import {inflate} from './pack.js'
export const meshBytes={}
async function hydrate(path,keys){
 const buffer=decode(await inflate(path))
 const v=new DataView(buffer)
 let i=0
 for(const name of keys){
   const len=v.getUint32(i,true);i+=4
   if(i+len>buffer.byteLength||len<4)throw Error('Invalid mesh pack')
   meshBytes[name]=buffer.slice(i,i+len);i+=len
 }
 if(i!==buffer.byteLength)throw Error('Unexpected mesh data')
}
export function bootModels(){return hydrate('flight.bin',['fittings','seaLow','vacLow','boosterHardware','boosterSLLow'])}
export function loadCloseups(){return hydrate('packs/engines.bin',['sea','vac','boosterSL'])}

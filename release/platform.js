// TapTap Play allows screenshot sharing. Names and thumbnails stay in memory.
import {embedded,storeSlots} from './tap.js'
export {embedded,host,send,listen,haptic,loadSlot,storeSlots} from './tap.js'
export {createLevels} from './levels.js'
export const screenshots=true
export function locale(lang){return window.TapLocale?.(lang)}
export function exportCard(){}
export function saveCareer(log,saveKey,seat=null){
 try{
   const slot=seat?'spaceu.round.1':saveKey
   const resume=seat||log.attempts?JSON.stringify({key:slot,kind:seat?'round':'checkpoint'}):null
   return storeSlots({
     [saveKey]:JSON.stringify(embedded?{...log,name:''}:log),
     'spaceu.round.1':seat?JSON.stringify(seat):null,
     'xd.resume.v1':resume
   })
 }catch{return false}
}
const pictures=new Map()
export function storePhoto(l,n,data){if(data)pictures.set(l*8+n,data)}
export function getPhoto(l,n){return pictures.get(l*8+n)||''}

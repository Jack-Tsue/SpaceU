// TapTap Play's iframe bridge. No writes or haptics are permitted in an attract loop.
export const embedded=typeof window!=='undefined'&&!!window.parent&&window.parent!==window
export const host={embedded, human:!embedded,running:!embedded,ready:false,visit:undefined,round:0}
export function send(type,fields={}){
 if(embedded)window.parent.postMessage({__g:1,type,...fields},'*')
}
const saved=Object.create(null)
if(embedded){
 try{
   const data=JSON.parse(window.name||'{}')?.feedStore
   for(const [key,value] of Object.entries(data||{})){
     if(typeof value==='string')saved[key]=value
   }
 }catch{}
}
export function loadSlot(key){return saved[key]??null}
export function storeSlots(changes){
 if(!host.human)return true
 let dirty=false
 for(const [key,v] of Object.entries(changes)){
   if(v==null){if(key in saved){delete saved[key];dirty=true}}
   else if(saved[key]!==String(v)){saved[key]=String(v);dirty=true}
 }
 if(dirty)send('store',{data:{...saved}})
 return true
}
export function listen(receive){
 if(!embedded)return
 window.addEventListener('message',event=>{
   if(event.source===window.parent&&event.data?.__h===1)receive(event.data)
 })
 let last=-1e4
 const activity=()=>{
   if(!host.human||!host.running||!host.ready)return
   const now=performance.now()
   if(now-last<300)return
   send('activity');last=now
 }
 for(const name of ['pointerdown','keydown','wheel'])window.addEventListener(name,activity,{capture:true,passive:true})

}
export function haptic(pattern){
 if(!host.human||!host.running||document.hidden)return
 if(embedded){
   if(!pattern)send('haptic',{kind:'stop'})
   else if(Array.isArray(pattern)&&pattern.includes(48))send('haptic',{kind:'notification',style:'success'})
   else if(pattern===38)send('haptic',{kind:'notification',style:'error'})
   else send('haptic',{kind:'impact',style:Array.isArray(pattern)?'medium':'light'})
 }else try{navigator.vibrate?.(pattern)}catch{}
}

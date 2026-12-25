// Browser and offline desktop host. The TapTap builder replaces this adapter,
// without rewriting the campaign, flight controls, or screens.
export const createLevels=()=>({begin(){},exit(){},finish(){},restart(){},sync(){}})
export const embedded=false, screenshots=false
export const host={embedded,human:true,running:true,ready:false,round:0}
export function listen(){}
export function send(){}
export function locale(){}
export function haptic(pattern){try{navigator.vibrate?.(pattern)}catch{}}
export function loadSlot(key){try{return localStorage.getItem(key)}catch{return null}}
export function storeSlots(changes){
 try{
  for(const [key,v] of Object.entries(changes))v==null?localStorage.removeItem(key):localStorage.setItem(key,String(v))
  return true
 }catch{return false}
}
export function saveCareer(log,key){
 const attempt=()=>localStorage.setItem(key,JSON.stringify(log))
 try{attempt();return true}catch{
  // Thumbnails are optional. Prioritize scores when storage is almost full.
  try{for(let l=0;l<3;l++)for(let i=1;i<=8;i++)localStorage.removeItem(photoKey(l,i));attempt();return true}catch{return false}
 }
}
const photoKey=(level,stage)=>'spaceu.img.'+level+'.'+stage
export function storePhoto(l,n,data){try{if(data)localStorage.setItem(photoKey(l,n),data)}catch{}}
export function getPhoto(l,n){try{return localStorage.getItem(photoKey(l,n))||''}catch{return ''}}
export function exportCard(m,share,t,flash){
 const name='SpaceU-'+(m.card?'Mission-'+String(m.card).padStart(2,'0'):'Diploma')+'-'+(m.cardLevel+1)+'-'+m.cardLang+'.png'
/*@desktop*/ if(globalThis.spaceuVisuals&&globalThis.webkit?.messageHandlers?.saveImage){
   globalThis.spaceuVisuals.save(m.art,name).then(saved=>{
     if(saved)flash(share?t('已保存，可分享 PNG 图片','PNG saved and ready to share'):t('图片已保存','Image saved'))
   }).catch(()=>flash(t('图片保存失败，请重试','Could not save image. Retry.')))
   return
 }
/*@end*/ const text=m.shareText
 m.art.toBlob(async blob=>{
   if(!blob){flash(t('图片生成失败，请重试','Could not generate image. Retry.'));return}
   if(share&&navigator.share&&typeof File!=='undefined'){
     try{
       const files=[new File([blob],name,{type:'image/png'})]
       if(navigator.canShare?.({files})){await navigator.share({files,title:'SpaceU',text});return}
     }catch(e){if(e.name==='AbortError')return}
   }
   const a=document.createElement('a'),url=URL.createObjectURL(blob)
   a.download=name;a.href=url
   document.body.appendChild(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
   let label=t('已请求保存图片','Image download requested')
   if(share){
     label=t('请分享下载的 PNG 图片','Share the downloaded PNG')
     try{await navigator.clipboard.writeText(text);label=t('已复制文案，请附上下载的图片','Caption copied. Attach the downloaded PNG.')}catch{}
   }
   flash(label)
 },'image/png')
}

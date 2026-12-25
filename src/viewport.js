// The HUD uses the available rectangle, the camera the full display.
// Cache the safe insets so no layout read is needed on the animation path.
let memo,feedInsets=null
export function safeArea(safe={}){
 const px=k=>Math.max(0,Math.ceil(Number(safe[k])||0))
 feedInsets={top:Math.max(52,px('top')),bottom:px('bottom'),left:px('left'),right:px('right')}
 resetViewport()
}
export const portrait=(w,h)=>w/h<1.09
export const scaleFor=(w,h)=>portrait(w,h)?Math.min(w/410,h/754):Math.min(w/1230,h/710)
export function resetViewport(){memo=null}
if(typeof window!=='undefined'){
 window.addEventListener('resize',resetViewport)
 window.addEventListener('orientationchange',resetViewport)
 window.visualViewport?.addEventListener?.('resize',resetViewport)
}
export function viewport(w,h){
 if(memo?.w===w&&memo.h===h)return memo
 const css=typeof getComputedStyle==='function'&&typeof document!=='undefined'?getComputedStyle(document.documentElement):null
 const inset=k=>feedInsets?.[k]??Math.max(0,parseFloat(css?.getPropertyValue?.('--safe-'+k))||0)
 const l=inset('left'),r=inset('right'),t=inset('top'),b=inset('bottom')
 const width=Math.max(1,w-l-r),height=Math.max(1,h-t-b),q=scaleFor(width,height)
 return memo={w,h,width,height,q,W:width/q,H:height/q,left:l/q,right:r/q,top:t/q,bottom:b/q,slim:portrait(width,height)}
}
export function instrumentLayout(w,h,touch,watch){
 const v=viewport(w,h),{W,H,slim}=v
 const hand=slim||touch,compact=hand&&!slim&&v.height<560
 const controls=slim&&!watch?159:0
 const radius=slim?32:compact?55:48
 const depth=slim?119:compact?143:129
 const dock=H-controls
 const baseline=dock-(slim?49:compact?69:63)
 const x=slim?W/2-164:compact?radius+23:radius+46
 const dx=slim?72:radius*2.37
 const edge=slim?0:x+dx+radius*1.43
 return {...v,hand,compact,depth,controls,dock,baseline,x,dx,edge,radius}
}

export const dual=(s,view)=>s.stage===2&&s.eventT>=0&&view===0

import {retried} from './pack.js'
import {viewport,instrumentLayout} from './viewport.js'

// Two independent plates rendered from the flight meshes at the pad.
// Pixel coordinates use the 2220 x 1720 source camera, 1160 px sensor height.
// The actual flight integrator drives trim, exhaust and height from frame one.
const read=src=>retried(()=>new Promise((resolve,reject)=>{
 const im=new Image()
 im.decoding='async'
 im.addEventListener('load',()=>resolve(im),{once:true})
 im.addEventListener('error',reject,{once:true})
 im.src=src
}),src)
export async function launchCamera(canvas){
 const narrow=innerWidth/innerHeight<=.72
 const [plate,stack]=await Promise.all([read(narrow?'tower.webp':'pad.webp'),read('stack.webp')])
 const c=canvas.getContext('2d',{alpha:false}),width=narrow?1000:2220
 const cloud=document.createElement('canvas')
 cloud.width=cloud.height=144
 const q=cloud.getContext('2d')
 let seed=382
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let j=0;j<47;j++){
   const a=rand()*6.28,r=rand()*42,x=72+r*Math.sin(a),y=72+r*Math.cos(a)
   const g=q.createRadialGradient(x,y,1,x,y,12+rand()*18)
   g.addColorStop(0,'#ffecd66b');g.addColorStop(1,'#e5cfb400')
   q.fillStyle=g;q.fillRect(0,0,144,144)
 }
 const smoke=Array.from({length:31},()=>[rand(),rand(),rand()])
 return function camera(s,t,menu){
   const w=innerWidth,h=innerHeight,f=w/h,ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(4200000/(w*h)))
   const W=Math.round(w*ratio),H=Math.round(h*ratio)
   if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
   const slim=f<1.09,touch=navigator.maxTouchPoints>1
   const size=Math.min((slim?Math.min(1.2,f*1.72):touch?.89:1)*h/1160,w*.98/Math.min(1000,width)*2.6)
   const high=menu?0:Math.max(0,s.h),dx=menu?0:s.x||0
   const burn=!menu&&s.lit,power=burn?s.power:0
   const scale=Math.max(w/width,h/1510,size/(1+.0014*Math.min(high,170)))
   const x=w*.491+dx*1.6*size,y=h*(slim?.425:touch?.406:.462)
   const drift=high*5.3,tx=w*.491-dx*3.6*scale
   const top=Math.min(0,Math.max(h-1880*scale,y+(drift-1096)*scale))
   const left=Math.max(w-width*scale,Math.min(0,tx-(width*.5-17)*scale))
   c.setTransform(W/w,0,0,H/h,0,0)
   c.drawImage(plate,left,top,width*scale,1880*scale)
   // If the scene is unusually slow to arrive, tilt up into open sky.
   const climb=Math.min(1,Math.max(0,(high-67)/104))
   if(climb>0){
     const sky=c.createLinearGradient(0,0,0,h)
     sky.addColorStop(0,'#5379a0');sky.addColorStop(1,'#d6dfdf')
     c.fillStyle=sky;c.globalAlpha=climb;c.fillRect(0,0,w,h)
     c.globalAlpha=climb*.48
     c.drawImage(plate,width*.17,20,width*.64,484,0,0,w,h)
     c.globalAlpha=1
   }
   c.save()
   c.translate(x,y);c.scale(size/(1+.0016*Math.min(high,230)),size/(1+.0016*Math.min(high,230)))
   c.rotate(menu?0:s.ax||0)
   const ripple=Math.sin(t*97)*.043+Math.cos(t*43)*.025
   if(burn){
     const heat=c.createRadialGradient(0,345,0,0,345,125)
     heat.addColorStop(0,'#fffbdc');heat.addColorStop(.45,'#ffb94768');heat.addColorStop(1,'#ff953000')
     c.fillStyle=heat;c.fillRect(-147,216,294,316)
     c.drawImage(stack,0,656,244,337,-122,287,244,(100+Math.min(375,high*4.7))*(power*1.24+ripple))
   }
   c.drawImage(stack,0,0,244,656,-122,-369,244,656)
   c.restore()
   if(burn&&climb<1&&top+1350*scale<h){
     for(const [phase,r,v] of smoke){
       const age=(phase+t*.39)%1
       const radius=(84+age*(247+v*116))*scale
       c.globalAlpha=.41*(1-age)*(1-climb)
       c.drawImage(cloud,tx+(r-.5)*1120*age*scale-radius,top+(1456-age*120*v)*scale-radius,2*radius,2*radius)
     }
     c.globalAlpha=1
   }
   const p=viewport(w,h),l=instrumentLayout(w,h,!!navigator.maxTouchPoints,document.body.dataset.play==='demo')
   const blend=c.createLinearGradient(0,(p.top+l.dock-l.depth)*p.q,0,h)
   blend.addColorStop(0,'#04102600');blend.addColorStop(.4,'#07172b7a');blend.addColorStop(1,'#030811df')
   c.fillStyle=blend;c.fillRect(0,0,w,h)
 }
}

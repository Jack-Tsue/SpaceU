import {launchHint,launchWindow} from './onboarding.js'
import {ratings,finishes} from './career.js'
import {engineState} from './engineState.js'
import {events,missionTime,timecode,coastReadout} from './clock.js'
import {countAt,total} from './payload.js'

const PI=Math.PI, TAU=PI*2, fg='#fff',soft='#ebf4ff',mint='#90ffda'
const unit=x=>Math.max(0,Math.min(1,x))
// A narrow cut-corner numeral. Fixed advances keep the mission clock steady.
const glyphs={
 '0':[[2,0,5,0,6.5,1.5,6.5,8.5,5,10,2,10,.5,8.5,.5,1.5,2,0,3,0]],
 '1':[[1,2.7,4,0,4,10]],
 '2':[[.5,2,.5,1.4,1.9,0,5,0,6.5,1.5,6.5,3.5,5.4,4.6,1.6,6.2,.5,7.3,.5,10,6.8,10]],
 '3':[[.2,0,6.5,0,6.5,.9,2.9,4.6,5.1,4.6,6.5,6,6.5,8.6,5.1,10,1.6,10,.3,8.7]],
 '4':[[5.3,10,5.3,0,4.2,0,.1,5.9,.1,7,7.1,7]],
 '5':[[6.4,0,.6,0,.6,4.6,5,4.6,6.5,6,6.5,8.5,5,10,1.9,10,.5,8.6]],
 '6':[[6.1,.8,5.3,0,2,0,.5,1.5,.5,8.5,2,10,5,10,6.5,8.5,6.5,6,5,4.5,1.9,4.5,.5,5.9]],
 '7':[[0,0,6.5,0,6.5,.9,2.1,10]],
 '8':[[2,4.9,.6,3.5,.6,1.4,2,0,5,0,6.4,1.4,6.4,3.5,5,4.9,2,4.9,.4,6.4,.4,8.5,1.9,10,5.1,10,6.6,8.5,6.6,6.4,5,4.9]],
 '9':[[.8,9,1.8,10,5,10,6.5,8.5,6.5,1.5,5,0,2,0,.5,1.5,.5,4,2,5.5,5.1,5.5,6.5,4.1]],
 '-':[[1,5,6,5]]
}
function digital(c,v,x,y,h,max,color=fg){
 const str=String(v),width=ch=>ch===':'?4.9:ch==='.'?3.8:9.6
 let w=-2.6
 for(const k of str)w+=width(k)
 const k=Math.min(h/10,max/w)
 c.save();c.translate(x-w*k/2,y-5*k);c.scale(k,k)
 c.lineCap='square';c.lineJoin='round';c.lineWidth=1.22;c.strokeStyle=c.fillStyle=color
 c.beginPath()
 let offset=0
 for(const ch of str){
   if(ch===':'){c.fillRect(offset+.4,1.87,1.53,1.53);c.fillRect(offset+.4,6.74,1.53,1.53)}
   else if(ch==='.')c.fillRect(offset-.21,9,1.62,1.62)
   else for(const p of glyphs[ch]||[]){
     c.moveTo(offset+p[0],p[1]);for(let j=2;j<p.length;j+=2)c.lineTo(offset+p[j],p[j+1])
   }
   offset+=width(ch)
 }
 c.stroke();c.restore()
}

export function telemetry({c,W,H,cx,m,n,s,u,layout,view,demo,replay,live,post,g,touch,elapsed,sep,drop,watch,split,stage,status,course,pad,port,has,ready,base,steer,right,th,tw,actionR,actionX,en,t,N,txt,mid,hit,rect,grad,path,ring}){
 const {compact,slim,dock,depth,baseline:y,x,dx,radius:R,edge}=layout
 const now=missionTime(s),tc=timecode(now),left=x+dx,rx=W-left
 const cap=(str,x,y,size,w,col=soft,weight=600)=>txt(str,x,y,size,col,weight,'center',w,false,size*.083)
 const line=(a,b,d,e,col,width=1)=>path([a,b,d,e],col,width)
 const shadow=(blur=0)=>{c.shadowColor=blur?'#001023de':'#0000';c.shadowOffsetY=blur*.23;c.shadowBlur=blur*port.q}
 const rim=(a,b,r)=>grad(a,b-r,a,b+r,'#f2f9ff96','#deeef63c','#ffffff12')
 const top=dock-depth
 const small=slim?10.4:compact?18.5:12.25
 // A readout is always placed on the live, refracted image.
 function lens(a,r=R){
   ring(a,y,r*1.076,grad(a,y-r,a,y+r,'#08132272','#0412206b','#0a182b18'))
   ring(a,y,r*1.062,rim(a,y,r),r*.019,PI*.94,PI*2.06)
   ring(a,y,r*.984,'#b5d7ff3d',r*.044,.816*PI,2.184*PI)
 }
 const start=PI*.818,end=PI*2.182
 function dial(a,[name,val],fill){
   const [digits,units='']=val.replace('°/s',' °/s').replace(/°$/,' °').replace('%',' %').split(' ')
   const num=Number(digits)
   const frac=fill??(units==='%'?num/100:units==='°'?Math.abs(num)/180:Math.abs(num)/(Math.abs(num)+30))
   lens(a);ring(a,y,R*.984,'#f8fdff',R*.053,start,start+(end-start)*unit(frac))
   shadow(2.4)
   cap(name.toUpperCase(),a,y-R*.47,small,R*1.53)
   digital(c,digits,a,y+R*.021,R*.405,R*1.59)
   cap(units.toUpperCase(),a,y+R*.51,small*.97,R*1.49)
   shadow()
 }
 function engines(a,ship=false){
   lens(a)
   const row=(k,d,r,power,theta=0)=>{
     for(let i=0;i<k;i++){
       const j=theta+i*TAU/k,b=a+Math.sin(j)*d*R,z=y-Math.cos(j)*d*R
       ring(b,z,r*R,power?'#fafdff':'#e7f2ff40')
     }
   }
   const active=engineState(s)
   if(ship){row(3,.593,.214,active.ship===6,PI/3);row(3,.197,.102,active.ship>=3)}
   else{row(20,.741,.091,active.booster===33);row(10,.461,.09,active.booster>=13,PI/10);row(3,.159,.09,active.booster>=3)}
   ring(a,y,R*.984,fg,R*.049,start,start+(end-start)*unit(ship?1:s.power))
 }
 function scope(a){
   lens(a)
   // The normal launch scale reaches the edge of the green ring only
   // at failure. Show the same predicted drift that drives the lesson
   // arrows, with a soft limit so the dot remains on the dial.
   const lesson=live&&n===1&&m.lesson
   const {x,zone}=lesson||g
   const px=a+x*R*.82,pz=y+g.z*R*.82
   const aimed=Math.hypot(x,g.z)<=zone
   ring(a,y,R*.64,'#c6def34d',1.1)
   ring(a,y,R*.82*zone,'#66ffce2e')
   ring(a,y,R*.82*zone,'#91ffdbde',1.57)
   for(let i=0;i<4;i++){
     c.save();c.translate(a,y);c.rotate(i*PI/2)
     line(R*.232,0,R*.85,0,'#e3f0f7b5',1.33)
     for(let j=1;j<=2;j++)line(R*j*.315,-R*.046,R*j*.315,R*.046,'#dfefff9e',1)
     c.restore()
   }
   if(!aimed)line(a,y,px,pz,'#ffffff99',1.9)
   if(lesson)ring(a,y,R*.82*zone,'#62ffbf',2.15)
   ring(px,pz,R*(n<=2?.147:.115),'#06152bd9')
   ring(px,pz,R*(n<=2?.106:.086),n<=2?fg:aimed?mint:fg)
 }
 const speed=v=>[t('速度','Speed'),Math.round(Math.abs(v)*3.6)+' KM/H']
 const altitude=h=>[t('高度','Altitude'),(h/1000).toFixed(1)+' KM']
 const caption=(a,v)=>cap(v,a,dock-(slim?7:compact?11:8),slim?10:compact?16.4:11.3,dx+R*1.86)
 if(sep){
   dial(x,speed(s.v),s.v/7800);dial(left,altitude(s.h),s.h/200000)
   dial(rx,speed(s.v+elapsed*9.5),(s.v+elapsed*9.5)/7800);engines(W-x,true)
   caption(x+dx/2,'SUPER HEAVY');caption(W-x-dx/2,'STARSHIP')
 }else if(drop){
   const count=countAt(elapsed)
   dial(x,[t('离舱','Deployed'),count+' /24'],count/total)
   lens(left)
   for(let i=0;i<total;i++){
     let a=left+R*(i%6-2.5)*.237,b=y+R*(Math.floor(i/6)-1.5)*.268
     line(a-.081*R,b,a+.081*R,b,i<count?fg:'#ffffff3d',R*.123)
   }
   const coast=coastReadout(now)
   dial(rx,[t('对地速度','Ground'),Math.round(coast.speed*3.6)+' KM/H'],coast.speed/7900)
   dial(W-x,altitude(coast.altitude),coast.altitude/300000)
   caption(x+dx/2,'STARLINK V3');caption(W-x-dx/2,'STARSHIP')
 }else{
   const [a,b,d]=g.metrics
   if(n<3)engines(x);else dial(x,d)
   scope(left)
   if(n===2&&view===1){
     dial(rx,speed(s.v),s.v/7800);dial(W-x,altitude(s.h),s.h/200000)
   }else{dial(rx,a);dial(W-x,b)}
   caption(x+dx/2,n<=2?d.join('   '):g.axis.toUpperCase())
   caption(W-x-dx/2,stage)
 }
 // Position each milestone relative to the playhead. Event spacing changes
 // with mission phase so even adjacent MECO and staging remain readable.
 const idx=Math.max(0,events.findLastIndex(e=>now>=e[0]))
 const a=events[idx][0],b=events[idx+1]?.[0]??a+10
 const cursor=idx+unit((now-a)/(b-a))
 const span=slim?cx-9:cx-edge-16,step=span/(slim?2.07:compact?2.55:2.9)
 const ty=top+(slim?17:compact?29:22)
 const tint=grad(cx-span,0,cx+span,0,'#ffffff00','#ffffff90','#fffffff6','#ffffff68','#ffffff00')
 shadow(3)
 line(cx-span,ty,cx+span,ty,tint,slim?1.4:1.65)
 for(let j=Math.max(0,idx-4);j<=Math.min(events.length-1,idx+4);j++){
   const d=(j-cursor)*step,k=unit((span-Math.abs(d)-step*.17)/(step*.48))
   if(k===0)continue
   const pos=cx+d,r=slim?3:compact?5.8:4.2
   c.save();c.globalAlpha=k*(j<=idx?1:.72)
   ring(pos,ty,r,'#1d354bcc');ring(pos,ty,r,fg,1.25)
   if(j<=idx)ring(pos,ty,r*.42,fg)
   cap(events[j][en+1],pos,ty+(j%2===0?-1:1)*(slim?11.5:compact?18:15),small,step*1.48,fg)
   c.restore()
 }
 line(cx,ty-4.3,cx,ty+4.3,fg,1.8)
 const keys=!watch&&!touch&&!post,timeY=dock-(slim?48:keys?60:compact?59:47)
 const size=slim?16.3:compact?33:keys?24:30
 const sig=slim?0:size*.71
 digital(c,tc,cx+sig,timeY,size,slim?108:size*6.7)
 cap('T+',slim?cx:cx-size*3.39,timeY-(slim?19:0),slim?11:size*.69,42)
 if(!keys)cap('SPACEU  /  FLIGHT 16',cx,timeY+(slim?21:compact?36:30),slim?9.4:small,slim?108:290)
 shadow()

 // The upper strip leaves the middle of both pictures open, including the
 // vertical split on a phone. Only camera/exit have persistent tap targets.
 const gutter=slim?15:compact?28:35
 const bh=slim?50:compact?Math.max(91,43/port.q):touch?65:55
 const bw=slim?51:compact?bh+3:67
 const yy=bh/2+(slim?4:compact?2:9)
 const dirty=g.fill>.82&&(n===2||n===6)||g.fill<.16&&(n===1||n===3||n===4||n===8)
 const pitchHelp=live&&n===2&&!s.level&&!s.done&&s.eventT<0
 const pitchDir=pitchHelp?(g.cue===t('向右推','Steer right')?1:g.cue===t('向左推','Steer left')?-1:0):0
 const guided=live&&n===1&&m.lesson&&!s.done
 const steerDir=guided?m.lesson.dir:pitchDir
 const fade=watch&&!post?bh*1.39:slim?142:compact?151:120
 rect(0,0,W,fade,guided?grad(0,0,0,fade,'#020914ac','#03102391','#06122600'):grad(0,0,0,fade,'#02091494','#03102355','#06122600'))
 shadow(3)
 if(!post){
   const align=slim?14:compact?25:18
   txt(status+'    '+N(course,2).toUpperCase(),gutter,watch?yy:yy-align*.51,align,fg,620,'left',slim?W-bw*(drop?3:2)-2*gutter:W*.266)
   if(!watch){
     const ry=yy+align*.98,capW=slim?87:compact?152:113
     const warming=dirty?'#ffcb91':soft
     const grace=guided?launchWindow-(s.t-m.lesson.start):-2
     const label=grace>0?t('辅助纠偏 ','Assist ')+Math.ceil(grace)+'s':grace>-1?t('现在由你掌舵','You have control'):g.bar.toUpperCase()+'  '+Math.round(g.fill*100)+'%'
     txt(label,gutter,ry,align*.81,grace>-1?mint:warming,530,'left',capW-8)
     line(gutter+capW,ry,gutter+capW+(slim?61:capW*.74),ry,'#ffffff47',3.5)
     line(gutter+capW,ry,gutter+capW+(slim?61:capW*.74)*(grace>0?grace/launchWindow:g.fill),ry,grace>0?mint:warming,3.5)
   }
   const ax=W-(slim?7:14)-bw/2
   if(live&&!m.practice&&!watch){
     const label=N(ratings[s.level]),color=finishes[s.level][2]
     const w=slim?93:compact?157:119,h=slim?34:compact?57:40
     const u=ax-bw*1.5-w-(slim?5:10)
     rect(u,yy-h/2,w,h,'#03152a9e',2,color+'a0',1.1)
     mid(label+'  ↗',u+w/2,yy,slim?14:compact?24:16,color,650,w-12)
     hit('difficulty',t('切换难度','Change difficulty')+' · '+label,u,yy-bh/2,w,bh)
   }
   function tool(id,label,i,draw){
     if(m.attract)return
     const tx=ax-bw*i
     hit(id,label,tx-bw/2,yy-bh*.5,bw,bh)
     c.save();c.translate(tx,yy)
     const k=slim?.87:compact?1.37:1
     c.scale(k,k);c.lineCap='round';c.lineJoin='round'
     ring(0,0,21,'#05172a47');ring(0,0,21,'#eff9ff57',1.15)
     draw();c.restore()
   }
   tool(live?'pause':'back',live?t('暂停','Pause'):t('退出','Exit'),0,()=>{
     if(live){line(-3.5,-6,-3.5,6,fg,3.35);line(3.5,-6,3.5,6,fg,3.35)}
     else{line(-6,-6,6,6,fg,2.4);line(-6,6,6,-6,fg,2.4)}
   })
   tool('view',t('切换视角','Change camera'),1,()=>{
     path([-10,7,-10,-5,-5,-5,-3.5,-8,3.5,-8,5,-5,10,-5,10,7,-10,7],fg,1.85)
     ring(0,.6,4,fg,1.75)
   })
   if(drop)tool('fast',t('切换速度','Toggle speed'),2,()=>mid(m.fast?'3×':'1×',0,1,17,fg,600))
 }
 if(!watch||post){
   const tip=guided&&s.lit?launchHint(s,m.lesson,u,t,touch):pitchHelp?{
     dir:pitchDir,
     prompt:ready?(touch?t('现在点「分离」！','Tap Separate now!'):t('按空格分离！','Press Space now!')):
       pitchDir===1?(touch?t('轻点右侧  →','Tap right  →'):t('轻按 D  →','Tap D  →')):
       pitchDir===-1?(touch?t('←  轻点左侧','←  Tap left'):t('←  轻按 A','←  Tap A')):
       s.t<2?t('向右转弯，跟上目标角度','Pitch right with the target'):t('松手，稳住姿态','Release to hold steady'),
     detail:ready?(s.fireDown?g.advice:t('已对准，抓住分离窗口','Aligned · staging window open')):
       s.track<.65&&s.early<=s.t?t('跟随目标角度，保持低动压','Track the target and keep load low'):g.advice
   }:null
   const stable=live&&!u.x&&!u.z&&g.cue===t('松手，保持姿态','Release · hold steady')
   const prompt=tip?tip.prompt:post||s.done?(s.done==='win'?N(course,4):t('任务中断','Flight ended')):stable?t('姿态稳定','Hold steady'):g.cue
   const detail=tip?tip.detail:post||s.done?'':g.advice
   const mw=slim?W-26:W*.41,sz=slim?21:compact?31:24,ay=slim?(tip?65:75):compact?44:33
   const cueInk=tip?tip.dir?'#ffdb99':mint:ready&&!post?mint:fg
   if(tip)shadow(5)
   mid(prompt,cx,ay,sz,cueInk,650,mw)
   if(detail)mid(detail,cx,ay+sz*1.16,sz*(slim?.714:.7),soft,500,mw)
 }
 shadow()
 if(watch||post||!touch)return
 // The stick follows the first contact, even when the other thumb is down.
 const ox=pad.active?pad.x-port.left:slim?83:compact?143:119
 const oy=pad.active?pad.y-port.top:base
 const dual=has('WS'),r=steer*1.37,back='#07192866'
 const remaining=m.lesson?launchWindow-(s.t-m.lesson.start):4-m.age
 if(steerDir){
   // Indicate which SIDE of the flight view accepts the tap. The small
   // analog stick remains available as an alternative for fine corrections.
   const sign=steerDir,q=port.q,span=Math.min(W*.16,90/q)
   c.save()
   c.translate(sign===1?W:0,H*.442);c.scale(-sign,1)
   c.globalAlpha=.88+.1*Math.cos(s.t*7)
   const glow=c.createRadialGradient(0,0,0,0,0,span)
   glow.addColorStop(0,'#132137aa');glow.addColorStop(.5,'#17233442');glow.addColorStop(1,'#15272d00')
   rect(0,-span,span,2*span,glow)
   shadow(5)
   for(let j=0;j<2;j++){
     const x=(19+9*j)/q
     path([x,-8/q,x-7/q,0,x,8/q],j?'#ffe0a2aa':'#fff0d4',2.4/q)
   }
   c.restore()
 }
 if(!guided&&live&&n===1&&remaining>0&&!pad.active&&!m.steered){
   c.save();c.globalAlpha=unit(remaining*1.6);shadow(4)
   mid(t('左右滑动','Slide to steer'),ox,oy-r*1.23,r*.246,fg,600,r*2.7)
   c.restore()
 }
 const knob=(a,b,q,active)=>{
   ring(a,b,q*1.12,'#030b1644')
   ring(a,b,q,grad(a,b-q,a,b+q,active?'#ffffff':'#edf6ffcc',active?'#dcf1ffcd':'#b9d2eb57'))
   ring(a,b,q,active?'#ffffffed':'#ffffff9e',q*.05)
   ring(a,b,q*.64,'#ffffff60',q*.045,PI*1.14,PI*1.79)
 }
 c.save();c.translate(ox,oy)
 ring(0,0,r,grad(0,-r,0,r,'#0a1a2952','#07172996','#16365564'))
 ring(0,0,r,rim(0,0,r),r*.024)
 ring(0,0,steer,'#ffffff51',r*.016)
 for(let i=0;i<4;i++){
   if(i%2===0||dual){
     const guide=steerDir===(i===0?1:-1)
     path([r*.786,-.124*r,r*.909,0,r*.786,.124*r],guide?'#ffdb99':'#ffffffde',guide?.075*r:.044*r)
     line(.44*r,0,.657*r,0,'#ffffff8f',.017*r)
   }
   c.rotate(PI/2)
 }
 const vx=pad.active?pad.dx:u.x,vz=pad.active?pad.dy:u.z
 knob(vx*steer,(dual?vz:0)*steer,r*.36,pad.active||vx||vz)
 if(m.attract&&vx){
   const dot=Math.max(7/port.q,r*.15)
   ring(vx*steer,0,dot+1.75/port.q,'#00162891')
   ring(vx*steer,0,dot,fg)
 }
 c.restore()
 if(has('↑↓')){
   const a=right,b=base,r=tw*.36,l=th*.493-r
   c.save();c.lineCap='butt';line(a,b-l,a,b+l,back,2*r);c.restore()
   ring(a,b-l,r,back,0,PI,TAU);ring(a,b+l,r,back,0,0,PI)
   ring(a,b-l,r,'#d7edff90',1.6,PI,TAU);ring(a,b+l,r,'#d7edff55',1.6,0,PI)
   for(const side of [-1,1]){
     line(a+r*side,b-l,a+r*side,b+l,'#d7edff6e',1.6)
     const py=b+side*l
     line(a-r*.28,py,a+r*.28,py,fg,r*.082)
     if(side<0)line(a,py-r*.28,a,py+r*.28,fg,r*.082)
   }
   for(let i=-4;i<5;i++){
     const d=i===0?.73:Math.abs(i)%2?.25:.43,z=b+i*l*.161
     line(a-d*r,z,a+d*r,z,i===0?'#ffffffcf':'#dbeaff80',r*.058)
   }
   const z=b-(pad.gasActive?pad.gas:u.gas)*th*.35
   rect(a-r*.77,z-r*.22,1.54*r,.44*r,'#09121fab',2)
   rect(a-r*.72,z-r*.18,1.44*r,.36*r,pad.gasActive?mint:fg,2)
   line(a-r*.27,z,a+r*.27,z,'#3b4e68b3',1.7)
   cap(n===7?t('阻力','BRAKE'):t('推力','THRUST'),a,b+l+r*.61,r*.385,1.56*r)
 }
 if(has('SPACE')&&g.action){
   const a=actionX,b=base,r=actionR,glow=ready||u.fire
   ring(a,b,r,grad(a,b-r,a,b+r,glow?'#135246b9':'#263f56a1',glow?'#062c2adc':'#071624b0'))
   ring(a,b,r,glow?mint:rim(a,b,r),glow?3:1.9)
   if(glow)ring(a,b,r*(1.06+.033*Math.sin(s.t*8)),'#a2ffe674',2)
   ring(a,b,r*.87,glow?'#99ffdb9c':'#fafcff65',1.4)
   if(u.fire)ring(a,b,r*.842,mint)
   const k=u.fire?'#031a28':glow?mint:fg
   path([a-r*.109,b-r*.33,a,b-r*.44,a+r*.109,b-r*.33],k,r*.047)
   mid(g.action,a,b+r*.123,r*.427,k,650,r*1.53)
 }
}

import {screenshots} from './platform.js'
import {pair,courses,chapters,modesU,medals,mishaps,views,tally,two,unlocked,passed,challenge,afterWin,flightChoice,graduationStep} from './career.js'
import {guide,brief,debrief} from './missions.js'
const ink='#060606',fg='#fff',soft='#d1d2d4',faint='#a1a4a9',hot='#fff',orange='#ffffff',gold='#ffffff',ok='#7dffcd',edge='#ffffff42',glass='#0a0a0bdc'
const PI=Math.PI,clamp=v=>Math.min(1,Math.max(0,v))
import {portrait,scaleFor,dual} from './viewport.js'
import {deck} from './mobileDeck.js'
import {chooseFlight} from './flightDesk.js'
import {instrumentLayout} from './viewport.js'
import {telemetry} from './instruments.js'
import {countAt,duration} from './payload.js'
export {portrait,scaleFor}
// All hit areas share the same coordinates as the drawing. Real focusable buttons
// stay in the DOM across frames, even when their label changes in flight.
export function paint(c,W,H,m){
 const port=m.port||{left:0,right:0,top:0,bottom:0,W,H,q:1,width:W,height:H}
 c.save();c.translate(port.left,port.top)
 W=port.W;H=port.H
 const {lang:L,screen:p,log,stage:n,age,level:l}=m,r=log.runs[l],a=n-1
 const en=+(L==='en'),t=(z,e)=>pair(L,z,e),N=(q,k=0)=>q[k+en],mode=N(modesU[l]),course=courses[a]
 const slim=portrait(W,H),cx=W*.5,cy=H*.5,M=slim?23:51,Y=cy-(slim?365:346)
 const buttons=[]
 const hit=(id,label,x,y,w,h,extra)=>buttons.push({id,label,x:x+port.left,y:y+port.top,w,h,...extra})
 const rect=(x,y,w,h,b,r=0,k='',line=1)=>{
   if(w<=0||h<=0)return
   if(x===0&&w===W){x-=port.left;w+=port.left+port.right}
   if(y===0){y-=port.top;h+=port.top}
   if(y+h>=H-.01)h+=port.bottom
   r=Math.min(h/2,w/2,r,2)
   c.beginPath();c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.quadraticCurveTo(x+w,y,x+w,y+r);c.lineTo(x+w,y+h-r);c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);c.lineTo(x+r,y+h);c.quadraticCurveTo(x,y+h,x,y+h-r);c.lineTo(x,y+r);c.quadraticCurveTo(x,y,x+r,y);c.closePath()
   if(b){c.fillStyle=b;c.fill()}
   if(k){c.lineWidth=line;c.strokeStyle=k;c.stroke()}
 }
 function grad(x,y,u,v,...stops){
   const g=c.createLinearGradient(x,y,u,v);stops.forEach((col,i)=>g.addColorStop(i/(stops.length-1),col));return g
 }
 const path=(pts,color,d=0)=>{
   c.beginPath();for(let j=0;j<pts.length;j+=2)c[j?'lineTo':'moveTo'](pts[j],pts[j+1])
   if(d){c.lineWidth=d;c.strokeStyle=color;c.stroke()}
   else{c.closePath();c.fillStyle=color;c.fill()}
 }
 const ring=(x,y,d,col,w=0,start=0,end=PI*2)=>{
   if(d<=0||end<=start)return
   c.beginPath();c.arc(x,y,d,start,end)
   if(w){c.lineWidth=w;c.strokeStyle=col;c.stroke()}else{c.fillStyle=col;c.fill()}
 }
 function txt(str,x,y,size=16,col=fg,weight=600,align='left',max=2000,mono=false,spacing=0){
   const font=n=>{c.font=(weight+' '+n+'px '+(mono?'Menlo,Consolas,monospace':'"Helvetica Neue",Arial,"PingFang SC","Microsoft YaHei",sans-serif'))}
   c.letterSpacing=spacing+'px';font(size)
   if(max<2000){const w=c.measureText(str).width;if(w>max)font(size*max/w)}
   c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;c.fillText(String(str),x,y,max);c.letterSpacing='0px'
 }
 const mid=(s,x,y,z,col,w,lim)=>txt(s,x,y,z,col,w,'center',lim)
 const tag=(s,x,y,col=soft,max=360,size=12)=>txt(s,x,y,size,col,600,'left',max,true,1.4)
 function lines(s,x,y,max,size=17,col=soft,gap=25){
   c.font='500 '+size+'px Arial,"PingFang SC",sans-serif'
   let cur=''
   for(const k of en?s.split(/(?<= )/u):[...s]){
     if(c.measureText(cur+k).width>max&&cur){txt(cur,x,y,size,col,500,'left',max);cur='';y+=gap}
     cur+=k
   }
   txt(cur,x,y,size,col,500,'left',max);return y
 }
 function star(x,y,size,color){
   const pts=[]
   for(let k=0;k<10;k++){const theta=k*PI/5-PI/2,rad=(k%2?.485:1)*size;pts.push(x+rad*Math.cos(theta),y+rad*Math.sin(theta))}
   path(pts,color)
 }
 const stars=(x,y,k,size=10)=>{for(let j=0;j<3;j++)star(x+(j-1)*size*2.4,y,size,k>j?gold:'#555555')}
 const arrow=(x,y,b=fg,d=1)=>{path([x-9*d,y,x+9*d,y],b,2);path([x+2*d,y-7,x+9*d,y,x+2*d,y+7],b,2)}
 function btn(id,label,x,y,w,h=45,type='',size=16){
   const prime=type==='go',white=type==='light'||prime,accent=type==='accent',color=white?ink:fg
   rect(x,y,w,h,white?fg:accent?'#ffffff18':'#03030366',2,white?'':accent?fg:'#ffffff6a')
   if(prime){txt(label,x+20,y+h/2+1,size,color,700,'left',w-64);arrow(x+w-26,y+h/2,ink)}
   else mid(label,x+w/2,y+h/2+1,size,color,550,w-12)
   hit(id,label,x,y,w,h)
 }
 function back(id='back',label=t('返回','Back')){
   arrow(M+12,45,fg,-1);txt(label,M+35,46,15,fg,600,'left',67);hit(id,label,M-3,24,104,42)
 }
 function language(x=W-M-106,y=24){
   mid('中',x+40,y+22,15,en?'#bdbdbd':fg,600);mid('EN',x+91,y+22,14,en?fg:'#bdbdbd',600)
   rect(x+64,y+14,1,15,'#ffffff75')
   rect(x+(en?80:30),y+36,21,1,fg)
   hit('lang',t('切换到英文','Switch to Chinese'),x+12,y,100,42)
 }
 function sound(x,y,w,h,size=0){
   const u=x+w/2,v=y+h/2,k=size?size/17:h/52
   const muted=m.muted||m.audioUnavailable
   if(size){
     rect(x,y,w,h,'#03030366',2,'#ffffff6a')
     mid(t('音效','Sound')+'   '+(muted?t('关','OFF'):t('开','ON')),u+size,v+1,size,fg,550,w-2*size-14)
   }
   c.save();c.translate(u-size*(en?2.85:2),v);c.scale(k,k)
   path([-10,-3.5,-6,-3.5,-1,-8,-1,8,-6,3.5,-10,3.5,-10,-3.5],fg,1.65)
   if(muted){
     path([3,-3,9,3],fg,1.8);path([3,3,9,-3],fg,1.8)
   }else for(const r of [6,10])ring(-1,0,r,fg,1.65,-.8,.8)
   c.restore()
   const label=m.audioUnavailable?t('音效不可用','Sound effects unavailable'):muted?t('开启音效','Unmute sound effects'):t('关闭音效','Mute sound effects')
   hit('sound',label,x,y,w,h)
 }
 function wordmark(x,y,k){
   c.save();c.translate(x,y);c.scale(k,k);c.transform(1,0,-.065,1,0,0)
   // Wide monoline letters with an orbital ascent continuing through the U.
   c.lineCap='butt';c.lineJoin='round';c.strokeStyle=fg;c.lineWidth=3.25
   for(const d of [[21,0,4,0,1,1,1,5,4,6.7,18,6.7,21,8.2,21,12,18,13.5,0,13.5],
    [29,15,29,0,46,0,48,1.5,48,5.9,46,7.4,34,7.4],[54,14.5,65,-.3,76,14.5],
    [100,0,85,0,82,2,82,11.5,85,13.5,100,13.5],[127,0,108,0,108,13.5,127,13.5],
    [114,6.75,126,6.75],[135,-1.6,135,10,136,12,139,13.5,151,13.5,154,12,155,10,155,-1.6]])path(d,fg,3.25)
   c.beginPath();c.moveTo(119,25);c.quadraticCurveTo(136,19,165,-10);c.quadraticCurveTo(152,10,119,25);c.fillStyle=fg;c.fill()
   c.restore()
 }
 const shade=(amt='#000000ed')=>{rect(0,0,W,H,grad(0,0,W,H,'#020202fb',amt,'#020202e8'))}
 const title=(k,s,x,y,max=480)=>{tag(k,x,y,soft,max,13);txt(s,x,y+43,slim?33:42,fg,750,'left',max)}
 function head(){back();language();if(!slim)wordmark(cx-60,39,.77)}
 function panel(x,y,w,h){rect(x,y,w,h,'#080809dd');rect(x,y,w,1,edge)}
 function home(){
   const stepUp=challenge(log,L)
   const x=slim?cx-177:Math.max(M,.057*W),y=slim?H-(stepUp?390:328):H-Math.min(435,H*.54),titleW=slim?348:Math.min(W*.51,720)
   rect(0,0,W,H,slim?grad(0,y-175,0,H,'#06122500','#08132168','#040d19ae','#050e19a1'):grad(0,0,W*.74,0,'#0009','#0004','#0000'))
   rect(0,0,W,159,grad(0,0,0,159,'#000c','#0005','#0000'))
   if(!slim)rect(0,H*.32,W,H*.68,grad(0,H*.32,0,H,'#0000','#0005','#000a'))
   wordmark(M,slim?36:40,slim?.81:.92)
   const links=[['explore',t('自由视角','EXPLORE')],['medals',t('成就','AWARDS')],['archive',t('我的证书','CERTIFICATES')],['help',t('飞行指南','FLIGHT GUIDE')]]
   const navY=slim?H-43:47,step=slim?90:134,start=slim?cx-2*step:M+194
   links.forEach(([id,name],j)=>{
     const xx=start+step*j
     txt(name,xx+step/2,navY,slim?13.5:14,fg,600,'center',step-12,false,en?.4:1.4)
     hit(id,name,xx,navY-22,step,45)
   })
   const tap=m.touch?Math.min(88,Math.max(54,44/port.q)):54
   sound(W-M-(!slim&&m.full?235:100)-tap,46-tap/2,tap,tap)
   if(!slim&&m.full)btn('full',t('全屏模式','FULL SCREEN'),W-M-229,26,119,40,'',13)
   language()
   const has=log.attempts>0
   txt('DECEMBER 21–22, 2026     /     STARBASE, TX',x,y,slim?10.8:13.2,'#f5f5f5',500,'left',titleW,true,.5)
   const z=slim?56:Math.min(84,W*.062)
   const ty=y+.73*z
   txt('STARSHIP',x-3,ty,z,fg,800,'left',titleW,false,-.027*z)
   txt('FLIGHT 16',x-2,ty+.96*z,z,fg,800,'left',titleW,false,-.027*z)
   const yy=y+z*2.47
   const bh=slim?51:56,bw=slim?135:stepUp?146:183
   let by=yy+(slim?32:36),ux=x
   if(stepUp){
     const b=slim?354:320
     txt(stepUp.kind==='promote'?stepUp.tease:stepUp.grade+t('毕业证  ·  ',' DIPLOMA  /  ')+stepUp.detail,x,yy,slim?16:19,stepUp.color,700,'left',titleW)
     btn('challenge',stepUp.label,x,by,b,bh,'go',slim?17:18)
     if(slim)by+=62
     else ux+=b+15
   }else{
     txt(t('SpaceX 能做到。','SpaceX can.'),x,yy,slim?18:22,fg,500)
     txt('Can U?',x+(slim?(en?110:132):(en?137:165)),yy,slim?18:22,fg,750)
   }
   const go=stepUp?t('飞行计划','FLIGHT PLAN'):has?t('继续飞行','RESUME'):t('选择难度','DIFFICULTY')
   rect(ux,by,bw,bh,'#0004',2,fg,1.25)
   if(stepUp)mid(go,ux+bw/2,by+bh/2,slim?15:16,fg,650,bw-18)
   else{txt(go,ux+20,by+bh/2,slim?16:17,fg,650,'left',bw-61,false,.55);arrow(ux+bw-26,by+bh/2,fg)}
   hit('start',go,ux,by,bw,bh)
   const ex=ux+bw+(slim?17:34),ey=by+bh/2
   const launchFilm=(id,txtButton,x,width)=>{
     const R=slim?10:13
     ring(x+R,ey,R,fg,1);path([x+R-2.7,ey-4.5,x+R+4.7,ey,x+R-2.7,ey+4.5],fg)
     const shift=slim?26:37
     txt(txtButton,x+shift,ey,slim?13.7:15,fg,600,'left',width-shift-6,false,.35)
     hit(id,txtButton,x-4,by,width,bh)
   }
   const sw=slim?93:(en?206:151)
   launchFilm('separation',t('热分离','HOT STAGING'),ex,sw)
   launchFilm('payload',t('星链部署',slim?'STARLINK':'STARLINK DEPLOY'),ex+sw,slim?112:218)
   if(slim)rect(x,H-80,354,1,edge)
   else{
     const ly=H-36
     txt(has?mode+'    /    '+passed(r)+' '+t('关通过','cleared')+'    /    '+tally(r)+' ★':t('8 个任务     /     24 颗星     /     1 张毕业证','8 MISSIONS    /    24 STARS    /    1 DIPLOMA'),x,ly,13,soft,500,'left',480,false,.6)
     txt('PAD 2     /     SUPER HEAVY  +  STARSHIP',W-M,ly,12,soft,500,'right',512,true,.62)
   }
 }
 function cover(i,x,y,w,h,opacity=1){
   if(x===0&&y===0&&w===W&&h===H){x-=port.left;y-=port.top;w+=port.left+port.right;h+=port.top+port.bottom}
   const im=m.cards?.[i]
   if(!im)return
   const iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height
   const k=Math.max(w/iw,h/ih)*(1+Math.pow(1-clamp(age/.4),3)*.07)
   c.save();c.globalAlpha=opacity
   c.drawImage(im,(iw-w/k)/2,(ih-h/k)/2,w/k,h/k,x,y,w,h)
   c.restore()
 }
 function board(){
   cover(a,0,0,W,H);rect(0,0,W,H,grad(0,0,W,H,'#000e','#000b','#0007'));head()
   const w=slim?366:1100,x=cx-w/2,y=Y+(slim?93:89),only=p==='brief'&&slim
   const dlw=slim?w:474,dy=y+72
   if(!only){
     txt(t('飞行计划','Flight plan'),x,y+16,slim?28:35,fg,800)
     btn('difficulty',mode+'  ↗',x+dlw-(slim?178:218),y-6,slim?178:218,44,'accent')
     const h=slim?62:59
     for(let j=0;j<8;j++){
       const course=courses[j],b=dy+j*h,on=j===a,free=unlocked(r,j+1),g=r.stages[j]
       rect(x,b,dlw,h-6,on?'#ffffff23':'');rect(x,b+h-5,dlw,1,on?fg:edge)
       if(on)rect(x,b+9,4,h-24,hot,3)
       tag(two(j+1),x+18,b+h/2-2,on?orange:free?fg:faint,30,15)
       txt(N(course),x+56,b+16,17,free?fg:faint,700,'left',dlw-163)
       txt(N(course,2),x+56,b+37,13,free?soft:'#a1a1a1',500,'left',dlw-159)
       if(free){stars(x+dlw-55,b+h/2-3,g.stars,9);hit('stage'+(j+1),N(course),x,b,dlw,h-6)}
       else{ring(x+dlw-54,b+21,6,faint,1.7,PI,PI*2);rect(x+dlw-62,b+21,16,12,faint,2)}
     }
     const base=dy+8*h+21
     txt(passed(r)+' / 8   '+t('已通过','cleared')+'      '+tally(r)+' / 24 ★',x,base,16,gold)
     if(r.date)btn('graduate',flightChoice(log,L,l).award,x+dlw-146,base-19,146,40,'accent')
   }
   if(!slim||only){
     const u=slim?x:x+514,v=slim?y:y-5,pw=slim?w:586,px=u+(slim?18:32),ww=pw-2*(px-u)
     panel(u,v,pw,slim?605:589)
     c.save()
     rect(u+1,v+1,pw-2,slim?190:178,'');c.clip()
     const sw=slim?223:402
     cover(a,u+pw-sw,v,sw,slim?129:165)
     rect(u+pw-sw,v,sw,slim?130:166,grad(u+pw-sw,0,u+pw,0,'#090909','#09090969','#00000000'))
     rect(u,v,pw,slim?131:168,grad(0,v,0,v+(slim?129:165),'#09090900','#0909090d','#090909'))
     c.restore()
     tag(two(n)+' / '+(slim?'':N(chapters[n<3?0:n<5?1:2])+'  ·  ')+N(course,2),px,v+32,orange,ww*(slim?.59:.73),13)
     txt(N(course),px,v+78,slim?30:39,fg,800,'left',ww*.68)
     const b=brief(n,l,L)
     lines(b.goal,px,v+137,ww,slim?15:17,fg,22)
     const top=v+(slim?227:206)
     for(const [i,[key,desc]] of b.controls.entries()){
       const x=px+i%2*(ww/2+4),y=top+Math.floor(i/2)*44
       rect(x,y,62,31,'#1b1b1c',6,edge);const label=(slim||m.touch)?({AD:'◀  ▶',WS:'▲  ▼','↑↓':'＋  −',SPACE:t('动作','Action')})[key]:key
       mid(label,x+31,y+16,14,fg,700,55);txt(desc,x+71,y+16,15,soft,550,'left',ww/2-80)
     }
     const yy=top+102,g=r.stages[a]
     rect(px,yy-13,ww,1,edge);tag(t('三星目标','STAR OBJECTIVES'),px,yy+19,soft)
     if(g.stars)txt(t('最高 ','Best ')+g.score+' / 100',px+ww,yy+19,14,gold,600,'right')
     b.objectives.forEach((s,i)=>{star(px+10,yy+59+35*i,10,g.checks[i]?gold:soft);txt(s,px+33,yy+60+35*i,17,fg,600,'left',ww-35)})
     const bw=slim?112:143
     btn('demo',t('看演示','Watch demo'),px,yy+169,bw,57)
     btn('launch',t('接管飞行','Take control'),px+bw+11,yy+169,ww-bw-11,57,'go',18)
     const bonus=n>1&&r.stages[a-1].score>0
     txt(bonus?t('上一关 '+r.stages[a-1].score+' 分，已获得额外飞行余量。','Previous best '+r.stages[a-1].score+' / 100 · extra flight margin applied.'):
       t('一星解锁下关，演示和练习不计分。','One star opens the next flight. Demos and practice are unranked.'),px,yy+258,14,bonus?ok:faint,500,'left',ww)
   }
 }
 function flightSchool(){
   const compact=m.touch&&!slim&&port.height<560
   const k=slim?1:compact?1.78:1.17
   const x=cx-180*k,y=cy-(slim?205:174)*k
   const green='#7ff7cd'
   rect(0,0,W,H,'#00081463')
   c.save();c.translate(x,y);c.scale(k,k)
   rect(0,.01,360,348,grad(0,0,350,355,'#172934f8','#0b1722fa','#09121dfc'),2,'#e0f4ff50',1)
   rect(0,.01,360,1,grad(0,0,360,0,'#ffffff13','#d5eeffbf','#ffffff13'))
   tag(t('01   /   起飞教学','01   /   LIFTOFF'),23,25,green,190,12)
   txt('SPACEU',337,25,12,'#bfcedc',700,'right',90,true,2)
   mid(t('控制机身姿态','Steer the rocket'),180,63,26,fg,670,329)
   // The white particle returns to centre when the opposite side lights up.
   const seconds=age%5.8,idle=seconds%2.9,sign=seconds<2.9?1:-1
   const phase=Math.max(0,Math.min(1,(idle-1.08)/.78))
   const a=180,b=145,offset=sign*38*(1-phase*phase*(3-2*phase))
   ring(a,b,52,'#00071180');ring(a,b,52,'#bcddee69',1.2)
   ring(a,b,42,'#99bcdb37',1)
   for(let j=0;j<36;j++){
     const angle=j*Math.PI/18,r=j%9?48:41,dx=Math.sin(angle),dy=Math.cos(angle)
     path([a+dx*r,b+dy*r,a+dx*52,b+dy*52],j%9?'#8ba5b583':'#e7f8ff',1.2)
   }
   path([a-42,b,a+42,b],'#e0f8ff4a',1)
   path([a,b-43,a,b+43],'#e0f8ff4a',1)
   ring(a,b,15,Math.abs(offset)<15?'#52ffb747':'#52ffb718')
   ring(a,b,15,green,2.2)
   ring(a+offset,b,8,'#000b1cf2');ring(a+offset,b,5.6,fg)
   for(const side of [-1,1]){
     const lit=side===-sign&&idle>.39&&idle<1.88
     const px=a+side*105
     c.save();c.translate(px,b)
     arrow(0,-10,lit?green:'#73889a',side)
     mid(m.touch?(side===1?t('点右侧','Tap right'):t('点左侧','Tap left')):side===1?'D':'A',0,15,15,lit?green:'#9babb9',650,83)
     c.restore()
   }
   mid(t('看左下方仪表，让小白点留在绿圈里。','Keep the white dot in the green ring.'),180,223,16,fg,550,322)
   mid(m.touch?t('白点偏右就点左侧，偏左就点右侧。','Drifting right? Tap left, and vice versa.'):t('白点偏右按 A，偏左按 D。','Drifting right? Press A. Left? Press D.'),180,249,15,'#c5d5e2',500,321)
   const label=t('明白了，开始飞行','Got it. Take control')
   rect(22,277,316,50,fg,2)
   mid(label,180,303,17,ink,670,251);arrow(311,302,ink)
   c.restore()
   buttons.length=0
   hit('understood',label,x+22*k,y+277*k,316*k,50*k)
 }
 function hud(){
   const {s,input:u,practice,view}=m,demo=p==='demo',replay=p==='replay',live=p==='play',post=p==='post',b=brief(n,l,L)
   const g=guide(s,L,demo&&!(m.attract&&s.t>10.5)?u:null),touch=slim||m.touch,elapsed=Math.max(0,s.t-s.eventT)
   const sep=n===2&&s.eventT>=0,drop=n===5&&s.eventT>=0,watch=sep||drop,split=dual(s,view)
   const stage=n<5?'SUPER HEAVY':'STARSHIP',status=demo?t('演示','DEMO'):replay?t('回放','REPLAY'):practice?t('练习','PRACTICE'):two(n)+'/08'
   const pad=m.pad||{}, layout=instrumentLayout(port.width+port.q*(port.left+port.right),port.height+port.q*(port.top+port.bottom),touch,watch)
   const {compact,depth,controls,dock}=layout
   const has=k=>b.controls.some(([a])=>a===k),ready=!!g.ready
   const base=slim?H-79:H-depth-134
   const steer=slim?41:compact?72:57,right=W-(slim?41:compact?69:62)
   const th=slim?143:compact?247:207,tw=slim?64:compact?112:90
   const actionR=slim?44:compact?78:65,actionX=right-(has('↑↓')?tw*.5+actionR+(slim?17:30):actionR*.65)
   if(!watch&&!post&&live&&touch){
     const start=slim?H-181:Math.max(103,base-195)
     hit('stick',t('方向','Steer'),0,start,slim?W*.457:W*.382,H-start,{radius:steer,dual:has('WS')})
     if(has('↑↓'))hit('throttle',n===7?t('阻力','Air brake'):t('推力','Throttle'),right-tw*.5,base-th/2,tw,th)
     if(has('SPACE')&&g.action)hit('keySpace',g.action,actionX-actionR,base-actionR,2*actionR,2*actionR)
   }
   telemetry({c,W,H,cx,m,n,s,u,layout,practice,view,demo,replay,live,post,g,touch,elapsed,sep,drop,watch,split,stage,status,course,pad,port,has,ready,base,steer,right,th,tw,actionR,actionX,en,t,N,txt,mid,tag,btn,hit,rect,grad,path,ring,arrow})
   if(post){hit('back',t('查看结算','Show results'),0,0,W,H);return}
   if(live&&m.pulse){
     const k=clamp((m.pulse.age||0)/.38),px=m.pulse.x*(W+port.left+port.right)-port.left,py=m.pulse.y*(H+port.top+port.bottom)-port.top
     c.save();c.globalAlpha=1-k
     ring(px,py,(6+18*k)/port.q,'#fff',1.5/port.q)
     ring(px,py,3/port.q,'#fff')
     c.restore()
   }
   if(!touch&&!watch){
     const key=(k,label,x,y,w,h,active,lit=false)=>{
       rect(x,y,w,h,active?fg:lit?'#1646389e':'#08121d48',2,lit?ok:'#ffffff6e')
       mid(label,x+w/2,y+h/2+1,13.5,active?ink:lit?ok:fg,600,w-11)
       if(live)hit('key'+k,label,x,y,w,h)
       if(m.attract&&active){
         const radius=6/port.q
         ring(x+w*.5,y-radius-3,radius+1.3,'#0008')
         ring(x+w*.5,y-radius-3,radius,fg)
       }
     }
     const spec=[['KeyA','A',u.x<0],['KeyD','D',u.x>0]]
     if(has('WS'))spec.push(['KeyW','W',u.z<0],['KeyS','S',u.z>0])
     if(has('↑↓'))spec.push(['ArrowUp','↑',u.gas>0],['ArrowDown','↓',u.gas<0])
     if(has('SPACE')&&g.action)spec.push(['Space','SPACE   '+g.action,u.fire,ready])
     let x=cx-(spec.length*57-8+(spec.at(-1)[0]==='Space'?139:0))/2
     for(const entry of spec){const w=entry[0]==='Space'?188:49;key(...entry.slice(0,2),x,H-36,w,28,...entry.slice(2));x+=w+8}
   }
 }
 function pause(){
   shade('#000000aa')
   const large=m.touch&&!slim&&port.height<560,show=m.touch&&m.canVibrate
   const hh=m.touch?Math.min(84,Math.max(large?81:53,44/port.q)):53
   const opts=[['resume',t('继续飞行','Resume')],['retry',t('重新开始','Restart')],['difficulty',t('切换难度','Difficulty')+'   /   '+mode],['sound'],['map',t('飞行计划','Flight plan')],['home',t('返回首页','Home')]]
   const w=large?600:slim?360:435,h=126+opts.length*(hh+12),x=cx-w/2,y=cy-h/2
   panel(x,y,w,h);mid(t('飞行暂停','Flight paused'),cx,y+52,large?39:31)
   opts.forEach(([id,label],j)=>{
     const u=x+25,v=y+97+(hh+12)*j,size=large?26:17
     if(id!=='sound')return btn(id,label,u,v,w-50,hh,j===0?'go':'',size)
     const width=show?(w-62)/2:w-50
     sound(u,v,width,hh,size)
     if(show)btn('haptics',t('触感反馈','Haptics')+'   '+(m.haptics?t('开','ON'):t('关','OFF')),u+width+12,v,width,hh,'',size)
   })
 }
 function result(){
   const {s,outcome:o,practice}=m,g=guide(s,L),win=s.done==='win',why=mishaps[s.done]||mishaps.out
   const step=graduationStep(m)
   const w=slim?368:536,x=slim?cx-w/2:Math.max(M,cx-558),height=step?666:622,y=cy-height/2,px=x+25,ww=w-50
   rect(0,0,W,H,grad(0,0,W,0,'#000000ee','#00000088','#00000022'))
   panel(x,y,w,height)
   tag((practice?t('练习记录','PRACTICE'):t('飞行记录','FLIGHT LOG'))+'   /   '+two(n)+'    '+N(course,2),px,y+32,orange,ww)
   txt(step?mode+t('  ·  毕业！','  /  CLEARED'):win?(n===8?t('两级回收成功','Both stages home'):t('任务完成','Mission clear')):N(why),px,y+83,slim?32:38,step?step.color:fg,800,'left',ww)
   if(win){
     for(let j=0;j<3;j++){
       const f=clamp((age-.15*j)/.26)
       star(px+21+j*47,y+147,18*(1+.33*Math.sin(PI*f)),s.stars>j&&f>0?gold:'#5c5c5c')
     }
     txt(s.score+' / 100',px+ww,y+148,24,fg,700,'right',155,true)
     const stats=debrief(s)
     brief(n,l,L).objectives.forEach((str,i)=>{
       const z=y+204+31*i,on=[true,s.precise,s.efficient][i]
       ring(px+9,z,7,on?ok:faint,on?0:1.5)
       if(on)path([px+5,z,px+8,z+3,px+13,z-3],ink,1.5)
       txt(str,px+29,z+1,16,on?fg:faint,550,'left',ww-145)
       txt(stats[i],px+ww,z+1,15,on?ok:orange,600,'right',108,true)
     })
   }else{
     lines(g.reason,px,y+139,ww,18,fg,26)
     g.metrics.forEach(([k,v],j)=>{const xx=px+j*ww/3;txt(k,xx,y+227,14,faint,500,'left',ww/3-5);txt(v,xx,y+259,18,fg,600,'left',ww/3-5,true)})
   }
   rect(px,y+299,ww,1,edge)
   const memo=win?N(course,4):N(why,2)
   if(!step){
     tag('CTRL',px,y+331,orange,50)
     txt(memo,px+56,y+332,16,soft,600,'left',ww-56)
   }
   if(win&&age<1.45){
     c.save()
     for(let j=0;j<s.stars;j++)for(let k=0;k<16;k++){
       const z=clamp((age-.15*j-.06)/1.04)
       if(z<=0||z>=1)continue
       const theta=k*2.4,dist=(Math.sin(k*3.5)+2.6)*34*Math.sqrt(z)
       const X=px+21+j*47+dist*Math.cos(theta),V=y+147+dist*Math.sin(theta)+z*z*69
       c.globalAlpha=Math.pow(1-z,2)
       if(k%4===0)star(X,V,4,gold);else ring(X,V,1.9,k%3===0?fg:gold)
     }
     c.restore()
   }
   const names=o.newBadges.map(key=>N(medals.find(b=>b[0]===key),1))
   const msg=practice?t('练习不计分，重新挑战可获得星级。','Practice only. Retry the full mission to earn stars.'):
     names.length?t('解锁  ','Earned  ')+names.join('  ·  '):win?g.reason:r.losses>=5?t('飞控建议，看看演示。','Flight control recommends the demo.'):t('本关第 ','Attempt ')+r.stages[a].tries+t(' 次尝试','')
   const good=win&&!practice
   txt(msg,px,y+(step?321:370),15,names.length?gold:soft,600,'left',ww)
   if(step){
     btn('next',step.claim,px,y+344,ww,52,'accent',17)
     txt(step.tease,px,y+425,18,fg,700,'left',ww)
     txt(step.detail,px,y+451,15,step.color,550,'left',ww)
     btn('challenge',step.label,px,y+473,ww,53,'go',19)
   }else btn(good?'next':'retry',good?afterWin(m).label:practice?t('正式挑战','Fly for real'):t('刚才不算','One more try'),px,y+406,ww,58,'go',20)
   const arr=good?[['cert',t('本关认证','Certificate')],['retry',t('再飞一次','Retry')]]:[['rewind',t('回退练习','Rewind')],['demo',t('看演示','Demo')]]
   arr.push(['replay',t('慢放复盘','Replay')],['map',t('飞行计划','Flight plan')])
   arr.forEach(([id,name],j)=>btn(id,name,px+j%2*(ww/2+5),y+(step?539:476)+58*Math.floor(j/2),ww/2-5,47))
 }
 // Distinct silhouettes on the trophy shelf. Line weights are fixed in
 // physical units of the common artboard for consistency across locales.
 function badge(key,x,y,on){
   const accent=['wings','chop','delivery','diploma'].includes(key)?ok:['water','tower','money','newton','near'].includes(key)?orange:gold
   const color=on?accent:'#a2a2a2'
   ring(x,y,21,on?accent+'14':'#000000');ring(x,y,20,color,1.25)
   c.save();c.translate(x,y)
   const mark=(...v)=>path(v,color,2),fill=(...v)=>path(v,color),dot=(a,b,r)=>ring(a,b,r,color)
   switch(key){
     case 'wings':
       fill(-3,-5,0,-13,3,-5,3,2,7,7,2,6,-2,6,-7,7,-3,2)
       mark(-2,9,0,12,2,9);break
     case 'chop':
       mark(-12,-8,12,0);mark(-12,9,12,2);dot(-4,0,3);break
     case 'delivery':
       mark(0,-11,11,-5,11,6,0,12,-11,6,-11,-5,0,-11)
       mark(-11,-5,0,1,11,-5);mark(0,1,0,11);mark(-5,-8,5,-2);break
     case 'diploma':
       fill(-14,-4,0,-11,14,-4,0,3);mark(-7,2,-7,6,0,9,7,6,7,2);mark(12,-4,12,6);break
     case 'hands':
       mark(-7,-5,0,-10,0,10);mark(-7,10,7,10);star(8,-6,4,color);break
     case 'three':star(0,-5,7,color);star(-7,6,6,color);star(7,6,6,color);break
     case 'newton':
       mark(0,-4,0,-11);fill(1,-8,5,-13,10,-12,6,-8)
       dot(-4,2,6);dot(4,2,6);fill(-9,5,-5,11,5,11,9,5);break
     case 'water':
       for(let j=-6;j<=6;j+=6)mark(-11,j,-5,j-2,4,j+1,10,j-1)
       break
     case 'tower':
       mark(-7,11,-4,-11,4,-11,7,11);mark(-6,9,5,-2,-4,-10);mark(6,9,-5,-2,4,-10);break
     case 'money':
       fill(-10,3,-5,-4,-5,0,1,-13,6,-5,6,-1,9,-4,10,4,6,10,0,12,-7,9)
       path([-4,7,1,-1,4,7,0,10],ink);break
     case 'near':
       ring(0,0,8,color,1.8)
       mark(-13,0,-5,0);mark(5,0,13,0);mark(0,-13,0,-5);mark(0,5,0,13);dot(7,-7,3.2);break
     case 'up':
       for(let y of [-10,-2,6])mark(-8,y+5,0,y,8,y+5)
       break
     case 'needle':
       mark(-10,10,4,-6);ring(7,-8,3,color,2);mark(-11,3,3,3,8,8,12,4);break
     case 'streak':
       ring(0,-5.7,5,color,2.3);ring(0,5.7,6,color,2.3);break
     case 'star':
       star(0,0,13,color);star(0,0,7,ink);break
     case 'chief':
       fill(-12,-8,-5,-2,0,-11,5,-2,12,-8,9,6,-9,6);mark(-8,10,8,10);break
   }
   c.restore()
 }
 function achievements(){
   shade();head()
   const cols=slim?1:4,count=slim?8:16,w=slim?366:1100,x=cx-w/2,y=Y+98
   title('SPACEU    /    '+log.badges.length+' / 16',t('成就陈列室','Trophy room'),x,y,w)
   const off=slim?m.page*8:0
   medals.slice(off,off+count).forEach(([id,...v],j)=>{
     const on=log.badges.includes(id),ww=w/cols-10,xx=x+(j%cols)*w/cols,yy=y+89+Math.floor(j/cols)*(slim?63:114)
     rect(xx,yy,ww,slim?56:103,on?'#313131':'#222222',11,on?'#ffffff89':edge)
     const X=xx+32,Z=yy+(slim?28:50)
     badge(id,X,Z,on)
     txt(N(v),xx+63,yy+(slim?17:32),17,on?fg:soft,700,'left',ww-75)
     lines(N(v,2),xx+63,yy+(slim?38:61),ww-73,slim?12:13,on?soft:faint,17)
   })
   if(slim)btn('page',m.page?'1 – 8   ↑':'9 – 16   ↓',cx-89,y+592,178,44)
   else txt(t('总飞行次数  ','Attempts  ')+log.attempts+'      /      '+t('失利  ','Failures  ')+log.failures,x,y+578,16,soft)
 }
 function archive(){
   shade();head()
   const lvl=m.archive,run=log.runs[lvl],w=slim?364:727,x=cx-w/2,y=Y+89
   title('SPACEU    /    '+t('已获得 ','EARNED ')+passed(run)+' + '+(+!!run.date),t('我的证书','Certificates'),x,y,w)
   modesU.forEach((b,j)=>btn('folder'+j,N(b),x+j*(w+6)/3,y+87,(w-12)/3,43,j===lvl?'accent':'',14))
   for(let j=0;j<8;j++){
     const u=x+(slim?0:j%2*(w/2+7)),v=y+151+(slim?j*47:Math.floor(j/2)*85),ww=slim?w:w/2-7,h=slim?41:75,q=run.stages[j]
     rect(u,v,ww,h,'#0f0f10',8,edge);tag(two(j+1),u+15,v+h/2,q.stars?orange:faint)
     txt(N(courses[j]),u+51,v+h/2+1,16,q.stars?fg:faint,600,'left',ww-155)
     stars(u+ww-51,v+h/2,q.stars,9)
     if(q.stars)hit('card'+(j+1),N(courses[j]),u,v,ww,h)
   }
   const v=y+(slim?549:512)
   const award=flightChoice(log,L,lvl).award
   if(run.date)btn('card0',t('查看','View ')+award+'   ·   '+tally(run)+'/24 ★',x,v,w,57,'go',19)
   else txt(t('通过八关可获得'+award,'Clear all eight to earn the '+award),x,v+22,16,soft,600,'left',w)
 }
 // Animate only the preview. The clean screenshot is the original static image.
 function artworkFrame(x,y,w){
   if(!m.art)return
   const h=w*1.25
   c.drawImage(m.art,x,y,w,h)
   if(m.card||m.reducedMotion||age>=1.85)return
   const f=clamp((age-.22)/1.6)
   if(!f||f>=1)return
   const u=x+w*(f*2.05-.4),s=w*.23
   const gleam=grad(u-s,y,u+s,y+h*.15,'#ffffff00','#fffbe611','#ffffff44','#fff8ca12','#ffffff00')
   c.save()
   if(!m.perfect)c.globalAlpha=.48
   rect(x,y,w,h,gleam)
   c.restore()
   if(!m.perfect)return
   const [px,py]=[[.742,.082],[.5,.056],[.817,.045]][m.cardLevel]
   const intensity=Math.sin(PI*f)**4
   const xx=x+px*w,yy=y+py*h,r=w*.108*intensity
   path([xx-r*2,yy,xx-r*.09,yy-r*.06,xx,yy-r*.56,xx+r*.08,yy-r*.06,xx+r*2,yy,xx+r*.08,yy+r*.06,xx,yy+r*.56,xx-r*.09,yy+r*.06],'#fffdebce')
 }
 function graduation(step){
   const share=step.kind==='share',w=slim?Math.min(356,(H-342)*.8):Math.min((H-66)*.8,607)
   const bw=slim?354:395,x=slim?cx-w/2:cx-(w+bw+64)/2,y=slim?79:cy-w*.625
   if(m.art){
     const d=1-clamp(age/.42)
     artworkFrame(x,y+11*d*d,w)
   }
   const u=slim?cx-177:x+w+64,v=slim?y+w*1.25+22:cy-192
   const grade=step.grade+t('毕业证书',' DIPLOMA')
   if(slim)mid(m.perfect?step.grade+t(' · 满星',' · 24 ★'):grade,cx,46,15,step.color,700,W-263)
   else{
     tag(m.perfect?'SPACEU   /   24 ★':'SPACEU   /   08 OF 08',u,v,step.color,bw,13)
     txt(grade,u,v+52,33,fg,750,'left',bw-74)
   }
   btn('cardlang',m.cardLang==='en'?'中文':'EN',slim?W-M-63:u+bw-64,slim?23:v+29,64,44)
   const top=v+(slim?0:109)
   txt(t('署名','Pilot'),u,top+22,16,soft)
   hit('pilot',t('证书署名','Pilot name'),u+54,top,bw-54,45)
   const b=top+(slim?71:86)
   txt(step.tease,u,b,slim?16:18,fg,700,'left',bw)
   txt(step.detail,u,b+(slim?23:29),slim?14:16,step.color,600,'left',bw)
   const by=b+(slim?43:58),bh=slim?52:57
   btn('challenge',step.label,u,by,bw,bh,'go',slim?17:19)
   const row=by+bh+(slim?11:16),g=8,sz=slim?14:15
   const actions=screenshots?(share?[]:[['save',t('截屏分享','View to share'),.38]]):
     share?[['save',t('保存图片','Save PNG'),.38]]:[['save',t('保存图片','Save PNG'),.38],['share',t('分享','Share'),.36]]
   if(screenshots||share)actions.push(['archiveCard',t('我的证书','Certificates'),screenshots&&share?.5:.36])
   actions.push(['home',t('首页','Home'),screenshots&&share?.5:.26])
   let xx=u
   for(const [id,name,ratio] of actions){
     const ww=(bw-(actions.length-1)*g)*ratio
     btn(id,name,xx,row,ww,46,'',sz);xx+=ww+g
   }
 }
 function certificate(){
   shade();back()
   const step=m.card===0&&challenge(log,L,m.cardLevel)
   if(step){graduation(step);return}
   const w=slim?Math.min(361,(H-296)*.8):Math.min((H-57)*.8,622),x=slim?cx-w/2:cx-(w+416)/2,y=slim?82:cy-w*.625
   if(m.art){
     c.save()
     const d=1-clamp(age/.38)
     c.translate(x+w/2,y+w*.625+18*d*d);c.scale(1-.027*d,1-.027*d)
     c.drawImage(m.art,-w/2,-w*.625,w,w*1.25)
     c.restore()
   }
   const u=slim?x:x+w+51,v=slim?y+w*1.25+22:cy-173,bw=slim?w:353
   if(!slim)title('SPACEU     /     '+t('飞行档案','ARCHIVE'),m.card?t('任务认证','Flight certificate'):t('毕业证书','Diploma'),u,v-36,bw)
   const yy=v+(slim?0:85)
   txt(t('署名','Pilot'),u,yy+21,16,soft)
   hit('pilot',t('证书署名','Pilot name'),u+55,yy,bw-55,44)
   btn('cardlang',m.cardLang==='en'?'中文':'EN',slim?W-M-72:u,slim?23:yy+58,slim?72:94,44)
   btn('save',screenshots?t('全屏查看，截屏保存','View for screenshot'):t('保存图片','Save PNG'),u,yy+(slim?57:120),bw,53,'go',18)
   btn(screenshots?'archiveCard':'share',screenshots?t('我的证书','Certificates'):t('分享','Share'),u,yy+(slim?121:186),bw/2-5,45)
   btn('home',t('返回首页','Home'),u+bw/2+5,yy+(slim?121:186),bw/2-5,45)
 }
 function tour(){
   rect(0,0,W,slim?172:132,grad(0,0,0,slim?172:132,'#000c','#0006','#0000'));back()
   btn('photo',screenshots?t('隐藏界面','Hide HUD'):t('拍照','Snapshot'),W-M-111,24,111,42)
   const w=slim?365:1055,h=slim?3:9,by=H-(slim?174:75)
   rect(0,by-50,W,H-by+50,grad(0,by-50,0,H,'#09152500','#08172c1a','#06132337'))
   views.forEach((b,i)=>{
     const focus=i>=9,bar=focus?(slim?365:453):w,col=focus?3:h,u=(focus?i-9:i)
     const xx=cx-bar/2+(bar+7)/col*(u%col),yy=focus?(slim?79:24):by+50*Math.floor(i/h)
     const text=(focus?'':(i+1)+'  ')+N(b)
     const ww=(bar+7)/col-7
     if(focus)btn('tour'+i,text,xx,yy,ww,42,m.preset===i?'light':'',slim?14:15)
     else{
       if(m.preset===i)rect(xx+7,yy+41,ww-14,2,fg)
       mid(text,xx+ww/2,yy+22,slim?14:15,m.preset===i?fg:soft,620,ww-7)
       hit('tour'+i,text,xx,yy,ww,42)
     }
   })
   if(m.preset===3){
     const name=m.inspection.upper?t('看助推器 · 33 台','Booster · 33'):t('看星舰 · 6 台','Ship · 6')
     btn('powerplant',name,cx-87,by-55,174,42,'',15)
   }
   if(m.preset===2){
     const name=m.inspection.deflect?t('栅格舵回中','Centre fins'):t('演示栅格舵偏转','Deflect grid fins')
     btn('deflect',name,cx-87,by-55,174,42,m.inspection.deflect?'light':'',15)
   }
   if(m.preset===11){
     const {cam,hold,t}=m.inspection,num=countAt(t),width=slim?365:541,top=by-62,left=cx-width/2
     rect(left,top,width,48,'#09172cab')
     txt('V3  '+two(num)+' / 24',left+10,top+24,slim?14:17,fg,550,'left',slim?96:174,true)
     const cols=slim?80:115
     ;[['cycle',pair(L,'机位 ','Cam ')+(cam+1)],['freeze',hold?pair(L,'播放','Play'):pair(L,'暂停','Pause')],['startOver',pair(L,'重播','Restart')]].forEach(([id,label],i)=>btn(id,label,left+width-3-(3-i)*cols,top+3,cols-4,42,'',14))
     rect(left,top+48,width,2,'#ffffff38');rect(left,top+48,width*clamp(t/duration),2,fg)
   }
 }
 function help(){
   shade();head()
   const w=slim?365:770,x=cx-w/2,y=Y+95
   title('SPACEU    /    '+t('手动接管','MANUAL OVERRIDE'),t('飞行指南','Field manual'),x,y,w)
   const notes=[
     [t('01   八次接管','01   Eight handoffs'),t('从升空飞到星舰回收。每关一星就能继续，另两星看精度和操作。每档难度独立保存。','Fly from launch to ship catch. One star opens the next flight. Earn extras for precision and technique. Each difficulty saves separately.')],
     [t('02   瞄准绿圈','02   Aim for green'),m.touch?t('按住左下方任意位置，轻推微调。右侧滑动调推力，松手回中。动作键亮起时点按。','Drag from the lower left to steer. Slide on the right for thrust. Release to center. Tap the action when it lights up.'):t('方向用 A / D、W / S，推力用 ↑ / ↓，空格触发动作。点按微调，提前松手。','Steer with A / D and W / S. Use ↑ / ↓ for thrust and Space for actions. Tap gently and release early.')],
     [t('03   随时复盘','03   Replay and practice'),m.touch?t('右上角切换机位或暂停，可在暂停页开关音效。演示和回退练习都不计分。','Tap the camera to switch views. Pause to toggle sound. Demos and rewind practice are unranked.'):t('C 换视角，P 暂停，M 切换音效，R 重飞，V 观景。演示显示操作过程，回退可练习最后几秒，两者都不计分。','C changes view, P pauses, M toggles sound, R retries, V explores. Watch demo inputs or rewind to practice. Both are unranked.')],
    screenshots?[t('04   游戏说明','04   About'),t('独立制作的虚拟飞行挑战。T+ 按第 16 飞时间表压缩。轨迹与速度为游戏模拟。通过平台保存进度，证书署名仅本次有效。','Unofficial arcade flight game. T+ follows a compressed Flight 16 timeline. Flight data is simulated. The platform saves progress. Signatures last for this session.')]:[t('04   游戏说明','04   About'),t('独立制作的虚拟飞行挑战。T+ 按第 16 飞时间表压缩。轨迹与速度为游戏模拟。进度和证书署名只保存在本机浏览器。','Unofficial arcade flight game. T+ follows a compressed Flight 16 timeline. Flight data is simulated. Progress and pilot name stay in this browser.')]
   ]
   notes.forEach(([k,s],j)=>{const yy=y+102+j*(slim?116:99);txt(k,x,yy,18,fg,700);lines(s,x,yy+33,w,slim?15:17,soft,slim?21:24)})
   tag('NOAA  /  USGS  /  NASA  /  THREE.JS',x,y+(slim?574:530),faint,w)
   btn('credits',t('素材署名与许可','Credits and licenses'),x,y+(slim?599:548),w,43,'',14)
 }
 c.lineJoin='round';c.lineCap='round'
 if(m.clean){
   if(p==='card'&&m.art){
     rect(0,0,W,H,ink)
     const w=Math.min(W,H*.8)
     c.drawImage(m.art,cx-w/2,cy-w*.625,w,w*1.25)
   }
   c.restore()
   return []
 }
 const screens={home,map:board,brief:board,play:hud,demo:hud,replay:hud,post:hud,pause,result,medals:achievements,archive,card:certificate,help,explore:tour}
 const choose=p==='difficulty'||m.launchChoice||m.switching
 if(choose)chooseFlight({c,m,W,H,slim,txt,mid,rect,grad,path,star,hit,ring,arrow,wordmark,t})
 else if(!(m.touch&&!slim&&port.height<560&&deck({c,W,H,m,txt,mid,tag,btn,hit,rect,grad,arrow,ring,star,stars,cover,wordmark,sound,lines,t,N,badge,artworkFrame})))screens[p]()
 if(m.tutorial&&p==='play'&&!choose)flightSchool()
 else if(m.flash||m.storage===false&&p==='home'){
   const label=m.flash||t('存储不可用，进度仅本次有效','Storage blocked. Progress is temporary.')
   const w=Math.min(W-24,Math.max(220,label.length*(en?9:16)+38))
   rect(cx-w/2,76,w,43,'#111111fa',11,'#ffffff65');mid(label,cx,98,15,fg,650,w-18)
 }
 c.restore()
 return buttons
}

import {screenshots} from './platform.js'
import {courses,modesU,medals,mishaps,views,tally,two,unlocked,passed,challenge,afterWin,flightChoice,graduationStep} from './career.js'
import {guide,brief,debrief} from './missions.js'
import {countAt,duration,total} from './payload.js'

// Compact landscape artboard. Draw and hit-test in the same safe-area coordinates.
const white='#fff',silver='#d6dce3',muted='#b4bbc2',line='#ffffff46',green='#86f5cf'
const handled=new Set(['home','map','brief','result','help','explore','medals','archive','card'])
export function deck({c,W,H,m,txt,mid,tag,btn,hit,rect,grad,arrow,ring,star,stars,cover,wordmark,sound,lines,t,N,badge,artworkFrame}){
 const {screen,log,level,stage:n,lang,age}=m
 if(!handled.has(screen))return false
 const r=log.runs[level],a=n-1,course=courses[a],mode=N(modesU[level]),en=lang==='en'
 const X=W/2,Y=(H-710)/2,w=Math.min(1460,W-96),x=X-w/2,end=x+w,half=w/2
 const dark=(left='#02060ae6',right='#03070ebd')=>rect(0,0,W,H,grad(0,0,W,H,left,right))
 const left=(s,u,v,z=25,color=white,max=w,weight=600)=>txt(s,u,v,z,color,weight,'left',max)
 const right=(s,u,v,z=23,color=silver,max=half)=>txt(s,u,v,z,color,550,'right',max)
 const back=(u=x)=>{
   const label=t('返回','Back')
   arrow(u+14,55,white,-1);left(label,u+42,55)
   hit('back',label,u-10,8,156,94)
 }
 function langSwitch(){
   mid('中',end-97,55,26,en?muted:white,600)
   rect(end-62,42,1.5,26,line);mid('EN',end-23,55,24,en?white:muted,600)
   rect(end-(en?40:112),78,32,2,white)
   hit('lang',t('切换到英文','Switch to Chinese'),end-130,8,144,94)
 }
 const header=(title)=>{
   back();langSwitch()
   txt(title,X,55,31,white,650,'center',w-380,false,1.25)
   rect(x,107,w,1,line)
 }
 function home(){
   const M=Math.max(44,x),L=M+12
   rect(0,0,W,H,grad(0,0,W*.77,0,'#0009','#0004','#0000'))
   rect(0,0,W,196,grad(0,0,0,196,'#000c','#0006','#0000'))
   rect(0,H*.37,W,H*.63,grad(0,H*.37,0,H,'#0000','#0005','#000c'))
   wordmark(M,47,1.17)
   const nav=[['explore',t('自由视角','EXPLORE')],['medals',t('成就','AWARDS')],['archive',t('我的证书','CERTIFICATES')],['help',t('飞行指南','FLIGHT GUIDE')]]
   const start=M+234,soundX=end-140-(m.full?98:0)-102,space=soundX-start
   let pos=start
   nav.forEach(([id,label],i)=>{
     const width=space*[.23,.19,.30,.28][i]
     mid(label,pos+width/2,55,23,white,600,width-20)
     hit(id,label,pos,8,width,94);pos+=width
   })
   sound(soundX,6,98,98)
   if(m.full){
     const u=end-188
     for(const dx of [-1,1])for(const dy of [-1,1]){
       rect(u+(dx<0?-18:4),55+dy*14-1.5,14,3,white)
       rect(u+dx*16-1.5,55+(dy<0?-15:4),3,11,white)
     }
     hit('full',t('全屏','Full screen'),u-46,8,92,94)
   }
   langSwitch()
   const y=H-471,has=log.attempts>0
   tag('DEC 21–22, 2026    /    STARBASE, TX',L,y,silver,670,20)
   for(const [i,s] of ['STARSHIP','FLIGHT 16'].entries())txt(s,L-4,y+76+i*90,96,white,800,'left',600,false,-2.4)
   const step=challenge(log,lang),v=y+318
   let u=L+279
   if(step){
     left(step.kind==='promote'?step.tease:step.grade+t('毕业证  ·  ',' DIPLOMA  /  ')+step.detail,L,y+253,27,step.color,w-32,650)
     btn('challenge',step.label,L,v,435,94,'go',27)
     btn('start',t('飞行计划','FLIGHT PLAN'),L+453,v,213,94,'',25)
     u=L+680
   }else{
     left(t('SpaceX 能做到。','SpaceX can.'),L,y+253,31,white,248,500)
     left('Can U?',L+(en?195:233),y+253,31,white,166,750)
     const action=has?t('继续飞行','RESUME'):t('选择难度','DIFFICULTY')
     rect(L,v,265,92,'#0004',2,white,1.8)
     left(action,L+26,v+46,28,white,190,650);arrow(L+230,v+46)
     hit('start',action,L,v,265,92)
   }
   function film(id,label,u,b){
     const cx=u+34,cy=v+46
     ring(cx,cy,19,white,1.8)
     c.beginPath();c.moveTo(cx-4,cy-8);c.lineTo(cx+7,cy);c.lineTo(cx-4,cy+8);c.closePath();c.fillStyle=white;c.fill()
     left(label,u+68,cy,24,white,b-75)
     hit(id,label,u,v,b,92)
   }
   const b=en?235:175
   film('separation',t('热分离','HOT STAGING'),u,b)
   film('payload',t('星链部署','STARLINK'),u+b,212)
   if(!step)right(has?mode+'    /    '+passed(r)+' / 8      '+tally(r)+' ★':t('8 个任务     /     24 颗星','8 MISSIONS    /    24 STARS'),end,H-106,21,white,w-780)
 }
 function board(archive){
   const lvl=archive?m.archive:level,run=log.runs[lvl]
   if(!archive)cover(a,0,0,W,H)
   dark('#03080de8','#03080daa')
   header(archive?t('我的证书','CERTIFICATES'):t('飞行计划','FLIGHT PLAN'))
   const y=Y+123
   if(archive){
     modesU.forEach((b,j)=>btn('folder'+j,N(b),x+j*(w+12)/3,y,(w-24)/3,85,j===lvl?'light':'',24))
   }else{
     btn('difficulty',mode+'   ↗',x,y,335,85,'',25)
     right(passed(run)+' / 8   '+t('已通过','cleared')+'      '+tally(run)+' / 24 ★',end,y+43,24,white)
   }
   const col=half-18
   courses.forEach((b,i)=>{
     const u=x+(i<4?0:half+18),v=y+98+i%4*90,g=run.stages[i],free=archive?g.stars>0:unlocked(run,i+1),on=!archive&&i===a
     if(on)rect(u,v,col,90,'#ffffff20')
     rect(u,v+89,col,1,on?white:line)
     tag(two(i+1),u+15,v+46,free?white:muted,47,23)
     left(N(b),u+69,v+30,27,free?white:muted,col-185,700)
     left(N(b,2),u+69,v+64,21,free?silver:muted,col-185,500)
     if(free){
       stars(u+col-63,v+46,g.stars,13)
       hit((archive?'card':'stage')+(i+1),N(b),u,v,col,88)
     }else{
       ring(u+col-60,v+43,9,muted,2.5,Math.PI,Math.PI*2);rect(u+col-72,v+42,24,17,muted,2)
     }
   })
   const v=y+476
   const award=flightChoice(log,lang,lvl).award
   if(run.date)btn(archive?'card0':'graduate',t('查看','View ')+award+(archive?'   ·   '+tally(run)+'/24 ★':''),x,v,archive?w:345,89,archive?'go':'',25)
   else left(archive?t('通过八关可获得'+award,'Clear all eight to earn the '+award):t('点选关卡查看简报','Tap a mission for its briefing'),x,v+44,23,silver,archive?w:half-60)
   if(!archive){
     btn('demo',t('看演示','Demo'),end-508,v,170,89,'',24)
     btn('launch',t('接管飞行','Take control')+'   '+two(n),end-322,v,322,89,'go',27)
   }
 }
 function briefing(){
   cover(a,0,0,W,H);dark('#020509ec','#02050991')
   header(two(n)+'   /   '+N(course,2).toUpperCase())
   const y=Y+179,b=brief(n,level,lang),record=r.stages[a],col=half-42
   left(N(course),x,y,50,white,col,750)
   lines(b.goal,x,y+83,col,26,white,37)
   const u=X+15
   left(t('三星目标','Star objectives'),u,y,31,white,260)
   if(record.stars)right(t('最高 ','Best ')+record.score+' / 100',end,y,23,silver,half-305)
   b.objectives.forEach((s,j)=>{
     const q=y+74+j*50
     star(u+15,q,15,record.checks[j]?green:silver)
     left(s,u+52,q,25,white,half-80)
   })
   rect(x,y+220,w,1,line)
   const names={AD:t('左右拖动','Drag ↔'),WS:t('上下拖动','Drag ↕'),'↑↓':t('右侧滑条','Slider'),SPACE:t('动作键','Action')}
   b.controls.forEach(([key,desc],j)=>{
     const xx=j%2?u:x,v=y+271+Math.floor(j/2)*63
     rect(xx,v-25,146,50,'#ffffff18',2,line);mid(names[key],xx+73,v,22,white,650,137)
     left(desc,xx+169,v,24,white,half-210)
   })
   const bonus=n>1&&r.stages[a-1].score>0
   left(bonus?t('上关 '+r.stages[a-1].score+' 分，已获得额外飞行余量。','Flight margin increased by your last score.'):t('一星解锁下关，演示不计分。','One star unlocks the next flight. Demos are unranked.'),x,y+442,22,bonus?green:silver,half-25)
   btn('demo',t('看演示','Watch demo'),u,y+394,215,94,'',25)
   btn('launch',t('接管飞行','Take control'),u+232,y+394,half-247,94,'go',28)
 }
 function result(){
   const {s,practice,outcome}=m,g=guide(s,lang),win=s.done==='win',why=mishaps[s.done]||mishaps.out,step=graduationStep(m)
   dark('#01060ce6','#02050b77')
   const y=Y+82,col=half-42,u=X+28
   tag((practice?t('练习记录','PRACTICE'):t('飞行记录','FLIGHT LOG'))+'    /    '+two(n)+'    '+N(course,2),x,y,silver,half,22)
   left(step?mode+t('  ·  毕业！','  /  CLEARED'):win?(n===8?t('两级回收成功','Both stages home'):t('任务完成','Mission clear')):N(why),x,y+86,57,step?step.color:white,col,780)
   left(win?N(course,4):N(why,2),x,y+158,25,silver,col)
   if(win){
     for(let j=0;j<3;j++){
       const z=Math.min(1,Math.max(0,(age-.15*j)/.26))
       star(x+32+j*79,y+253,31*(1+.29*Math.sin(Math.PI*z)),s.stars>j&&z>0?white:'#62707c')
     }
     right(s.score+' / 100',x+col,y+254,38,white,col-235)
     const stats=debrief(s)
     brief(n,level,lang).objectives.forEach((str,i)=>{
       const v=y+350+i*61,on=[true,s.precise,s.efficient][i]
       ring(x+11,v,8,on?green:muted,on?0:1.6)
       left(str,x+40,v,25,on?white:muted,col-185)
       right(stats[i],x+col,v,24,on?green:silver,135)
     })
   }else{
     lines(g.reason,x,y+245,col,26,white,37)
     g.metrics.forEach(([key,value],j)=>{
       const xx=x+j*col/3
       left(key,xx,y+411,22,muted,col/3-10)
       left(value,xx,y+465,31,white,col/3-10,650)
     })
   }
   const good=win&&!practice,b=half-28
   const names=outcome.newBadges.map(id=>N(medals.find(row=>row[0]===id),1))
   const msg=practice?t('练习不计分，重新挑战可获得星级。','Practice only. Retry the full mission to earn stars.'):
     names.length?t('解锁  ','Earned  ')+names.join('  ·  '):win?g.reason:r.losses>=5?t('飞控建议，看看演示。','Flight control recommends a demo.'):t('本关第 ','Attempt ')+r.stages[a].tries+t(' 次尝试','')
   left(msg,x,y+565,23,names.length?green:silver,step?col:w)
   if(step){
     btn('next',step.claim,u,y,b,94,'accent',28)
     left(step.tease,u,y+153,31,white,b,700)
     left(step.detail,u,y+199,25,step.color,b)
     btn('challenge',step.label,u,y+238,b,96,'go',30)
   }else btn(good?'next':'retry',good?afterWin(m).label:practice?t('正式挑战','Fly for real'):t('刚才不算','One more try'),u,y+133,b,103,'go',32)
   const opts=good?[['cert',t('本关认证','Certificate')],['retry',t('再飞一次','Retry')]]:[['rewind',t('回退练习','Rewind')],['demo',t('看演示','Demo')]]
   opts.push(['replay',t('慢放复盘','Replay')],['map',t('飞行计划','Flight plan')])
   opts.forEach(([id,label],j)=>btn(id,label,u+j%2*(b/2+8),y+(step?354:256)+112*Math.floor(j/2),b/2-8,96,'',26))
 }
 function tour(){
   const top=12,v=H-101,b=Math.min(803,w-390)
   rect(0,0,W,187,grad(0,0,0,187,'#000b','#0007','#0000'))
   rect(0,H-184,W,184,grad(0,H-184,0,H,'#0000','#09192a17','#06162d35'))
   back();btn('photo',screenshots?t('隐藏界面','Hide HUD'):t('拍照','Snapshot'),end-168,top,168,85,'',23)
   views.forEach((info,i)=>{
     const focus=i>=9,bar=focus?b:w,col=focus?3:9,step=bar/col,start=X-bar/2
     const label=N(info),xx=start+step*(focus?i-9:i),yy=focus?top:v
     if(focus)rect(xx,yy,step,85,'#02060a72')
     if(i===m.preset)rect(xx+5,yy+82,step-10,3,white)
     mid(label,xx+step/2,yy+42,focus?25:23,i===m.preset?white:silver,600,step-9)
     hit('tour'+i,label,xx,yy,step,85)
   })
   const info=m.inspection
   if(m.preset===3)btn('powerplant',info.upper?t('看助推器 · 33 台','Booster · 33'):t('看星舰 · 6 台','Ship · 6'),end-285,v-102,285,85,'',23)
   if(m.preset===2)btn('deflect',info.deflect?t('栅格舵回中','Centre fins'):t('演示栅格舵偏转','Deflect grid fins'),end-285,v-102,285,85,info.deflect?'light':'',24)
   if(m.preset===11){
     const width=660,u=end-width,y=v-103
     rect(u,y,width,86,'#0b1a2ca9')
     tag('V3  '+two(countAt(info.t))+' / '+total,u+18,y+43,white,173,23)
     const buttons=[['cycle',t('机位 ','Cam ')+(info.cam+1)],['freeze',info.hold?t('播放','Play'):t('暂停','Pause')],['startOver',t('重播','Restart')]]
     buttons.forEach(([id,label],i)=>btn(id,label,u+201+i*153,y,151,86,'',23))
     rect(u,y+86,width,3,line);rect(u,y+86,width*Math.min(1,info.t/duration),3,white)
   }
 }
 function card(){
   dark()
   const cw=Math.min(546,(H-40)*.8),u=X+92,b=Math.min(663,end-u),v=H/2-252
   const bx=Math.max(47,u-cw-124)
   ring(bx,63,34,line,1.75)
   c.save();c.translate(bx,63);c.scale(1.55,1.55);arrow(0,0,white,-1);c.restore()
   hit('back',t('返回','Back'),bx-45,17,90,92)
   artworkFrame(u-cw-64,H/2-cw*.625,cw)
   const step=m.card===0&&challenge(log,lang,m.cardLevel)
   if(step){
     const y=H/2-269,share=step.kind==='share'
     tag(m.perfect?'SPACEU   /   24 ★':'SPACEU   /   08 OF 08',u,y,step.color,b-112,21)
     left(step.grade+t('毕业证书',' DIPLOMA'),u,y+62,43,white,b-110,750)
     btn('cardlang',m.cardLang==='en'?'中文':'EN',u+b-96,y-10,96,93,'',25)
     left(t('署名','Pilot'),u,y+162,26,silver,80)
     hit('pilot',t('证书署名','Pilot name'),u+83,y+117,b-83,91)
     left(step.tease,u,y+269,31,white,b,700)
     left(step.detail,u,y+314,26,step.color,b,600)
     btn('challenge',step.label,u,y+354,b,95,'go',31)
     const gap=12,small=screenshots&&share?(b-gap)/2:(b-2*gap)*.38
     let leftX=u
     if(!screenshots||!share){btn('save',screenshots?t('截屏分享','View to share'):t('保存图片','Save PNG'),u,y+465,small,91,'',23);leftX+=small+gap}
     btn(screenshots||share?'archiveCard':'share',screenshots||share?t('我的证书','Certificates'):t('分享','Share'),leftX,y+465,small,91,'',23)
     const hx=leftX+small+gap
     btn('home',t('首页','Home'),hx,y+465,u+b-hx,91,'',23)
     return
   }
   tag('SPACEU   /   '+t('飞行档案','ARCHIVE'),u,v,silver,b,21)
   left(m.card?t('任务认证','Flight certificate'):t('毕业证书','Diploma'),u,v+70,47,white,b,750)
   left(t('署名','Pilot'),u,v+182,24,silver,81)
   hit('pilot',t('证书署名','Pilot name'),u+90,v+140,b-90,84)
   btn('cardlang',m.cardLang==='en'?'中文':'EN',u,v+251,110,87,'',24)
   btn('save',screenshots?t('全屏查看，截屏保存','View for screenshot'):t('保存图片','Save PNG'),u+125,v+251,b-125,87,'go',26)
   btn(screenshots?'archiveCard':'share',screenshots?t('我的证书','Certificates'):t('分享','Share'),u,v+355,b/2-8,87,'',25)
   btn('home',t('返回首页','Home'),u+b/2+8,v+355,b/2-8,87,'',25)
 }
 function trophy(){
   dark();header(t('成就陈列室','TROPHY ROOM'))
   const offset=m.page*8
   medals.slice(offset,offset+8).forEach(([id,...info],j)=>{
     const on=log.badges.includes(id),u=x+j%2*(half+15),v=Y+134+Math.floor(j/2)*108,b=half-15
     rect(u,v+104,b,1,line)
     c.save();c.translate(u+41,v+50);c.scale(1.42,1.42);badge(id,0,0,on);c.restore()
     left(N(info),u+98,v+32,27,on?white:silver,b-105,700)
     left(N(info,2),u+98,v+71,23,on?silver:muted,b-105,500)
   })
   left(log.badges.length+' / 16     ·     '+t('总飞行次数  ','Attempts  ')+log.attempts+'    /    '+t('失利  ','Failures  ')+log.failures,x,Y+630,24,silver,w-310)
   btn('page',m.page?'←   1 – 8':'9 – 16   →',end-238,Y+587,238,86,'',25)
 }
 function manual(){
   dark();header(t('飞行指南','FIELD MANUAL'))
   const notes=[
    [t('左手控制方向','Steer on the left'),t('按住左侧再拖动，摇杆从落指处出现。轻推微调，提前松手消除惯性。','Touch the left control area and drag to steer. Move gently for fine adjustments and release early.')],
    [t('右手控制推力与动作','Throttle and actions'),t('上下滑动右侧滑条，松手回中。按提示点火、分离或部署。不同难度显示相应控件。','Slide up or down on the right, then release to center. Tap on cue to ignite, separate or deploy. Controls vary by difficulty.')],
    [t('目标与复盘','Scoring and replays'),t('每关一星就能继续，另两星看精度和操作。难度独立存档。演示和回退练习不计分。暂停可开关音效。','One star to advance, two more for precision and technique. Each mode saves separately. Demos and practice are unranked. Pause to toggle sound.')],
    screenshots?[t('关于 SpaceU','About SpaceU'),t('独立制作的虚拟飞行游戏。T+ 按第 16 飞时间表压缩。轨迹与速度为游戏模拟，通过平台保存进度，证书署名仅本次有效。','Independent game with simulated flight data and a compressed Flight 16 timeline. The platform saves progress. Signatures last for this session.')]:[t('关于 SpaceU','About SpaceU'),t('独立制作的虚拟飞行游戏。T+ 按第 16 飞时间表压缩。轨迹与速度为游戏模拟，进度只保存在本机浏览器。','Independent game with simulated flight data and a compressed Flight 16 timeline. Progress and pilot name stay in this browser.')]
   ]
   notes.forEach(([label,s],i)=>{
     const u=x+i%2*(half+28),v=Y+165+Math.floor(i/2)*221
     tag(two(i+1),u,v,silver,52,22)
     left(label,u+60,v,30,white,half-115,700)
     lines(s,u,v+54,half-48,23,silver,31)
   })
   btn('credits',t('素材署名与许可','Credits and licenses'),x,Y+601,w,87,'',21)
 }
 switch(screen){
   case 'home':home();break
   case 'map':case 'archive':board(screen==='archive');break
   case 'brief':briefing();break
   case 'result':result();break
   case 'explore':tour();break
   case 'help':manual();break
   case 'medals':if(!badge)return false;trophy();break
   case 'card':card();break
 }
 return true
}

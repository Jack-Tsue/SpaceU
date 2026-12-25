import {flightChoice,passed,tally,challenge} from './career.js'

// Flight patches use one, two and three distinct silhouettes. They also
// identify the ranks without requiring a player to distinguish the metals.
export function patch({c,path,ring,star,grad},i,x,y,k){
 c.save();c.translate(x,y);c.scale(k,k)
 const light=['#f2fbff','#fff6c8','#ffebba'][i],dark=['#12293e','#092140','#16120e'][i]
 const metal=grad(-29,-30,28,27,...[
   ['#7399b7','#e1f6ff','#a6cced','#f7fcff'],
   ['#ffb444','#fff3bb','#df9835','#ffde80'],
   ['#d08434','#fff1c1','#bb7728','#ffdc82']
 ][i])
 if(!i){
   ring(0,0,27,dark);ring(0,0,26,metal,2);ring(0,0,22,light+'65',.9)
   path([-17,14,0,-21,15,15,0,6],metal)
   path([0,-16,0,3,12,12],dark)
   c.beginPath();c.ellipse(0,2,34,8,-.44,.15,4.15);c.strokeStyle=light;c.lineWidth=1.8;c.stroke()
   star(13,-15,4,light)
 }else if(i===1){
   for(const d of [-1,1]){
     c.save();c.scale(d,1)
     for(let j=0;j<4;j++){
       const a=8*j-12,b=39-6*j
       path([9,a,b,a,b-6,a+6,10,a+6],metal)
     }
     c.restore()
   }
   ring(0,0,17,dark);ring(0,0,16,metal,2.5);star(0,0,12,light)
   for(const d of [-1,1])star(d*6,23,4,metal)
 }else{
   path([0,-33,26,-17,26,14,0,34,-26,14,-26,-17],metal)
   path([0,-30,23,-15,23,13,0,30,-23,13,-23,-15],dark)
   for(const d of [-1,1])path([d*4,6,d*20,-8,d*20,1,d*4,16],metal)
   path([0,-24,3,-8,11,-6,3,-2,0,18,-3,-2,-11,-6,-3,-8],light)
   for(const d of [-1,0,1])star(d*8,23-Math.abs(d)*5,3.4,light)
 }
 c.restore()
}

export function chooseFlight(ui){
 const {c,m,W,H,slim,txt,mid,rect,grad,hit,ring,arrow,wordmark,t}=ui
 const {log,lang,launchChoice:launch,switching}=m
 const short=m.touch&&!slim&&m.port?.height<560
 const w=slim?Math.min(426,W-36):Math.min(short?1650:1194,W-98)
 const x=(W-w)/2,end=x+w,center=W/2
 const gap=slim?11:22,b=slim?w:(w-2*gap)/3,h=slim?110:short?305:277
 const top=H-(slim?3*h+2*gap+61:h+(short?94:110))
 const lesson=launch&&m.tutorial
 const titleY=top-(slim?lesson?131:82:short?97:84)
 const step=challenge(log,lang)
 const defaultLevel=log.level
 const lean=slim||short
 const grade=t('选择难度','Choose difficulty')
 rect(0,0,W,H,grad(0,0,0,H,'#020e1e9c','#030b170e','#041120ab','#040b14ee','#030a12'))
 rect(0,titleY-110,W,H-titleY+110,grad(0,titleY-110,0,top+30,'#00091200','#0510215e','#05101ad4'))
 if(!launch){
   const back=m.chooseFrom==='home'&&!switching?t('首页','Home'):t('返回','Back')
   const z=short?25:15,v=short?56:36
   arrow(x+11,v,'#fff',-1)
   txt(back,x+34,v,z,'#fff',600,'left',short?119:76)
   hit('back',back,x-5,7,short?162:106,short?96:56)
   wordmark(center-(short?82:56),v-(short?8:5),short?1:.69)
   const label=lang==='zh'?'EN':'中文'
   mid(label,end-(short?49:26),v,z,'#fff',650)
   hit('lang',label,end-(short?106:62),7,short?106:62,short?96:56)
 }else{
   const v=short?54:32
   wordmark(x,v-6,short?1.14:.76)
   txt('FLIGHT 16',end,v,short?25:14,'#fff',600,'right',184,true,1.8)
 }
 const accent='#a7e8d9'
 txt(grade,x,titleY,slim?33:short?51:49,'#fff',750,'left',slim?w*.74:w*.48)
 if(lesson){
   // Keep the teaching cue on the same surface as the actual start buttons.
   const a=slim?x+27:end-(short?590:482),v=slim?titleY+68:titleY,k=slim?1:short?1.58:1.34
   c.save();c.translate(a,v);c.scale(k,k)
   ring(0,0,26,'#06152dda');ring(0,0,26,'#d0e9ffae',1)
   for(let j=0;j<24;j++){c.rotate(Math.PI/12);rect(-.5,21,1,j%6?2:5,'#f0f7ffa3')}
   ring(0,0,9,'#87ffcb33');ring(0,0,9,'#83ffcb',1.8)
   const u=m.age%2.7,offset=(m.age%5.4<2.7?1:-1)*16*Math.max(0,Math.min(1,1.85-u))
   ring(offset,0,4,'#fff')
   c.restore()
   const dx=slim?69:short?69:58,limit=end-a-dx
   txt(t('让小白点留在绿圈里','Keep the white dot in the green ring'),a+dx,v-12*k,16*k,'#fff',650,'left',limit)
   txt(m.touch?t('白点偏右就点左侧，偏左就点右侧','Tap left for right drift, right for left drift'):t('白点偏右按 A，偏左按 D','Drifting right? Press A. Left? Press D.'),a+dx,v+13*k,14.6*k,'#dbebf8',500,'left',limit)
 }else{
   const hint=launch?t('点击即飞','TAP TO FLY'):switching?t('切换难度将退出本次飞行','Switching ends this flight'):t('八关毕业','8 MISSIONS')
   txt(hint,end,titleY+4,slim?14:short?24:16,'#eff7fe',600,'right',slim?w*.44:w*.49)
 }
 for(let i=0;i<3;i++){
   const r=log.runs[i],f=flightChoice(log,lang,i),on=defaultLevel===i,done=passed(r),last=r.stats.attempts
   const u=slim?x:x+i*(b+gap),v=slim?top+i*(h+gap):top
   const color=f.color,primary=step?.kind==='promote'&&step.level===i&&!r.date
   const pin=primary?t('推荐进阶','NEXT'):!log.attempts&&!i?t('新手推荐','START HERE'):on&&last?t('上次飞行','LAST FLOWN'):''
   const action=switching&&m.level===i?t('继续飞行','Resume'):launch?f.status:last?done+'/8   '+tally(r)+' ★':t('选此难度','Select')
   rect(u,v,b,h,grad(u,v,u+b,v+h,...[
     ['#214362f7','#122c48fc','#0b1d30fa'],['#1c304bfa','#101f37fc','#091524fc'],['#2e241bfa','#161514fc','#0b0e13fc']
   ][i]),2,color+(on?'b5':'5c'),on?1.65:1)
   rect(u,v,slim?4:b,slim?h:4,grad(u,v,u+b,v+h,color+'ed',color+'36'))
   if(slim){
     patch(ui,i,u+44,v+54,.91)
     const left=u+88,row=b-104
     txt(f.rank+'  /  '+f.award,left,v+23,12.7,color,650,'left',row-(pin?86:0),false,.5)
     if(pin)txt(pin,u+b-16,v+23,12.5,primary||!last?accent:'#edf4fc',600,'right',82)
     txt(f.mode,left,v+53,21.6,'#fff',750,'left',row-89)
     txt(action,u+b-42,v+54,14,color,640,'right',76)
     arrow(u+b-23,v+53,color)
     txt(f.controls,left,v+85,15,'#d3e2f0',500,'left',row)
   }else{
     const d=25,z=short?1.36:1
     patch(ui,i,u+d+34,v+56,1.06)
     txt(f.rank+'   /   '+f.award,u+d+89,v+54,17.5*z,color,640,'left',b-2*d-89,false,1)
     txt(f.mode,u+d,v+121,32*z,'#fff',750,'left',b-2*d)
     txt(f.controls,u+d,v+164,18*z,'#d6e2ef',500,'left',b-2*d)
     const by=v+h-(short?56:44)
     rect(u+d,by-(short?50:40),b-2*d,1,color+'61')
     txt(pin||'0'+(i+1),u+d,by,17*z,pin?accent:color,600,'left',b*.39,!pin,1)
     txt(action,u+b-d-40,by,21*z,'#fff',650,'right',b*.42)
     arrow(u+b-d-10,by,color)
   }
   hit('mode'+i,[f.rank,f.mode,f.controls,f.award,action].join(' · '),u,v,b,h)
 }
 const footer=t('三档进度独立保存，暂停时可切换难度。','Progress saves separately. Switch modes in Pause.')
 mid(!m.touch&&!lean?'1    2    3     /     '+footer:footer,center,H-(slim?30:short?47:56),slim?14:short?23:16,'#c1d2e3',500,w)
}

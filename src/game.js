import {createSound} from './audio.js'
import {viewport} from './viewport.js'
import {createControls} from './controls.js'
import {duration} from './starlink.js'
import {setup} from './world.js'
import {initial} from './flight.js'
import {create,advance,autopilot,dt,guide} from './missions.js'
import {openLog,saveLog,defaultLanguage,tally,marks,record,getPhoto,storePhoto,nextStage,unlocked,two,courses,modesU} from './career.js'
import {paint} from './ui.js'
import {drawCard} from './diploma.js'
const inspection={t:0,hold:false,cam:0,deflect:false,upper:false}
const $=id=>document.getElementById(id)
const scene=$('scene'),overlay=$('overlay'),layer=$('layer'),pilot=$('pilot'),live=$('live'),ctx=overlay.getContext('2d')
const log=openLog()
const neutral=()=>({x:0,z:0,gas:0,fire:false})
export const m={inspection,fast:false,screen:'loading',log,level:log.level,stage:nextStage(log.runs[log.level]),lang:log.lang||defaultLanguage(navigator.languages?.length?navigator.languages:[navigator.language]),input:neutral(),age:0,
 touch:!!navigator.maxTouchPoints||matchMedia('(pointer:coarse)').matches,full:!!document.documentElement.requestFullscreen,view:0,preset:0,storage:true}
const t=(z,e)=>m.lang==='zh'?z:e,run=()=>log.runs[m.level],save=()=>m.storage=saveLog(log)
const text=()=>{document.documentElement.lang=m.lang==='zh'?'zh-CN':'en';document.title='SpaceU — '+t('SpaceX 能做到。Can U?','SpaceX can. Can U?');scene.setAttribute('aria-label',t('星舰飞行场景','Starship flight scene'))}
text()
$('notice').textContent=t('正在准备博卡奇卡发射场…','Preparing the launch site…')
const sound=createSound(m)
const controls=createControls(m),nodes=new Map(),mascot=initial(0,false)
let world,clock=0,previous,lag=0,history=[],replayAt=0,rose=false,post=0,origin='',demoReturn='',returnState,screenshot=false,expire=0,dirty=true,paintedAt=-1,shot=null
const postTime=1.44
// Deck art comes from the same Three.js levels, embedded at build time.
const artwork='@STAGE_IMAGES@'
m.cards=[]
if(Array.isArray(artwork))artwork.forEach((src,i)=>{
 const im=new Image()
 im.onload=()=>{m.cards[i]=im;dirty=true}
 im.src=src
})
function say(str){live.textContent=str}
function flash(str){m.flash=str;expire=clock+2.8;dirty=true;say(str)}
function clear(){
 controls.reset();m.input=neutral()
}
function go(screen){
 sound.enter(screen,m.screen)
 clear()
 m.screen=screen;m.age=lag=0;m.flash='';dirty=true
 document.body.dataset.play=screen
 if(screen!=='card'){pilot.hidden=true;pilot.blur()}
 const name=courses[m.stage-1][m.lang==='zh'?0:1]
 if(['play','brief','map','demo'].includes(screen))say(name)
 if(screen==='result')say(guide(m.s,m.lang).reason)
}
function openStage(n){
 if(!unlocked(run(),n))return
 m.stage=n;go('brief')
}
function fly(demo=false){
 if(!unlocked(run(),m.stage))return
 if(demo)demoReturn=m.screen==='result'?'result':'brief'
 if(demoReturn==='result'&&demo)returnState={s:m.s,practice:m.practice,view:m.view}
 m.s=create(m.stage,m.level,run().stages[m.stage-2]?.score||0)
 if(!demo){m.practice=false;rose=false;history=[{s:{...m.s},u:neutral()}];m.outcome=null}
 post=0;m.view=0;m.fast=false;screenshot=false
 go(demo?'demo':'play')
}
function finish(){
 const s=m.s
 m.outcome=m.practice?{won:s.done==='win',newBadges:[],isBest:false}:record(log,s,rose)
 if(!m.practice)save()
 controls.complete(s.done==='win')
 screenshot=m.outcome.isBest
 post=0;go('post')
}
function endDemo(completed){
 if(demoReturn==='result'||demoReturn==='home'){Object.assign(m,returnState);post=demoReturn==='home'?0:postTime}
 go(demoReturn)
 if(completed&&demoReturn!=='home')flash(t('演示结束，轮到你了。','Demo complete. Your turn.'))
}
function capture(){
 // Copy before WebGL discards its back buffer. Thumbnails never gate scoring.
 try{
   const a=document.createElement('canvas'),k=Math.min(1,670/Math.max(scene.width,scene.height))
   a.width=Math.round(scene.width*k);a.height=Math.round(scene.height*k)
   a.getContext('2d').drawImage(scene,0,0,scene.width,scene.height,0,0,a.width,a.height)
   shot={canvas:a,l:m.level,n:m.stage}
   storePhoto(m.level,m.stage,a.toDataURL('image/jpeg',.83))
 }catch{}
}
function card(n,l=m.level){
 const r=log.runs[l],b=r.stages[n-1]
 if(n?!b?.stars:!r.date)return
 origin=m.screen;m.card=n;m.cardLevel=l;m.cardLang=m.lang
 pilot.value=log.name;pilot.placeholder=t('飞行员 ','Pilot ')+log.id
 pilot.hidden=false
 const photoStage=n||8
 m.photo=shot?.l===l&&shot.n===photoStage?shot.canvas:null
 const url=getPhoto(l,photoStage)
 if(!m.photo&&url){
   const pic=new Image()
   pic.onload=()=>{if(m.screen==='card'&&m.card===n&&m.cardLevel===l){m.photo=pic;redraw()}}
   pic.src=url
 }
 go('card');redraw()
}
function redraw(){
 const n=m.card,l=m.cardLevel,r=log.runs[l],b=r.stages[n-1],lang=m.cardLang,idx=+(lang==='en')
 const data={lang,name:log.name.trim()||'Pilot '+log.id,serial:'SU-'+log.id+'-'+(l+1)+two(n),date:n?b.date:r.date,level:l,
   difficulty:modesU[l][idx],stage:n,title:n?courses[n-1][idx]:'SpaceU',score:n?b.score:marks(r),stars:n?b.stars:tally(r),
   attempts:n?b.tries:r.stats.attempts,failures:r.stats.failures,stats:r.stats,photo:m.photo}
 m.art=drawCard(m.art||document.createElement('canvas'),data);dirty=true
 m.shareText=lang==='zh'?(n?'我在 SpaceU「'+data.title+'」拿到 '+data.stars+' 星。':'我在 SpaceU 毕业了。'+data.stars+'/24 星，双级回收。')+' Can U?':
 (n?'I earned '+data.stars+'/3 stars in SpaceU — '+data.title+'.':'I graduated SpaceU with '+data.stars+'/24 stars. Both stages home.')+' Can U?'
}
pilot.addEventListener('input',()=>{log.name=pilot.value;save();redraw()})
function exportCard(share){
 const name='SpaceU-'+(m.card?'Mission-'+two(m.card):'Diploma')+'-'+(m.cardLevel+1)+'-'+m.cardLang+'.png'
 const text=m.shareText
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
function back(){
 switch(m.screen){
   case 'card':go(origin);break
   case 'brief':go('map');break
   case 'play':go('pause');break
   case 'pause':go('play');break
   case 'result':go('map');break
   case 'demo':endDemo(false);break
   case 'replay':m.s=history.at(-1).s;post=postTime;go('result');break
   case 'post':post=postTime;go('result');break
   default:go('home')
 }
}
function act(id){
 if(id==='sound'){
   sound.toggle();dirty=true
   const status=m.audioUnavailable?t('此浏览器不支持音效','Audio unavailable in this browser'):
     m.muted?t('音效已关闭','Sound off'):t('音效已开启','Sound on')
   flash(status)
   return
 }
 sound.action(id)
 const k=Number(id.match(/\d+$/)?.[0])
 if(id.startsWith('mode')){
   log.level=m.level=k;save();m.stage=nextStage(run());go('map');return
 }
 if(id.startsWith('stage'))return openStage(k)
 if(id.startsWith('tour')){
   sound.silence();sound.reset();sound.action('view');world.preset(m.preset=k)
   Object.assign(inspection,{t:0,hold:false,cam:0,deflect:false,upper:false})
   m.flash='';dirty=true;return
 }
 if(id.startsWith('folder')){m.archive=k;dirty=true;return}
 if(/^card\d$/.test(id))return card(k,m.archive)
 switch(id){
   case 'start':if(log.attempts){m.stage=nextStage(run());go('map')}else go('difficulty');break
   case 'home':case 'help':case 'difficulty':case 'map':go(id);break
   case 'back':back();break
   case 'medals':m.page=0;go(id);break
   case 'archive':m.archive=m.level;go(id);break
   case 'page':m.page=1-m.page;dirty=true;break
   case 'lang':log.lang=m.lang=t('en','zh');text();save();dirty=true;break
   case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())?.catch(()=>flash(t('此设备不支持全屏','Fullscreen unavailable')));break
   case 'separation':{
     // Run the actual separation state, with no career side effects.
     returnState={stage:m.stage,s:m.s,view:m.view,practice:m.practice,fast:m.fast}
     demoReturn='home';m.stage=2;m.view=0;m.practice=false;post=0;m.fast=false
     const shot=m.s=create(2,m.level,95)
     while(shot.eventT<0&&!shot.done&&shot.t<17)advance(shot,autopilot(shot))
     go('demo');break
   }
   case 'payload':go('explore');act('tour11');break
   case 'explore':world.preset(m.preset=0);go(id);flash(t('拖动旋转，滚轮或双指缩放','Drag to orbit. Scroll or pinch to zoom.'));break
   case 'photo':world.photo();break
   case 'powerplant':inspection.upper=!inspection.upper;break
   case 'deflect':inspection.deflect=!inspection.deflect;break
   case 'cycle':inspection.cam=(inspection.cam+1)%3;break
   case 'freeze':inspection.hold=!inspection.hold;break
   case 'startOver':inspection.t=0;inspection.hold=false;break
   case 'fast':m.fast=!m.fast;break
   case 'launch':case 'retry':fly();break
   case 'demo':fly(true);break
   case 'view':m.view=(m.view+1)%3;dirty=true;break
   case 'pause':go('pause');break
   case 'haptics':controls.toggle();dirty=true;break
   case 'resume':go('play');break
   case 'next':if(m.stage===8)card(0);else openStage(m.stage+1);break
   case 'cert':card(m.stage);break
   case 'graduate':card(0);break
   case 'cardlang':m.cardLang=m.cardLang==='zh'?'en':'zh';redraw();break
   case 'save':exportCard(false);break
   case 'share':exportCard(true);break
   case 'replay':
     m.fast=false;replayAt=Math.max(0,history.length-1-Math.round((m.stage===5&&m.s.eventT>=0?duration+4:6)/dt));m.s=history[replayAt].s;post=0
     go('replay');break
   case 'rewind':{
     const start=Math.max(0,history.length-1-Math.round(4/dt))
     history=history.slice(0,start+1);m.s={...history[start].s,fireDown:false};post=0
     m.practice=true;go('play');break
   }
   case 'credits':window.open('https://commons.wikimedia.org/wiki/File:SpaceX%27s_Starbase_-_2023-09-13_(53343662904).jpg','_blank','noopener,noreferrer');break
 }
}
function bind(b){
 const el=document.createElement('button')
 el.id='u-'+b.id;el.type='button';el.dataset.action=b.id
 if(b.id==='stick'||b.id==='throttle'||b.id.startsWith('key'))controls.bind(el)
 else el.onclick=()=>{if(document.body.dataset.play===el.dataset.screen){act(b.id);dirty=true}}
 layer.appendChild(el);nodes.set(b.id,el)
 return el
}
function sync(list,q){
 const keep=new Set()
 for(const b of list){
   const el=b.id==='pilot'?pilot:nodes.get(b.id)||bind(b)
   if(el!==pilot&&el.dataset.screen!==m.screen&&el.dataset.screen){
     controls.forget(el);el.remove();nodes.delete(b.id)
     // Do not reuse a button which had focus on a previous screen.
     const fresh=bind(b);position(fresh,b,q)
   }else position(el,b,q)
   keep.add(b.id)
 }
 for(const [id,el] of nodes)if(!keep.has(id)){controls.forget(el);el.remove();nodes.delete(id)}
}
function position(el,b,q){
 controls.position(el,b,q)
 el.dataset.screen=m.screen
 if(b.id==='sound')el.setAttribute('aria-pressed',String(!m.muted&&!m.audioUnavailable))
 if(el.dataset.label!==b.label){
   el.dataset.label=b.label;el.setAttribute('aria-label',b.id==='pause'?t('暂停','Pause'):b.id==='help'?t('操作指南','Controls'):b.label)
   if(el!==pilot)el.textContent=b.label
 }
 const a=[b.x*q,b.y*q,b.w*q,b.h*q],key=a.join(',')
 if(el.dataset.pos!==key){
   el.dataset.pos=key
   ;['left','top','width','height'].forEach((k,i)=>el.style[k]=a[i]+'px')
   if(el===pilot)el.style.fontSize=Math.max(16,17*q)+'px'
 }
}
const hotkeys=['KeyA','KeyD','KeyW','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space']
const stop=()=>{sound.silence();controls.silence();if(m.screen==='play')go('pause');else clear()}
const leave=()=>{sound.background(true);stop()}
const restore=()=>{if(!document.hidden)sound.background(false)}
window.addEventListener('blur',leave)
window.addEventListener('pagehide',leave)
window.addEventListener('focus',restore)
window.addEventListener('pageshow',restore)
window.addEventListener('pointerdown',()=>{restore();sound.unlock()},{capture:true,passive:true})
let wide=innerWidth>innerHeight
window.addEventListener('orientationchange',()=>{if(m.touch)stop();dirty=true})
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else restore();previous=undefined})
window.addEventListener('resize',()=>{
 const landscape=innerWidth>innerHeight
 if(landscape!==wide&&m.touch&&m.screen==='play')stop()
 wide=landscape;dirty=true
})
window.addEventListener('keydown',e=>{
 const key=e.code,p=m.screen
 if(e.target===pilot){if(key==='Enter'||key==='Escape')pilot.blur();return}
 if(e.metaKey||e.ctrlKey||e.altKey||p==='loading')return
 if(!e.repeat){restore();sound.unlock()}
 if(key==='KeyM'){if(!e.repeat)act('sound');e.preventDefault();return}
 if(p==='play'&&hotkeys.includes(key)){
   e.preventDefault()
   if(!e.repeat)controls.keyDown(key)
   return
 }
 if(e.repeat)return
 const btn=e.target?.dataset?.action
 if(key==='Escape')act('back')
 else if(key==='KeyC'&&p==='explore'&&m.preset===3)act('powerplant')
 else if(key==='KeyC'&&p==='explore'&&m.preset===11)act('cycle')
 else if(key==='Space'&&p==='explore'&&m.preset===11)act('freeze')
 else if(key==='KeyC'&&['play','replay','demo'].includes(p))act('view')
 else if(key==='KeyR'&&['play','pause','result'].includes(p))act('retry')
 else if(key==='KeyV'&&['home','explore'].includes(p))act(p==='home'?'explore':'home')
 else if(key==='KeyH'&&['home','help'].includes(p))act(p==='home'?'help':'home')
 else if(key==='KeyF'&&m.full)act('full')
 else if(key==='KeyP'&&p==='explore')act('photo')
 else if(/^Digit[1-9]$/.test(key)&&p==='explore')act('tour'+(Number(key.slice(-1))-1))
 else if(key==='Enter'&&!btn){
   const id={home:'start',difficulty:'mode'+m.level,map:'stage'+m.stage,brief:'launch',pause:'resume',result:m.outcome?.won&&!m.practice?'next':'retry'}[p]
   if(id)act(id)
 }else return
 e.preventDefault()
})
window.addEventListener('keyup',e=>controls.keyUp(e.code))
function update(d){
 m.age+=d
 if(m.flash&&clock>expire){m.flash='';dirty=true}
 switch(m.screen){
 case 'explore':
   if(m.preset===11&&!inspection.hold)inspection.t=(inspection.t+d)%(duration+1.55)
   if(m.preset===10)inspection.t+=d
   break
 case 'demo':case 'play':{
   const demo=m.screen==='demo',s=m.s
   lag+=d*(demo&&demoReturn==='home'?.58:m.fast&&s.stage===5&&s.eventT>=0?3:1)
   if(demo&&s.done){post+=d;if(post>=1)endDemo(true);return}
   while(lag+1e-9>=dt){
     lag-=dt
     m.input=demo?autopilot(s):controls.read()
     advance(s,m.input)
     if(!demo){
       if((s.stage===4||s.stage===8)&&!s.flip&&s.lit&&s.v>.4)rose=true
       history.push({s:{...s},u:m.input})
     }
     if(s.done){if(!demo)finish();break}
   }
   if(!demo)controls.hint(s)
   break
 }
 case 'post':post+=d;if(post>=postTime)go('result');break
 case 'replay':
   replayAt+=d*(m.s.stage===5&&m.s.eventT>=0?(m.fast?3:1):.5)/dt
   if(replayAt>=history.length){post+=d;if(post>.8)back()}
   else{const h=history[Math.floor(replayAt)];m.s=h.s;m.input=h.u}
   break
 }
}
function tick(ms){
 try{
   const d=previous===undefined?0:Math.min(.1,Math.max(0,(ms-previous)/1000))
   previous=ms;clock+=d
   update(d)
   sound.update()
   const p=m.screen,flow=['play','demo','post','replay'].includes(p)
   const front=['home','explore'].includes(p)
   const animate=flow||dirty||(front&&clock-paintedAt>=1/(p==='home'?30:60)-.0001)
   const stars=(p==='result'&&m.age<1.65)||(['brief','map','difficulty','card'].includes(p)&&m.age<.48)
   if(animate||stars){
     if(animate){
       const flight=flow||p==='result'||p==='pause'
       if(flow||front)world.adapt(d)
       if(flight)world.frame(m.s,m.s.t+post,false,m.view,post,false)
       else world.frame(mascot,clock,true,p==='explore'?inspection.cam:0,0,p==='explore',inspection)
       paintedAt=clock
       if(screenshot&&post>.67){capture();screenshot=false}
     }
     const w=innerWidth,h=innerHeight,port=viewport(w,h),q=port.q;m.port=port
     const dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(5500000/(w*h)))
     const ow=Math.round(w*dpr),oh=Math.round(h*dpr)
     if(overlay.width!==ow||overlay.height!==oh){overlay.width=ow;overlay.height=oh}
     ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,ow,oh);ctx.scale(q*ow/w,q*oh/h)
     sync(paint(ctx,w/q,h/q,m),q)
     dirty=false
   }
   requestAnimationFrame(tick)
 }catch(e){fault(e)}
}
function fault(e){
 sound.silence()
 console.error(e)
 $('boot').hidden=false
 $('notice').textContent=t('图形加载失败。请用支持 WebGL 2 的浏览器打开并启用硬件加速，再刷新。','Graphics unavailable. Enable hardware acceleration in a WebGL 2 browser, then reload.')
}
scene.addEventListener('webglcontextlost',e=>{e.preventDefault();stop();fault(new Error('WebGL context lost'))})
setup(scene).then(w=>{world=w;save();go('home');$('boot').hidden=true;requestAnimationFrame(tick)}).catch(fault)

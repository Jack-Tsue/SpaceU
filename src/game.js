import {createSound} from './audio.js'
import {viewport,safeArea} from './viewport.js'
import {host,embedded,send,listen,loadSlot,storeSlots,screenshots,locale,exportCard} from './platform.js'
import {createLevels} from './platform.js'
import {showCredits} from './credits.js'
import {createControls} from './controls.js'
import {duration} from './payload.js'
import {setup} from './world.js'
import {initial} from './flight.js'
import {create,advance,autopilot,dt,guide} from './missions.js'
import {openLog,saveLog,readSeat,defaultLanguage,tally,marks,record,getPhoto,storePhoto,nextStage,unlocked,two,courses,modesU,challenge,afterWin,flightChoice,graduationStep} from './career.js'
import {paint} from './ui.js'
import {drawCard} from './diploma.js'
const inspection={t:0,hold:false,cam:0,deflect:false,upper:false}
const $=id=>document.getElementById(id)
const scene=$('scene'),overlay=$('overlay'),layer=$('layer'),pilot=$('pilot'),live=$('live'),ctx=overlay.getContext('2d')
const log=openLog(),levels=createLevels(host,send)
const requested=new URLSearchParams(window.location?.search||'').get('lang')
const fromPlatform=lang=>/^zh($|[-_])/i.test(lang)?'zh':'en'
const neutral=()=>({x:0,z:0,gas:0,fire:false})
export const m={inspection,embedded,attract:embedded,fast:false,clean:false,screen:'loading',log,level:log.level,stage:nextStage(log.runs[log.level]),lang:requested?fromPlatform(requested):log.lang||defaultLanguage(navigator.languages?.length?navigator.languages:[navigator.language]),input:neutral(),age:0,
 touch:!!navigator.maxTouchPoints||matchMedia('(pointer:coarse)').matches,full:!embedded&&!!document.documentElement.requestFullscreen,view:0,preset:0,storage:true}
const t=(z,e)=>m.lang==='zh'?z:e,run=()=>log.runs[m.level]
function save(){
 // A preview of the assisted flight must never replace a real saved round.
 if(!m.launchChoice)m.storage=saveLog(log,checkpoint())
}
const text=()=>{document.documentElement.lang=m.lang==='zh'?'zh-CN':'en';document.title='SpaceU — '+t('SpaceX 能做到。Can U?','SpaceX can. Can U?');scene.setAttribute('aria-label',t('星舰飞行场景','Starship flight scene'))}
const sound=createSound(m)
const tutorialKey='spaceu.attitude.1'
let taught=loadSlot(tutorialKey)==='ok'||log.runs.some(r=>r.stages[0].stars>0)
function dismiss(){
 if(!m.tutorial)return
 taught=true;m.tutorial=false
 storeSlots({[tutorialKey]:'ok'})
 clear();previous=undefined;lag=m.age=0;dirty=true
 sound.unlock();wake()
}
let platformMuted=embedded, backgrounded=document.hidden
function restore(){
 sound.background(platformMuted||backgrounded||!host.running)
 if(embedded&&!platformMuted&&!backgrounded&&host.running)sound.unlock()
}
restore()
function language(lang){
 m.lang=lang
 text()
 $('notice').textContent=t('正在准备博卡奇卡发射场…','Preparing the launch site…')
 m.takeover=t('控制机身姿态，让小白点留在绿圈里','Keep the white dot in the green ring')
 locale(lang==='zh'?'zh-CN':'en')?.then(pack=>{
   if(m.lang===lang&&pack?.ui?.takeover){m.takeover=pack.ui.takeover;dirty=true}
 }).catch(()=>{})
}
const controls=createControls(m),nodes=new Map(),mascot=initial(0,false)
let world,clock=0,previous,lag=0,history=[],replayAt=0,rose=false,post=0,origin='',demoReturn='',returnState,screenshot=false,expire=0,dirty=true,paintedAt=-1,shot=null
const postTime=1.44
let lastSave=0,loaded=false,queued=false,contact=null,didControl=false
language(m.lang)
// Gameplay textures and close-ups take priority over menu thumbnails.
const artwork='@STAGE_IMAGES@'
m.cards=[]
let cardBusy=false,artReady=false
const attempts=new Uint8Array(8)
function nextCard(){
 if(!loaded||cardBusy||!host.running||!host.human||document.hidden||!Array.isArray(artwork))return
 const inMenu=['home','map','difficulty','brief','result','card'].includes(m.screen)
 if(!artReady&&!inMenu)return
 const i=[m.stage-1,...artwork.keys()].find(j=>!m.cards[j]&&attempts[j]<2)
 if(i===undefined)return
 const im=new Image()
 cardBusy=true;attempts[i]++
 im.decoding='async'
 im.fetchPriority=inMenu?'auto':'low'
 im.onload=()=>{
   m.cards[i]=im;dirty=true;cardBusy=false
   if(i===0&&m.screen==='card'&&m.card===0&&!m.cardLevel)redraw()
   requestAnimationFrame(nextCard)
 }
 im.onerror=()=>{cardBusy=false;requestAnimationFrame(nextCard)}
 im.src=artwork[i]
}
function upgrade(){
 if(!host.ready||!host.human||!host.running)return
 if(loaded){nextCard();return}
 loaded=true
 Promise.resolve(world.upgrade?.()).then(()=>{artReady=true;nextCard()})
 nextCard()
}
function checkpoint(){
 if(!embedded||!host.human||!m.s||m.s.done||m.practice||!['play','pause'].includes(m.screen))return null
 return {s:{...m.s,fireDown:false},view:m.view,rose,hunting:!!m.hunting}
}
function resumeFlight(){
 const prev=readSeat(log)
 const base=prev?.s
 m.hunting=!!(prev?.hunting&&base?.level===2&&log.runs[2].date)
 m.level=base?.level??log.level
 m.stage=base?.stage??nextStage(run())
 if(!base){if(run().date)go('home');else takeover();return}
 const fresh=create(m.stage,m.level)
 // Keep the checkpoint flat and ignore malformed or future model fields.
 for(const [k,v] of Object.entries(fresh)){
   if(typeof base[k]!==typeof v||typeof v==='number'&&!Number.isFinite(base[k])){fly();return}
   fresh[k]=base[k]
 }
 if(Number.isFinite(base.assistStart)&&base.assistStart>=0&&base.assistStart<=fresh.t)fresh.assistStart=base.assistStart
 else if(fresh.stage===1&&fresh.level===0)fresh.assistStart=0
 didControl=false
 m.s=fresh;m.view=[0,1,2].includes(prev.view)?prev.view:0
 m.outcome=null;m.practice=false;m.fast=false;rose=!!prev.rose;post=0
 history=[{s:{...m.s},u:neutral()}];host.round++
 go('play')
}
function beginDemo(){
 $('credits-pane')?.close?.()
 m.attract=true;m.hunting=false;m.level=0;m.stage=1;m.view=0;m.steered=false
 m.outcome=null;m.practice=false;m.fast=false;rose=false;screenshot=false
 demoReturn='feed';returnState=null;post=0;history=[];contact=null;didControl=false
 m.s=create(1,0)
 host.round++
 go('demo')
}
function takeover(resume=false){
 // A real checkpoint already has a difficulty. Fresh takeovers choose on the
 // frozen flight itself, before the first input or any ranked time is spent.
 m.attract=false;lastSave=clock
 if(resume)resumeFlight()
 else if(m.screen!=='demo'||!m.s||m.s.done){m.stage=1;m.level=0;fly(false,true)}
 else{
   m.stage=m.s.stage;m.level=m.s.level
   history=[{s:{...m.s},u:neutral()}]
   m.practice=false;m.outcome=null;post=0;go('play',true)
 }
}
function takeControl(level){
 const {stage}=flightChoice(log,m.lang,level)
 const keepScene=level===m.s.level&&stage===m.s.stage
 dismiss()
 m.launchChoice=false
 log.level=m.level=level;m.stage=stage
 if(keepScene){
   clear();previous=undefined;lag=m.age=0;dirty=true;lastSave=clock
 }else fly()
 save()
}
function status(){
 const s=m.s,completed=!!s?.done&&['post','result'].includes(m.screen)
 const score=completed?s.score:0
 const title=courses[m.stage-1][m.lang==='zh'?2:3]
 const percent=Math.round(Math.max(0,Math.min(1,s?.progress||0))*100)
 const label=['play','demo','pause','post'].includes(m.screen)?title+' · '+percent+'% · '+Math.round(s.t)+'s':title
 return {score,best:run().stages[m.stage-1].score,round:Math.max(1,host.round),label,over:completed,audio:sound.state(),
   personalScore:host.human&&!m.practice&&didControl?score:0}
}
function onboard(mode,resume=false,restart=false){
 if(!['human','ai'].includes(mode))return
 const playing=mode==='human'
 if(!restart&&host.human===playing&&!resume)return
 if(host.human&&!playing&&host.ready)save()
 host.human=playing;previous=undefined;restore()
 if(!world)return
 if(playing){takeover(resume);upgrade()}
 else beginDemo()
 wake()
}
let resumeOnLoad=false
function hostEvent(packet){
 const {type,mode,safe}=packet,lang=packet.lang||packet.locale
 if(type==='mute'||type==='init'){platformMuted=!!packet.muted;restore()}
 if(type==='unlock'||type==='mute'&&!platformMuted)sound.unlock()
 if((type==='safe'||type==='init')&&safe){
   safeArea(safe);dirty=true;wake()
 }
 if((type==='locale'||type==='init')&&lang){
   language(fromPlatform(lang));dirty=true;wake()
 }
 if(type==='init'||type==='mode'){
   if(!world)resumeOnLoad=mode==='human'&&!!packet.resume
   onboard(mode,!!packet.resume)
   levels.sync(m.screen)
   if(type==='init'&&host.ready)send('ready',status())
 }else if(type==='run'){
   if(packet.visit!=null)host.visit=packet.visit
   if(!packet.on&&host.running){if(host.human&&host.ready)save();controls.silence();clear()}
   host.running=!!packet.on;previous=undefined;restore()
   levels.sync(m.screen)
   if(host.running){backgrounded=document.hidden;restore();upgrade();wake()}
 }else if(type==='restart'&&!host.human)onboard('ai',false,true)
 else if(type==='input'&&host.human&&packet.ev?.type==='tap'){
   const {x,y}=packet.ev
   if(!Number.isFinite(x)||!Number.isFinite(y))return
   const point={x:x*innerWidth,y:y*innerHeight}
   // A safe-area update may arrive next. Interpret against the last drawn layout.
   if(world&&m.port)steerAt(point.x,point.y,m.port)
   else contact=point
 }
}
function steerAt(x,y,port=m.port){
 if(m.launchChoice||m.tutorial||m.screen!=='play'||!port||!host.human||!host.running)return
 if(m.stage===1||m.stage===2){
   controls.kick(x,port);didControl=true
   m.pulse={x:x/innerWidth,y:y/innerHeight,start:clock}
 }
}
if(embedded){
 safeArea()
 layer.setAttribute('data-feed-anchor','')
 listen(hostEvent)
 setInterval(()=>{
   if(host.ready&&host.running&&!document.hidden)send('state',status())
 },650)
}
function wake(){
 if(world&&!queued&&!document.hidden){queued=true;/*@desktop*/if(globalThis.spaceuVisuals)globalThis.spaceuVisuals.schedule(tick,m.screen);else /*@end*/requestAnimationFrame(tick)}
}
function say(str){live.textContent=str}
function flash(str){m.flash=str;expire=clock+2.8;dirty=true;say(str)}
function clear(){
 controls.reset();m.input=neutral()
}
function go(screen,choose=false){
 if(screen==='difficulty')m.chooseFrom=m.screen==='map'?'map':'home'
 m.switching=false;m.launchChoice=choose
 if(['home','map','archive','difficulty'].includes(screen))m.hunting=false
 sound.enter(screen,m.screen)
 m.tutorial=screen==='play'&&!taught&&m.stage===1&&!m.practice
 if(screen==='play')controls.board(m.s)
 levels.sync(screen)
 clear()
 m.screen=screen;m.age=lag=0;m.flash='';m.clean=false;m.pulse=null;dirty=true
 document.body.dataset.play=screen
 nextCard()
 if(screen!=='card'){pilot.hidden=true;pilot.blur()}
 const name=courses[m.stage-1][m.lang==='zh'?0:1]
 if(['play','brief','map','demo'].includes(screen))say(m.tutorial?t('控制机身姿态。让左下方的小白点留在绿圈里。白点偏右就向左修正，偏左就向右修正。','Keep the white dot in the green ring. Steer in the opposite direction to the drift.'):name)
 if(choose||screen==='difficulty')say(t('选择难度。按 1、2、3 或点击任一档。','Choose a difficulty. Press 1, 2, 3 or tap a flight.'))
 if(screen==='result')say(guide(m.s,m.lang).reason)
}
function openStage(n){
 if(!unlocked(run(),n))return
 m.stage=n;go('brief')
}
function fly(demo=false,choose=false){
 if(!unlocked(run(),m.stage))return
 if(!demo)levels.restart()
 if(demo)demoReturn=m.screen==='result'?'result':'brief'
 if(demoReturn==='result'&&demo)returnState={s:m.s,practice:m.practice,view:m.view}
 m.s=create(m.stage,m.level,run().stages[m.stage-2]?.score||0)
 if(!demo){host.round++;didControl=false;lastSave=clock;m.practice=false;rose=false;history=[{s:{...m.s},u:neutral()}];m.outcome=null}
 post=0;m.view=0;m.fast=false;screenshot=false
 go(demo?'demo':'play',choose)
}
function finish(){
 const s=m.s
 const canPerfect=tally(run())<24
 m.outcome=m.practice?{won:s.done==='win',newBadges:[],isBest:false}:record(log,s,rose)
 if(!m.practice){
   m.outcome.perfected=canPerfect&&tally(run())===24
   levels.finish(s)
   log.level=m.level;save()
   if(embedded&&host.human)send('round',{score:s.score,visit:host.visit})
 }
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
 if(!n){m.photo=null;go('card');redraw();return}
 m.photo=shot?.l===l&&shot.n===n?shot.canvas:null
 const url=getPhoto(l,n)
 if(!m.photo&&url){
   const pic=new Image()
   pic.onload=()=>{if(m.screen==='card'&&m.card===n&&m.cardLevel===l){m.photo=pic;redraw()}}
   pic.src=url
 }
 go('card');redraw()
}
function redraw(){
 const n=m.card,l=m.cardLevel,r=log.runs[l],b=r.stages[n-1],lang=m.cardLang,idx=+(lang==='en')
 m.perfect=!n&&tally(r)===24
 m.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches
 pilot.placeholder=(lang==='zh'?'飞行员 ':'Pilot ')+log.id
 const data={lang,pad:m.cards?.[0],missionStars:n?null:r.stages.map(s=>s.stars),name:log.name.trim()||pilot.placeholder,serial:'SU-'+log.id+'-'+(l+1)+two(n),date:n?b.date:r.date,level:l,
   difficulty:modesU[l][idx],stage:n,title:n?courses[n-1][idx]:'SpaceU',score:n?b.score:marks(r),stars:n?b.stars:tally(r),
   attempts:n?b.tries:r.stats.attempts,failures:r.stats.failures,stats:r.stats,photo:m.photo}
 m.art=drawCard(m.art||document.createElement('canvas'),data);dirty=true
 const award=flightChoice(log,lang,l).award
 m.shareText=lang==='zh'?(n?'我在 SpaceU「'+data.title+'」拿到 '+data.stars+' 星。':'我在 SpaceU「'+data.difficulty+'」拿到'+award+'，'+data.stars+'/24 星！')+' Can U?':
 (n?'I earned '+data.stars+'/3 stars in SpaceU — '+data.title+'.':'I earned the SpaceU '+award+' on '+data.difficulty+' with '+data.stars+'/24 stars.')+' Can U?'
}
pilot.addEventListener('input',()=>{log.name=pilot.value;save();redraw()})
function cleanView(on){
 m.clean=on;m.flash='';dirty=true
 pilot.hidden=on||m.screen!=='card'
 if(on)pilot.blur()
}
function back(){
 if(m.clean){cleanView(false);return}
 if(m.switching){if(m.switching==='play')go('play');else{m.switching=false;dirty=true}return}
 switch(m.screen){
   case 'difficulty':go(m.chooseFrom);break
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
 if(m.launchChoice){
   if(/^mode[0-2]$/.test(id)){sound.action('launch');takeControl(+id.at(-1))}
   return
 }
 if(m.tutorial){if(id==='understood')dismiss();return}
 if(id==='sound'){
   if(platformMuted&&!m.muted){flash(t('请先打开 TapTap 的声音','Enable sound in TapTap first'));return}
   sound.toggle();dirty=true
   const status=m.audioUnavailable?t('此浏览器不支持音效','Audio unavailable in this browser'):
     m.muted?t('音效已关闭','Sound off'):t('音效已开启','Sound on')
   flash(status)
   return
 }
 sound.action(id)
 const k=Number(id.match(/\d+$/)?.[0])
 if(/^mode[0-2]$/.test(id)){
   if(!m.switching&&m.screen!=='difficulty')return
   if(m.switching&&m.level===k){go('play');return}
   log.level=m.level=k;m.stage=nextStage(run());go('map');save();return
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
   case 'challenge':{
     if(!['home','result'].includes(m.screen)&&(m.screen!=='card'||m.card!==0))break
     const step=m.screen==='result'?graduationStep(m):challenge(log,m.lang,m.screen==='card'?m.cardLevel:undefined)
     if(!step)break
     if(step.kind==='share'){
       const wasHome=m.screen==='home'
       if(m.screen!=='card')card(0,step.level)
       if(!wasHome)act(screenshots?'save':'share')
       break
     }
     if(!unlocked(log.runs[step.level],step.stage))break
     log.level=m.level=step.level;m.stage=step.stage;m.hunting=step.kind==='hunt'
     fly();save();break
   }
   case 'start':if(log.attempts){m.stage=nextStage(run());go('map')}else go('difficulty');break
   case 'difficulty':{
     const from=m.screen
     if(from==='play')go('pause')
     if(m.screen==='pause'){m.switching=from;dirty=true}
     else go(id)
     break
   }
   case 'home':case 'help':case 'map':go(id);break
   case 'back':back();break
   case 'medals':m.page=0;go(id);break
   case 'archive':m.archive=m.level;go(id);break
   case 'page':m.page=1-m.page;dirty=true;break
   case 'lang':log.lang=t('en','zh');language(log.lang);save();dirty=true;break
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
   case 'photo':case 'save':case 'share':
     if(screenshots){cleanView(true);say(t('轻点画面恢复界面','Tap the picture to show controls'))}
     else if(id==='photo')world.photo()
     else exportCard(m,id==='share',t,flash)
     break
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
   case 'next':{const {stage}=afterWin(m);if(stage)openStage(stage);else card(0);break}
   case 'cert':card(m.stage);break
   case 'graduate':card(0);break
   case 'cardlang':m.cardLang=m.cardLang==='zh'?'en':'zh';redraw();break
   case 'archiveCard':m.archive=m.cardLevel;go('archive');break
   case 'replay':
     m.fast=false;replayAt=Math.max(0,history.length-1-Math.round((m.stage===5&&m.s.eventT>=0?duration+4:6)/dt));m.s=history[replayAt].s;post=0
     go('replay');break
   case 'rewind':{
     const start=Math.max(0,history.length-1-Math.round(4/dt))
     history=history.slice(0,start+1);m.s={...history[start].s,fireDown:false};post=0
     m.practice=true;go('play');break
   }
   case 'credits':showCredits(m.lang);break
 }
}
function bind(b){
 const el=document.createElement('button')
 el.id='u-'+b.id;el.type='button';el.dataset.action=b.id
 if(b.id==='stick'||b.id==='throttle'||b.id.startsWith('key'))controls.bind(el)
 else el.onclick=()=>{if(host.human&&host.running&&document.body.dataset.play===el.dataset.screen){act(b.id);dirty=true}}
 layer.appendChild(el);nodes.set(b.id,el)
 return el
}
function sync(list,q){
 if(embedded){
   const p=m.port,k=[p.left,p.top,p.width,p.height,q].join(',')
   if(layer.dataset.box!==k){
     layer.dataset.box=k
     Object.assign(layer.style,{left:p.left*q+'px',top:p.top*q+'px',right:'auto',bottom:'auto',width:p.width+'px',height:p.height+'px'})
   }
   if(!host.human)list=[]
 }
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
   /*@desktop*/if(globalThis.spaceuVisuals&&b.id==='view'&&(m.screen==='demo'||m.screen==='replay'))
     el.title=t('C 切换视角 · H 隐藏或显示仪表','C changes view · H toggles instruments')
   /*@end*/el.dataset.label=b.label;el.setAttribute('aria-label',b.id==='pause'?t('暂停','Pause'):b.id==='help'?t('操作指南','Controls'):b.label)
   // Analog controls use the canvas for their legends and aria-label for
   // accessibility. Never leave off-screen selectable text under a thumb.
   if(el!==pilot&&b.id!=='stick'&&b.id!=='throttle'&&!b.id.startsWith('key'))el.textContent=b.label
 }
 const offset=embedded&&el!==pilot
 const a=[(b.x-(offset?m.port.left:0))*q,(b.y-(offset?m.port.top:0))*q,b.w*q,b.h*q],key=a.join(',')
 if(el.dataset.pos!==key){
   el.dataset.pos=key
   ;['left','top','width','height'].forEach((k,i)=>el.style[k]=a[i]+'px')
   if(el===pilot)el.style.fontSize=Math.max(16,17*q)+'px'
 }
}
const hotkeys=['KeyA','KeyD','KeyW','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space']
const stop=()=>{
 backgrounded=true;restore()
 if(host.human&&host.ready)save()
 controls.silence()
 if(!embedded&&m.screen==='play')go('pause')
 else clear()
}
for(const type of ['dragstart','contextmenu','selectstart'])scene.addEventListener(type,e=>e.preventDefault())
scene.addEventListener('pointerdown',e=>{
 if(!host.human||!host.running||e.button>0)return
 if(m.clean){e.preventDefault();cleanView(false);return}
 if(m.screen==='play')steerAt(e.clientX,e.clientY)
})
function foreground(){backgrounded=false;restore();nextCard();wake()}
window.addEventListener('focus',foreground)
window.addEventListener('pageshow',foreground)
window.addEventListener('pointerdown',()=>{foreground();sound.unlock()},{capture:true,passive:true})
/*@desktop*/if(globalThis.spaceuVisuals)window.addEventListener('spaceu-host',()=>{dirty=true;if(world)wake()})
/*@end*/window.addEventListener('blur',stop)
window.addEventListener('pagehide',e=>{if(!e.persisted)levels.exit();stop()})
let wide=innerWidth>innerHeight
window.addEventListener('orientationchange',()=>{if(!embedded&&m.touch)stop();dirty=true})
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)stop();else foreground()
 levels.sync(m.screen);previous=undefined
})
window.addEventListener('resize',()=>{
 const landscape=innerWidth>innerHeight
 if(!embedded&&landscape!==wide&&m.touch&&m.screen==='play')stop()
 wide=landscape;dirty=true
})
window.addEventListener('keydown',e=>{
 const key=e.code||e.key,p=m.screen
 if(embedded&&(['Escape','PageUp','PageDown'].includes(key)||!host.human&&['ArrowUp','ArrowDown'].includes(key))){
   e.preventDefault();send('key',{key});return
 }
 if(!host.human||!host.running||$('credits-pane'))return
 /*@desktop*/if(globalThis.spaceuVisuals&&(p==='demo'||p==='replay')&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.shiftKey){
   if(key==='KeyH'||m.clean&&key==='KeyC'){
     e.preventDefault()
     if(!e.repeat){
       if(key==='KeyH')cleanView(!m.clean)
       else act('view')
     }
     return
   }
 }
 /*@end*/if(m.clean){
   if(!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.shiftKey&&['Enter','Space','Escape','KeyP'].includes(key)){cleanView(false);e.preventDefault()}
   return
 }
 if(e.target===pilot){if(key==='Enter'||key==='Escape')pilot.blur();return}
 if(e.metaKey||e.ctrlKey||e.altKey||p==='loading')return
 if(!e.repeat){foreground();sound.unlock()}
 if(m.launchChoice||p==='difficulty'||m.switching){
   const level=/^(?:Digit|Numpad)[123]$/.test(key)?+key.at(-1)-1:-1
   if(level!==-1||['Enter','Space'].includes(key)){
     const focused=e.target?.dataset?.action
     if(!e.repeat)act(level!==-1?'mode'+level:focused||'mode'+(m.launchChoice?log.level:m.level))
     e.preventDefault();return
   }
   if(/^Arrow(Up|Down|Left|Right)$/.test(key)){
     const dir=key==='ArrowDown'||key==='ArrowRight'?1:-1
     const id=document.activeElement?.dataset?.action
     const k=/^mode[0-2]$/.test(id)?(+id.at(-1)+dir+3)%3:log.level
     $('u-mode'+k)?.focus({preventScroll:true})
     e.preventDefault();return
   }
   if(m.launchChoice){if(key!=='Tab')e.preventDefault();return}
   if(m.switching&&key==='KeyR'){e.preventDefault();return}
 }
 if(m.tutorial){
   if(['Enter','Space'].includes(key)&&!e.repeat)dismiss()
   e.preventDefault();return
 }
 if(key==='KeyM'){if(!e.repeat)act('sound');e.preventDefault();return}
 if(p==='play'&&hotkeys.includes(key)){
   e.preventDefault()
   if(!e.repeat)controls.keyDown(key)
   return
 }
 if(e.repeat)return
 const btn=e.target?.dataset?.action
 // Synthetic keyboard events from a gamepad do not click focused buttons.
 if(embedded&&p!=='play'&&/^Arrow(Up|Down|Left|Right)$/.test(key)){
   const list=Array.from(layer.children)
   if(!list.length)return
   const pos=list.indexOf(document.activeElement),step=['ArrowUp','ArrowLeft'].includes(key)?-1:1
   const next=pos<0?step<0?list.length-1:0:(pos+step+list.length)%list.length
   list[next].focus({preventScroll:true});e.preventDefault();return
 }
 if(embedded&&btn&&p!=='play'&&(key==='Enter'||key==='Space')){
   e.preventDefault();e.target.click();return
 }
 if(key==='Escape'||key==='KeyP'&&['play','pause'].includes(p))act('back')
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
 else if((key==='Enter'||key==='Space')&&(!btn||embedded)){
   const id={home:challenge(log,m.lang)?'challenge':'start',card:m.card===0?'challenge':undefined,difficulty:'mode'+m.level,map:'stage'+m.stage,brief:'launch',pause:'resume',result:m.outcome?.won&&!m.practice?'next':'retry'}[p]
   if(id)act(id)
 }else return
 e.preventDefault()
})
window.addEventListener('keyup',e=>controls.keyUp(e.code))
function update(d){
 m.age+=d
 if(m.tutorial||m.launchChoice)return
 if(m.pulse){m.pulse.age=clock-m.pulse.start;if(m.pulse.age>.38)m.pulse=null}
 if(m.flash&&clock>expire){m.flash='';dirty=true}
 switch(m.screen){
 case 'explore':
   if(m.preset===11&&!inspection.hold)inspection.t=(inspection.t+d)%(duration+1.55)
   if(m.preset===10)inspection.t+=d
   break
 case 'demo':case 'play':{
   const demo=m.screen==='demo',s=m.s
   lag+=d*(demo&&demoReturn==='home'?.58:m.fast&&s.stage===5&&s.eventT>=0?3:1)
   if(demo&&s.done){post+=d;if(m.attract){beginDemo();return}if(post>=1)endDemo(true);return}
   while(lag+1e-9>=dt){
     lag-=dt
     // The feed pilot misses the final gust. The player can still counter it.
     m.input=demo?(m.attract&&s.t>10.5?neutral():autopilot(s)):controls.read()
     // Only the actual player's first control counts. Neither the attract
     // pilot nor the launch assist can create an analytics attempt.
     if(!demo&&(m.input.x||m.input.z||m.input.gas||m.input.fire)){
       didControl=true
       levels.begin(m)
     }
     advance(s,demo?m.input:controls.assist(s,m.input))
     // Keep at least five seconds for the human to counter the final gust.
     if(demo&&m.attract&&s.t>=11.9){beginDemo();return}
     if(!demo){
       if((s.stage===4||s.stage===8)&&!s.flip&&s.lit&&s.v>.4)rose=true
       history.push({s:{...s},u:m.input})
     }
     if(s.done){if(!demo)finish();else if(m.attract)beginDemo();break}
   }
   if(!demo){
     controls.hint(s)
     if(embedded&&!s.done&&clock-lastSave>=5){save();lastSave=clock}
   }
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
 queued=false
 if(document.hidden||(!host.running&&host.ready&&!dirty))return
 try{
   const d=!host.running||previous===undefined?0:Math.min(.1,Math.max(0,(ms-previous)/1000))
   previous=ms;clock+=d
   if(host.running){update(d);if(!m.tutorial&&!m.launchChoice)sound.update()}
   const p=m.screen,flow=['play','demo','post','replay'].includes(p)
   const front=['home','explore'].includes(p)
   const animate=flow||dirty||(front&&clock-paintedAt>=1/(p==='home'?30:60)-.0001)
   const stars=(p==='card'&&!m.card&&!m.reducedMotion&&!m.clean&&m.age<1.95)||(p==='result'&&m.age<1.65)||(['brief','map','difficulty','card'].includes(p)&&m.age<.48)
   if(animate||stars){
     if(animate){
       const flight=flow||p==='result'||p==='pause'
       if(flow||front)world.adapt(d)
       /*@desktop*/if(globalThis.spaceuVisuals)globalThis.spaceuVisuals.cleanFlight=m.clean&&(p==='demo'||p==='replay')
       /*@end*/if(flight)world.frame(m.s,m.s.t+post,false,m.view,post,false)
       /*@desktop*/else if(p==='brief'&&m.stage===7&&globalThis.spaceuVisuals){
         // The opaque mission card covers this draw. Reuse the overhead
         // coast and daylight on launch instead of drawing the pad here.
         globalThis.spaceuVisuals.primeDescent(world.frame,m.level)
       }
       /*@end*/else world.frame(mascot,clock,true,p==='explore'?inspection.cam:0,0,p==='explore',inspection)
       paintedAt=clock
       if(screenshot&&post>.67){capture();screenshot=false}
     }
     const w=innerWidth,h=innerHeight,port=viewport(w,h),q=port.q;m.port=port
     const dpr=/*@desktop*/globalThis.spaceuVisuals?.hud(w,h)??/*@end*/Math.min(2,devicePixelRatio||1,Math.sqrt(5500000/(w*h)))
     const ow=Math.round(w*dpr),oh=Math.round(h*dpr)
     if(overlay.width!==ow||overlay.height!==oh){overlay.width=ow;overlay.height=oh}
     ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,ow,oh);ctx.scale(q*ow/w,q*oh/h)
     sync(paint(ctx,w/q,h/q,m),q)
/*@desktop*/     if(globalThis.spaceuVisuals&&animate)globalThis.spaceuVisuals.painted(m.s?.stage,m.view,m.s?.done)
/*@end*/     dirty=false
   }
   if(!host.ready){
     $('boot').hidden=true;host.ready=true
     send('ready',status())
     if(contact){steerAt(contact.x,contact.y);contact=null}
     upgrade()
   }
   if(host.running)wake()
 }catch(e){fault(e)}
}
function fault(e){
 sound.silence()
 console.error(e)
 $('boot').hidden=false
 if(e.asset&&world){
   if(host.human&&m.screen==='play'){save();go('pause')}
   $('notice').textContent=t('飞行场景下载中断','Scene download interrupted')
   const retry=$('retry')
   retry.hidden=false
   retry.textContent=t('重新连接','Reconnect')
   retry.onclick=()=>{retry.hidden=true;$('boot').hidden=true;world=null;loaded=false;resumeOnLoad=host.human;launch()}
   return
 }
 if(e.asset&&!world){
   $('notice').textContent=t('数据下载中断','Download interrupted')
   const retry=$('retry')
   if(retry){retry.hidden=false;retry.textContent=t('重新连接','Reconnect');retry.onclick=()=>{
     retry.hidden=true
     $('notice').textContent=t('正在准备博卡奇卡发射场…','Preparing the launch site…')
     launch()
   }}
   return
 }
 $('notice').textContent=t('图形加载失败。请用支持 WebGL 2 的浏览器打开并启用硬件加速，再刷新。','Graphics unavailable. Enable hardware acceleration in a WebGL 2 browser, then reload.')
}
scene.addEventListener('webglcontextlost',e=>{e.preventDefault();stop();fault(new Error('WebGL context lost'))})
function launch(){
 setup(scene,fault).then(w=>{/*@desktop*/
 const v=globalThis.spaceuVisuals
 if(v?.primeInstruments){
   const width=innerWidth,height=innerHeight
   v.prepareMs+=v.primeInstruments(ctx,paint,m,viewport(width,height),width,height,v.hud(width,height))
 }/*@end*/
 world=w
 if(embedded){
   if(host.human)takeover(resumeOnLoad)
   else beginDemo()
 }else{save();go(log.runs.some(r=>r.date)?'home':'difficulty')}
 wake()
 }).catch(fault)
}
launch()

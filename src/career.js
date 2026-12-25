import {embedded,loadSlot,saveCareer,screenshots} from './platform.js'
// One independent campaign per flight-assist setting. No server or identity required.
export const pair=(lang,zh,en)=>lang==='zh'?zh:en
export const courses=[
 ['你还真上啊','Oh, We’re Doing This','点火升空','Liftoff','第一步，先离开地球表面。','Ground floor cleared.'],
 ['趁热分手','We Need Space','热分离','Hot staging','分得很体面。','A very clean breakup.'],
 ['前方请掉头','Make a U-Turn','助推器翻转返场','Flip & boostback','这次导航没骗你。','Route recalculated. For once.'],
 ['筷子别抖','Chopsticks Only','塔架捕获助推器','Booster catch','塔架已签收，原装整件。','Delivered in one piece.'],
 ['您的快递已送达','Same-Day Delivery','入轨与星链部署','Starlink deployment','一单二十四件，免邮。','24 deliveries. Free shipping.'],
 ['问题不大','This Is Fine','高温再入','Atmospheric entry','外焦里嫩，火候刚好。','Crispy on the outside. Still a ship inside.'],
 ['躺平也是技术活','Trust the Flop','腹降滑翔','Belly-flop descent','第一次见人躺着飞这么准。','Horizontal is a perfectly good strategy.'],
 ['是时候翻身了','Flip or Flop','翻身与星舰捕获','Flip & ship catch','两级都回来了。看来我要失业了。','Both stages home. There goes my job.']
]
export const modesU=[
 ['有手就行','EZ MODE','方向交给你，飞控兜底。理论上，有手就行。','You steer. Flight control covers the hard parts. In theory.'],
 ['看我操作','HOLD MY BEER','回收自动点火。方向、推力，交给你表演。','Auto-ignition on approach. You steer and brake.'],
 ['我就是飞控','I AM THE AUTOPILOT','飞控下班了。点火、姿态、推力都归你。','Flight control clocked out. Ignition, attitude and thrust are yours.']
]
export const chapters=[['征服天空','Into the sky'],['助推器归来','Bring the booster home'],['星舰归来','Bring the ship home']]
export const views=[
 ['整箭','Stack'],['星舰','Ship'],['栅格舵','Fins'],['引擎','Engines'],['仰望','Pad'],['海岸','Coast'],['高空','Aerial'],['同框','Stages'],['浪区','Surf'],['隔热瓦','Heat shield'],['星链 V3','Starlink V3'],['星链部署','Deployment']
]
export const mishaps={
 offcourse:['偏离航线','Off course','地球很大，航线很窄。','Big planet. Tiny corridor.'],
 pressure:['压力过载','Overloaded','你给空气的压力有点大。','Even air has its limits.'],
 window:['错过窗口','Window missed','好消息，窗户还在。','There goes our window seat.'],
 spin:['旋转失控','Uncontrolled spin','这个转场有点晕。','Going for a washing machine license?'],
 orbit:['错过轨道','Orbit missed','卫星的收货地址好像不在这。','Wrong address for that satellite.'],
 heat:['隔热失效','Overheated','刚才那句“问题不大”，我收回。','I take back “this is fine.”'],
 sea:['落入海中','Splashdown','恭喜解锁潜水艇。','Submarine unlocked.'],
 ignition:['未能点火','No ignition','发动机是选配吗？','Are the engines optional?'],
 tower:['成功接触塔架','Tower contacted','我说的是靠近它。','I said approach it.'],
 arm:['擦碰机械臂','Arm strike','接是接住了，散装的。','Delivered. Some assembly required.'],
 miss:['错过捕获区','Catch missed','塔架表示，没见过这枚火箭。','The tower disputes delivery.'],
 speed:['下降过快','Too fast','火箭确实停下来了。','Well, it did stop.'],
 drift:['横移过快','Too much drift','漂移很好，下次去赛道。','Great drift. Wrong sport.'],
 lean:['倾角过大','Excess tilt','意大利已经有斜塔了。','Pisa already has one of those.'],
 late:['进塔过晚','Late arrival','筷子刚夹到一团空气。','The chopsticks caught thin air.'],
 empty:['燃料耗尽','Out of fuel','这附近没有加油站。','No gas stations nearby.'],
 out:['飞出回收区','Out of range','导航正在重新规划路线。','Rerouting…']
}
export const medals=[
 ['wings','搭上火箭','Going up','完成首次升空','Complete liftoff'],
 ['chop','筷子大师','Chopstick pro','成功回收助推器','Catch a booster'],
 ['delivery','使命必达','Special delivery','部署 24 颗星链','Deploy 24 Starlinks'],
 ['diploma','双双到家','Double catch','完成全部八关','Graduate from all 8 missions'],
 ['hands','真·有手就行','First try. Really.','本难度某关首次挑战即成功','Pass a stage on your first attempt'],
 ['three','三好学生','Honor roll','单关拿下三星','Earn three stars in a mission'],
 ['newton','牛顿认证','Newton approved','在需要手动点火时忘记点火','Forget to ignite'],
 ['water','海洋探索者','Marine explorer','累计落海 5 次','Splash down 5 times'],
 ['tower','拆迁办主任','Demolition crew','累计撞塔 10 次','Hit a tower 10 times'],
 ['money','经费燃烧者','Burn rate','累计失利 50 次','Fail 50 attempts'],
 ['near','就差一点','So close','支点偏出容许半径不超过 0.1 m','Miss the catch radius by 0.1 m or less'],
 ['up','大力出奇迹','Going back up','回收末段点火后重新上升','Climb again during final approach'],
 ['needle','穿针引线','Thread the needle','成功捕获且偏差不超过 0.3 m','Catch within 0.3 m of center'],
 ['streak','一次过，没彩排','No rehearsals','同一难度从第 1 关连续过 8 关','Clear all 8 in order without failing'],
 ['star','全星毕业','Summa cum laude','在同一难度收集 24 星','Earn all 24 stars on one difficulty'],
 ['chief','飞控失业了','You’re fired','以最高难度毕业','Graduate on the hardest difficulty']
]
const saveKey='spaceu.career.1'
export const two=n=>String(n).padStart(2,'0')
export function defaultLanguage(languages){
 for(const s of languages||[]){
   if(/^zh([-_]|$)/i.test(s))return 'zh'
   if(/^en([-_]|$)/i.test(s))return 'en'
 }
 return 'en'
}
const mission=()=>({tries:0,stars:0,score:0,checks:[false,false,false],err:null,date:''})
const row=()=>({stages:Array.from({length:8},mission),stats:{attempts:0,failures:0,crash:0,water:0,fuel:0,late:0,tower:0},date:'',chain:0,losses:0})
export function fresh(){
 return {version:1,level:0,lang:'',name:'',id:Math.random().toString(36).slice(2,9).toUpperCase().padEnd(7,'0'),runs:[row(),row(),row()],badges:[],attempts:0,failures:0}
}
export function openLog(){
 try{
   const a=JSON.parse(loadSlot(saveKey))
   if(a?.version===1&&[0,1,2].includes(a.level)&&a.runs?.length===3&&a.runs.every(r=>r.stages?.length===8&&r.stages.every(v=>Array.isArray(v?.checks))&&r.stats)&&Array.isArray(a.badges)){
     if(embedded)a.name=''
     a.lang=['zh','en'].includes(a.lang)?a.lang:''
     a.badges=a.badges.filter(id=>medals.some(b=>b[0]===id))
     return a
   }
 }catch{}
 return fresh()
}
// Player-entered certificate text and photos stay in memory for this session.
export const saveLog=(log,seat=null)=>saveCareer(log,saveKey,seat)
export function readSeat(log){
 try{
   const a=JSON.parse(loadSlot('spaceu.round.1')),s=a?.s
   if(!s||s.done||!Number.isInteger(s.stage)||![0,1,2].includes(s.level)||
      !unlocked(log.runs[s.level],s.stage)||!Number.isFinite(s.t)||s.t<0||s.t>600)return null
   return a
 }catch{return null}
}
export {storePhoto,getPhoto} from './platform.js'
export const tally=r=>r.stages.reduce((a,s)=>a+s.stars,0)
export const passed=r=>r.stages.filter(s=>s.stars).length
export const nextStage=r=>Math.min(8,passed(r)+1)
// A diploma belongs to the displayed flight log, which may be different from
// the active one in the archive. Home always offers the highest earned step.
export const finishes=[
 ['银质','SILVER','#c9e1ff'],
 ['金质','GOLD','#ffda88'],
 ['黑金','BLACK GOLD','#efbb64']
]
// The selection, debrief and printed credential use the same three ranks.
export const ratings=[
 ['入门','EASY','左右修正，飞控帮你减速','Steer left or right. Auto-braking.','启航飞行员','Flight Cadet'],
 ['进阶','ADVANCED','自动点火，自己控制推力','Auto ignition. You control thrust.','领航飞行员','Flight Pilot'],
 ['专家','EXPERT','手动点火，掌控姿态和推力','Manual ignition, steering and thrust.','飞行指挥官','Flight Commander']
]
export function flightChoice(log,lang,level){
 const r=log.runs[level],i=+(lang==='en'),t=(z,e)=>pair(lang,z,e)
 const stage=r.date?1:nextStage(r)
 const status=r.date?t('已毕业 · 重飞','Replay'):stage>1?t('续飞 '+two(stage)+' 关','Resume '+two(stage)):t('起飞','Fly')
 return {stage,status,mode:modesU[level][i],rank:ratings[level][i],controls:ratings[level][2+i],
   award:finishes[level][i]+t('毕业证',' DIPLOMA'),color:finishes[level][2]}
}
export function challenge(log,lang,from){
 const t=(z,e)=>pair(lang,z,e),zh=lang==='zh'
 const rank=from??[2,1,0].find(i=>log.runs[i].date)
 if(rank==null||!log.runs[rank].date)return null
 const r=log.runs[rank]
 const carry=from==null&&log.level>rank&&log.runs[log.level].stats.attempts
 const skipGold=!rank&&log.runs[1].date&&!log.runs[2].date
 const level=carry?log.level:skipGold?2:Math.min(2,rank+1),next=log.runs[level]
 const grade=finishes[rank][+!zh],color=finishes[rank][2]
 if(rank===2){
   const stage=r.stages.findIndex(s=>s.stars<3)+1
   return {rank,level,grade,color,stage,kind:stage?'hunt':'share',
     tease:stage?t('最高难度已通关，来拿满星毕业证！','Expert cleared. Earn a perfect diploma!'):t('八关全三星，最高荣誉已到手。','Three stars on every mission. Top honors.'),
     label:stage?t('挑战 24 星全满','GO FOR ALL 24 STARS'):t('晒出毕业证','SHARE MY DIPLOMA'),
     detail:stage?t('第 '+two(stage)+' 关 · 还差 '+(24-tally(r))+' 星','MISSION '+two(stage)+'  /  '+(24-tally(r))+((24-tally(r))===1?' STAR LEFT':' STARS LEFT')):screenshots?t('全屏后截屏分享','Screenshot to share'):t('分享你的满星战绩','Share your perfect run')}
 }
 const stage=next.date?1:nextStage(next),started=!!next.stats.attempts&&!next.date
 const mode=modesU[level][+!zh]
 const target=finishes[level][+!zh]+t('毕业证',' DIPLOMA')
 const verb=next.date?t('再战','REPLAY'):started?t('继续','RESUME'):t('挑战','TRY')
 return {rank,level,stage,grade,color,kind:'promote',
   tease:next.date?t(target+'已获得，再飞一次？',target+' earned. Fly again?'):t('挑战更高难度，赢取'+target,'Step up for the '+target),
   label:zh?verb+'「'+mode+'」':verb+' “'+mode+'”',
   detail:(started?t('第 '+two(stage)+' 关  ·  ','M'+two(stage)+'  /  '):'')+ratings[level][zh?2:3]}
}
export function graduationStep(m){
 if(m.practice||!m.outcome?.won||afterWin(m).stage)return null
 const {log,lang,level}=m,step=challenge(log,lang,level)
 if(!step)return null
 const stars=tally(log.runs[level]),award=flightChoice(log,lang,level).award
 const claim=pair(lang,'领取'+(stars===24?'满星':'')+award,'Get '+(stars===24?'perfect ':'')+award)
 return {...step,claim:claim+'   ·   '+stars+'/24 ★'}
}
// The last missing star can be on any mission. Never replace a better record.
export function afterWin(m){
 const {stage,level,lang}=m,t=(z,e)=>pair(lang,z,e)
 if(m.outcome?.perfected)return {stage:0,label:t('领取满星毕业证','Get perfect diploma')}
 if(level===2&&m.hunting){
   const step=challenge(m.log,lang,level)
   if(step?.stage===stage)return {stage,label:t('再飞第 '+two(stage)+' 关 · 冲三星','Retry mission '+two(stage)+' for 3 stars')}
   if(step?.stage)return {stage:step.stage,label:t('追星挑战  ·  第 '+two(step.stage)+' 关','Star hunt  /  Mission '+two(step.stage))}
   if(step)return {stage:0,label:t('领取满星毕业证','Get perfect diploma')}
 }
 return stage===8?{stage:0,label:t('给我颁证','Get diploma')}:{stage:stage+1,label:t('下一关','Next flight')+'   '+two(stage+1)}
}
export const marks=r=>Math.round(r.stages.reduce((a,s)=>a+s.score,0)/8)
export const unlocked=(r,n)=>n>=1&&n<=8&&(n===1||!!r.stages[n-2].stars)
export const stamp=(d=new Date())=>[d.getFullYear(),two(d.getMonth()+1),two(d.getDate())].join('.')
// Only completed human attempts pass this gate. Replays never call it.
export function record(log,s,rose=false){
 const r=log.runs[s.level],n=s.stage,e=r.stages[n-1],w=r.stats
 if(!s.done||!unlocked(r,n))throw Error('Invalid result')
 const won=s.done==='win',date=stamp(),newBadges=[]
 const award=(key,ok)=>{if(ok&&!log.badges.includes(key)){log.badges.push(key);newBadges.push(key)}}
 const isBest=won&&(s.stars>e.stars||(s.stars===e.stars&&s.score>e.score))
 const firstPass=won&&!e.stars
 e.tries++;log.attempts++;w.attempts++
 if(won){
   r.losses=0
   r.chain=n===r.chain+1?n:n===1?1:0
   if(isBest)Object.assign(e,{score:s.score,stars:s.stars,checks:[true,!!s.precise,!!s.efficient],err:[4,8].includes(n)?s.err:null,date})
   if(n===8&&!r.date)r.date=date
   award('hands',e.tries===1)
   award('three',s.stars===3)
   award('wings',n===1);award('chop',n===4);award('delivery',n===5)
   award('diploma',n===8);award('needle',[4,8].includes(n)&&s.err<=.3)
   award('streak',r.chain===8);award('star',tally(r)===24);award('chief',n===8&&s.level===2)
 }else{
   r.chain=0;r.losses++
   w.failures++;log.failures++
   w.water+=+(s.done==='sea');w.tower+=+(s.done==='tower');w.fuel+=+(s.done==='empty')
   w.late+=+(['late','speed','window','ignition'].includes(s.done))
   w.crash+=+(['arm','speed','tower','lean','heat'].includes(s.done))
   award('newton',s.done==='ignition'||(!s.lit&&s.done==='speed'))
   award('near',s.done==='miss'&&[4,8].includes(n)&&s.err-[2.15,1.85,1.6][s.level]<=.100001)
 }
 award('up',rose)
 for(const [key,amount] of [['tower',10],['water',5]])award(key,log.runs.reduce((sum,v)=>sum+v.stats[key],0)>=amount)
 award('money',log.failures>=50)
 return {won,isBest,firstPass,newBadges}
}

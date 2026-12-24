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
   const a=JSON.parse(localStorage.getItem(saveKey))
   if(a?.version===1&&[0,1,2].includes(a.level)&&a.runs?.length===3&&a.runs.every(r=>r.stages?.length===8&&r.stats)&&Array.isArray(a.badges))return a
 }catch{}
 return fresh()
}
export function saveLog(log){
 const attempt=()=>localStorage.setItem(saveKey,JSON.stringify(log))
 try{attempt();return true}catch{
  // Thumbnails are optional. Prioritize scores when storage is almost full.
  try{for(let l=0;l<3;l++)for(let i=1;i<=8;i++)localStorage.removeItem(photoKey(l,i));attempt();return true}catch{return false}
 }
}
const photoKey=(level,stage)=>'spaceu.img.'+level+'.'+stage
export function storePhoto(l,n,data){try{if(data)localStorage.setItem(photoKey(l,n),data)}catch{}}
export function getPhoto(l,n){try{return localStorage.getItem(photoKey(l,n))||''}catch{return ''}}
export const tally=r=>r.stages.reduce((a,s)=>a+s.stars,0)
export const passed=r=>r.stages.filter(s=>s.stars).length
export const nextStage=r=>Math.min(8,passed(r)+1)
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

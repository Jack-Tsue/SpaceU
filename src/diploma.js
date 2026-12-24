// 4:5, self-contained artwork. A missing thumbnail must never block graduation.
import {courses, modesU, medals} from './career.js'

const W=1440,H=1800,TAU=Math.PI*2
const ink='#090c11',chalk='#f5f7fa',orange='#ff6b34',dim='#abb6c5'
const sans='"Helvetica Neue",Arial,"PingFang SC","Microsoft YaHei",sans-serif'
const mono='Menlo,Consolas,"Courier New",monospace'
const count=x=>Math.max(0,Math.round(Number(x)||0))
const two=n=>String(n).padStart(2,'0')
const clean=x=>String(x??'').replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').trim()

function thesis(stats={},failures,lang){
 const cn=lang==='zh'
 if(!failures)return cn
   ?['《论一次过的可复制性》','答辩现场，导师要求我再来一次。']
   :['Can a Perfect Run Be Reproduced?','My advisor would like to see me do it again.']
 const topics={
  water:['《大型运载火箭水下应用的可行性研究》','结论是，还是天上好。','Could a Rocket Be a Submarine?','The fish have asked us to stop.'],
  tower:['《论发射塔在火箭制动中的辅助作用》','刹得住。维修费另议。','Launch Towers as Emergency Brakes','Excellent stopping power. Terrible repair bill.'],
  fuel:['《关于在近地轨道开加油站的建议》','附录列出了所有推车失败的案例。','A Case for Gas Stations in Low Earth Orbit','Pushing the ship home has proven impractical.'],
  late:['《最佳点火时机的事后精确计算》','研究表明，应该在刚才。','Perfect Timing in Retrospect','The ideal moment was a moment ago.'],
  crash:['《火箭回收后零件数量增加的原因》','答辩委员会要求拼好再交。','Why Rockets Come Back in More Pieces','The committee prefers them fully assembled.']
 }
 const key=Object.keys(topics).sort((a,b)=>count(stats[b])-count(stats[a]))[0]
 if(count(stats[key]))return cn?topics[key].slice(0,2):topics[key].slice(2)
 return cn?['《论火箭的可重复使用与人的可重复尝试》','前 '+failures+' 次失败，现已全部列为参考文献。']
  :['Reusable Rockets, Relentless Pilots',(failures===1?'One failed attempt is':'All '+failures+' failed attempts are')+' listed in the bibliography.']
}

function flightNote(n,tries,zh){
 // The score reflects the best run. The note counts every run, including retries.
 const punchlines=[
  ['电梯坏了，我就坐了趟火箭。','The elevator was out. I took the rocket.'],
  ['我们分开以后，都有更高的追求。','We both needed a little space.'],
  ['导航说前方掉头，我真掉了。','The GPS said to make a U-turn. So I did.'],
  ['练了这么多年筷子，终于夹了个大的。','All those years of chopstick practice paid off.'],
  ['已送至近地轨道，麻烦给个五星。','Left in low Earth orbit. Please rate your delivery.'],
  ['微波炉禁止放金属，大气层没说。','No metal in the microwave. The sky said nothing.'],
  ['我躺平的时候，速度比上班还快。','My fastest work happens lying down.'],
  ['地球签收了。两件，没少。','Earth signed for both packages.']
 ]
 const first=tries===1
 if(zh)return [first?'一次过，没彩排。':'一次过。前 '+(tries-1)+' 次算彩排。',punchlines[n-1][0]]
 return [first?'First try. No rehearsals.':tries===2?'First try. One rehearsal.':'First try. Just '+(tries-1)+' rehearsals.',punchlines[n-1][1]]
}

export function drawCard(canvas,data){
 canvas.width=W
 canvas.height=H
 const c=canvas.getContext('2d')
 const zh=data.lang==='zh',tr=(cn,en)=>zh?cn:en
 const n=Math.min(8,count(data.stage)),grad=n===0,level=Math.min(2,count(data.level))
 const limit=grad?24:3,stars=Math.min(limit,count(data.stars))
 const tries=count(data.attempts),failures=count(data.failures),course=courses[n-1]
 const name=clean(data.name)||tr('匿名飞行员','Anonymous pilot')
 const serial=clean(data.serial),mode=clean(data.difficulty)||modesU[level][zh?0:1]
 const medal=grad?(stars===24?'star':level===2?'chief':'diploma')
  :stars===3?'three':({1:'wings',4:'chop',5:'delivery',8:'diploma'})[n]||(tries===1?'hands':null)
 const accolade=clean(data.achievement)||medals.find(m=>m[0]===medal)?.[zh?1:2]
 const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
 const stroke=(col,w=1)=>{c.strokeStyle=col;c.lineWidth=w;c.stroke()}
 const fill=col=>{c.fillStyle=col;c.fill()}
 const circle=(r,col,outline,width)=>{c.beginPath();c.arc(0,0,r,0,TAU);if(col)fill(col);if(outline)stroke(outline,width)}
 const path=(coords,col,edge,w=1)=>{
  c.beginPath()
  for(let i=0;i<coords.length;i+=2)i?c.lineTo(coords[i],coords[i+1]):c.moveTo(coords[0],coords[1])
  if(col){c.closePath();fill(col)}
  if(edge)stroke(edge,w)
 }
 const gradient=(x,y,x2,y2,colors)=>{
  const g=c.createLinearGradient(x,y,x2,y2)
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
  return g
 }
 const foil=(x,y,w,h)=>gradient(x,y,x+w,y+h,['#eaf1fa','#b8c4d3','#ffffff','#b4c3d8','#eef5ff'])
 function label(s,x,y,px,max,color=chalk,weight=600,align='left',family=sans,tracking=0){
  s=String(s)
  c.fillStyle=color
  c.textAlign=align
  c.textBaseline='alphabetic'
  c.font=weight+' '+px+'px '+family
  if('letterSpacing' in c)c.letterSpacing=tracking+'px'
  const width=c.measureText(s).width
  if(width>max)c.font=weight+' '+Math.max(px*.59,Math.floor(px*max/width))+'px '+family
  c.fillText(s,x,y,max)
 }
 function star(cx,cy,r,lit=true){
  const a=[]
  for(let i=0;i<10;i++){
   const t=i*TAU/10,d=(i%2?.46:1)*r
   a.push(cx+d*Math.sin(t),cy-d*Math.cos(t))
  }
  path(a,lit?orange:'#121921',lit?orange:'#82909e',2)
 }
 // The illustration doubles as the centerpiece of the embossed seal.
 function vehicle(){
  const silver=gradient(-19,0,19,0,['#8097ad','#ffffff','#aebfcd','#425874','#121f30'])
  c.beginPath();c.moveTo(0,-106);c.bezierCurveTo(-25,-80,-18,-65,-18,49)
  c.lineTo(18,49);c.bezierCurveTo(18,-65,25,-80,0,-106)
  fill(silver);stroke('#e9f2ff',2)
  for(const side of [-1,1]){
   c.save();c.scale(side,1)
   path([17,-67,29,-55,32,-37,18,-39],silver,'#e3eeff',1.7)
   path([18,-4,39,27,40,52,22,49,17,47],silver,'#e3eeff',1.7)
   c.restore()
  }
  for(let i=-51;i<47;i+=7)rect(-17,i,34,1,'#09132550')
  for(const x of [-11,0,11])path([x-4,52,x+4,52,x+5,58,x-5,58],'#aabcd2')
  for(const x of [-11,0,11])path([x-5,61,x+5,61,x,x?93:128],orange)
  path([-3,61,3,61,0,100],'#ffdda4')
 }

 rect(0,0,W,H,ink)
 let seed=8100+level*94+n
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const img=data.photo,pw=img?.naturalWidth||img?.width,ph=img?.naturalHeight||img?.height
 let drawn=false
 if(pw&&ph&&img.complete!==false){
  c.save();c.beginPath();c.rect(0,0,W,699);c.clip()
  const k=Math.max(W/pw,700/ph)
  try{c.drawImage(img,(W-pw*k)/2,(700-ph*k)/2,pw*k,ph*k);drawn=true}catch{}
  c.restore()
 }
 if(!drawn){
  rect(0,0,W,700,gradient(0,0,0,700,['#04070d','#112745','#465a77']))
  for(let i=0;i<480;i++){
   const w=.8+rnd()**4*2.3
   rect(rnd()*W,rnd()*500,w,w,'#ffffff96')
  }
  c.save()
  c.translate(465,2600)
  c.shadowBlur=63;c.shadowColor='#79b7ff'
  circle(2250,gradient(0,-2250,0,-1930,['#fcf6d6','#b2d7f7','#5f8eb9','#1d3954','#07101c']),'#e5edff',5)
  c.restore()
  c.save();c.translate(756,238);c.rotate(.89);c.scale(1.55,1.55);vehicle();c.restore()
 }
 rect(0,0,W,280,gradient(0,0,0,280,['#05090fec','#070d164d','#070d1600']))
 rect(0,265,W,440,gradient(0,265,0,705,['#090c1100','#090c1148','#090c11db','#090c11fa',ink]))
 // Fine security printing, kept away from the text.
 c.save();c.beginPath();c.rect(0,704,W,H-704);c.clip()
 for(let i=-900;i<W;i+=8)path([i,704,i+740,H],null,'#b0dafa06')
 for(let i=0;i<54;i++){
  c.beginPath()
  c.moveTo(-90,1435+4*i)
  c.bezierCurveTo(330,1150+i*12,990,1910-i*11,1530,1190+i*7)
  stroke('#acdeff13',1.5)
 }
 c.restore()
 c.strokeStyle='#d5e7fd40';c.lineWidth=1.5;c.strokeRect(32,32,W-64,H-64)
 for(const x of [32,W-32])for(const y of [32,H-32]){
  rect(x-10,y-1,20,2,'#d5e7fdb0');rect(x-1,y-10,2,20,'#d5e7fdb0')
 }
 c.save();c.translate(94,144);c.transform(1,0,-.16,1,0,0)
 label('Space',0,0,84,238,chalk,800,'left',sans,-3)
 label('U',Math.min(238,c.measureText('Space').width)+1,0,84,80,orange,900)
 c.restore()
 // Serial-based decorative stripes, not a machine-readable code.
 for(const ch of serial)seed=(Math.imul(seed,31)+ch.charCodeAt(0))>>>0
 for(let x=1345;x>988;){
  const w=2+Math.floor(rnd()*7)
  rect(x-w,83,w,40,'#f4f8ffec')
  x-=w+2+Math.floor(rnd()*5)
 }
 label(tr('学号 ','ID ')+serial,1347,164,29,535,chalk,600,'right',mono,1.2)
 rect(94,432,46,8,orange)
 label(grad?tr('火箭回收专业   /   08 OF 08','ROCKET RECOVERY   /   08 OF 08')
  :tr('任务认证   /   ','MISSION   /   ')+two(n)+' OF 08',162,448,33,732,chalk,600,'left',zh?sans:mono,2)
 const title=grad?tr('毕业证书','DIPLOMA'):clean(data.title)||course[zh?0:1]
 label(title,86,609,grad?161:134,820,foil(86,480,780,132),800,'left',sans,grad&&zh?17:-1)
 if(grad){
  for(let i=0;i<8;i++){
   const x=96+i*90
   rect(x,671,76,10,orange)
   rect(x,681,76,3,'#ffad68')
  }
 }else{
  for(let i=0;i<3;i++)star(119+75*i,687,30,i<stars)
  label(course[zh?2:3],350,700,39,538,'#c1cbda',500)
 }
 // Engraved flight patch. Rotate the rocket with each chapter.
 c.save()
 c.translate(1142,586)
 const iridescent=gradient(-185,-145,175,155,['#aebed3','#f8fff5','#a5ccdf','#e9e6ff','#94a6bf','#ffe3bb','#f7ffff','#8797ae'])
 c.shadowBlur=34;c.shadowColor='#03060cbd';c.shadowOffsetY=16
 circle(200,'#0e141d')
 c.shadowBlur=0;c.shadowOffsetY=0
 circle(194,iridescent,'#e8f7ff',2)
 circle(183,'#141b25','#00000070',1.5)
 circle(172,null,iridescent,2)
 for(let i=0;i<144;i++){
  c.rotate(TAU/144)
  rect(-1,174,2,i%6?4:8,'#cce5fa9a')
 }
 circle(145,iridescent)
 circle(139,gradient(-75,-146,65,136,['#37495e','#101f33','#050b13']))
 c.save()
 c.beginPath();c.arc(0,0,139,0,TAU);c.clip()
 for(let i=0;i<29;i++){
  c.beginPath();c.ellipse(0,0,178,70,TAU*i/29,0,TAU)
  stroke('#a6d3ff27',.85)
 }
 c.restore()
 c.rotate(-.55)
 c.beginPath();c.ellipse(0,0,165,38,0,0,TAU);stroke(iridescent,4)
 c.rotate(.55)
 c.rotate(grad?.55:[0,.15,.63,1.8,0,1.05,2.25,1.57,-.34][n])
 vehicle()
 c.restore()
 label(name,91,852,92,1228,chalk,700)
 label(grad?tr('完成全部八关，成功回收助推器与星舰，准予毕业。','Cleared all eight missions and brought both stages home.')
  :tr('已完成第 '+two(n)+' 关。','Mission '+two(n)+' complete. ')+course[zh?4:5],94,922,41,1250,'#becada',500)
 const rule=y=>{rect(94,y,1252,2,'#9cafc342');rect(94,y,63,3,orange)}
 rule(976)
 function stat(x,w,a,b,px=67){
  label(a,x,1044,30,w,dim,500,'left',zh?sans:mono,2)
  label(b,x,1135,px,w,chalk,700)
 }
 stat(94,231,tr('星级','STARS'),stars+' / '+limit)
 stat(360,212,grad?tr('平均分','AVG SCORE'):tr('得分','SCORE'),Math.min(100,count(data.score)))
 stat(602,201,tr('挑战次数','ATTEMPTS'),tries)
 stat(845,500,tr('难度','DIFFICULTY'),mode,zh?60:53)
 rule(1183)
 const [main,sub]=grad?thesis(data.stats||{},failures,data.lang):flightNote(n,tries,zh)
 label(grad?tr('毕业论文','THESIS'):tr('飞行手记','FLIGHT LOG'),94,1264,33,475,orange,600,'left',zh?sans:mono,3)
 label(accolade?tr('成就   /   ','BADGE   /   ')+accolade:tr('任务达成   /   ','PASSED   /   ')+two(n),1345,1264,33,712,'#d6e1ef',600,'right')
 label(main,zh&&grad?67:92,1360,59,1274,chalk,700)
 label(sub,94,1434,40,1235,'#bac9da',500)
 c.save();c.translate(96,1607);c.transform(1,0,-.15,1,0,0)
 label('I DID IT.',0,0,121,574,foil(0,-115,552,122),900,'left',sans,-3)
 for(let i=0;i<3;i++){
  const x=562+43*i
  path([x,-76,x+22,-76,x+50,-43,x+22,-10,x,-10,x+27,-43],[dim,'#e3eef7',orange][i])
 }
 label('CAN U?',1244,0,121,440,orange,900,'right',sans,-3)
 c.restore()
 rule(1663)
 label(tr('SpaceU    /    游戏成就认证','SpaceU    /    IN-GAME ACHIEVEMENT'),94,1732,31,892,dim,600,'left',zh?sans:mono,1)
 label(clean(data.date),1345,1732,33,391,chalk,600,'right',mono,2)
 return canvas
}

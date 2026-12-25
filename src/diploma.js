// 4:5, self-contained artwork. A missing thumbnail must never block graduation.
import {courses, modesU, medals, finishes, ratings} from './career.js'

const W=1440,H=1800,TAU=Math.PI*2
const ink='#090c11',chalk='#f5f7fa',orange='#ff6b34',dim='#abb6c5'
const sans='"Helvetica Neue",Arial,"PingFang SC","Microsoft YaHei",sans-serif'
const mono='Menlo,Consolas,"Courier New",monospace'
const serif='Georgia,"Songti SC","STSong","Noto Serif CJK SC",serif'
const count=x=>Math.max(0,Math.round(Number(x)||0))
const two=n=>String(n).padStart(2,'0')
const clean=x=>String(x??'').replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').trim()

function thesis(stats={},failures,lang){
 const cn=lang==='zh'
 if(!failures)return cn
   ?['《论一次过的可复制性》','答辩现场，导师要求我再来一次。']
   :['First Try. Can I Do It Again?','My advisor would like to see me do it again.']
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
 const medal=stars===3?'three':({1:'wings',4:'chop',5:'delivery',8:'diploma'})[n]||(tries===1?'hands':null)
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
 // Each edition is laid out in the native 1440 x 1800 sharing surface.
 function graduate(){
  const gold=level===1,black=level===2,light=!level,perfect=stars===24,white='#fff'
  const face=light?'#0a2342':gold?'#fff1d0':'#ffe4a3'
  const muted=light?'#334965':gold?'#d5c4a1':'#dac49d'
  const spot=light?'#1b559a':gold?'#ffd381':'#eab85e'
  const steel=['#7b94ae','#d5e8fc','#ffffff','#b7cee4','#e6f4ff']
  const palette=light?steel:gold?['#bc7c27','#ffdc87','#fff1c3','#e5a743','#fff0b6']:['#ba8240','#ffe19b','#fff2be','#d99532','#ffdc86']
  const metal=(x,y,w,h)=>gradient(x,y,x+w,y+h,palette)
  const plate=(x,y,w,h)=>rect(x,y,w,h,metal(x,y,w,h))
  const line=(x,y,X,Y,color,v=2)=>path([x,y,X,Y],null,color,v)
  const dot=(x,y,r,col)=>{c.beginPath();c.arc(x,y,r,0,TAU);fill(col)}
  const cross=(x,y,r,col)=>{
   path([x-r,y,x-r*.17,y-r*.16,x,y-r*1.44,x+r*.17,y-r*.16,x+r,y,x+r*.17,y+r*.16,x,y+r*1.44,x-r*.17,y+r*.16],col)
  }
  const oval=(x,y,rx,ry,angle,col,v=2)=>{c.beginPath();c.ellipse(x,y,rx,ry,angle,0,TAU);stroke(col,v)}
  const center=(s,y,px,w,color=face,weight=700,font=sans,tracking=0)=>label(s,720,y,px,w,color,weight,'center',font,tracking)
  const wordmark=(x,y,z,col)=>{
   c.save();c.translate(x,y);c.transform(z,0,-.18*z,z,0,0)
   label('SpaceU',0,0,80,305,col,800,'left',sans,-3);c.restore()
  }
  const grade=finishes[level][zh?0:1],title=tr('毕业证书','DIPLOMA')
  const rank=ratings[level][zh?4:5],englishRank=ratings[level][5].toUpperCase()
  const motto=perfect?tr('满星毕业','ALL 24 STARS'):tr('双级回收成功','BOTH STAGES HOME')
  let seed=3727
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function sky(ymax){
   for(let i=0;i<320;i++){
    const x=random()*1440,y=random()*ymax
    dot(x,y,random()*1.6+.5,i%4?'#fff6d866':'#ffffffba')
   }
  }
  // Engraved steel and gold miniatures. Local coordinates span the whole stage.
  function rocket(x,y,k,ship){
   c.save();c.translate(x,y);c.scale(k,k)
   const edge=palette[2],shadow=light?'#142237':'#312311'
   const skin=gradient(-33,0,33,0,[shadow,palette[3],edge,palette[1],palette[0],shadow,edge])
   const wings=gradient(-60,0,60,0,[palette[1],shadow,palette[3],edge,shadow,palette[0]])
   if(ship){
    for(const d of [-1,1]){
     c.save();c.scale(d,1)
     path([23,61,46,86,48,137,30,129],wings,edge,1.5)
     path([32,277,68,348,71,405,33,390],wings,edge,1.5)
     line(34,304,63,381,shadow,2);c.restore()
    }
    c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-19,26,-33,55,-33,112)
    c.lineTo(-33,403);c.lineTo(33,403);c.lineTo(33,112);c.bezierCurveTo(33,55,19,26,0,0)
    fill(skin);stroke(edge,1.6)
    path([1,4,13,28,23,77,25,112,25,402,7,402,7,115,4,40],shadow+'d0')
    for(let j=0;j<23;j++)rect(-32,111+j*12.7,63,1.5,shadow+'99')
    for(const i of [-21,0,21])path([i-6,403,i+6,403,i+9,418,i-9,418],wings,edge,1)
    rect(-20,109,22,6,shadow)
   }else{
    rect(-33,0,66,500,skin)
    for(let j=0;j<35;j++)rect(-33,41+j*12.7,66,1.5,shadow+'a6')
    for(let j=0;j<7;j++)rect(-30+j*9,6,6,15,shadow)
    for(const j of [26,32,78,315,461,488])rect(-33,j,66,3,shadow)
    for(const d of [-1,1]){
     c.save();c.scale(d,1)
     path([27,30,68,20,66,32,28,43],wings,edge,1.2)
     for(let i=0;i<7;i++)line(32+i*5,31-i,32+i*5,38-i,shadow,1.7)
     rect(24,74,3,386,edge);rect(27,74,2,386,shadow)
     path([30,338,40,385,40,463,30,466],skin,edge,1.3)
     c.restore()
    }
    for(let i=-3;i<=3;i++)rect(i*9-3,499,6,8,palette[1])
   }
   c.restore()
  }
  function silverEdition(){
   rect(0,0,W,H,gradient(0,830,1380,1710,perfect?['#9ee5fb','#dcffff','#fbf5ff','#cccbf8','#e7fbff']:['#b6cbe0','#eef6ff','#f5fafe','#bccfe2','#eff6ff']))
   for(let j=0;j<300;j++)rect(0,810+random()*990,W,1,'#283e5909')
   c.save();path([0,0,W,0,W,684,0,847,0,0],null);c.clip()
   rect(0,0,W,850,gradient(0,0,0,810,['#071529','#103f70','#99bcda']))
   const pic=data.pad
   if(pic?.width&&pic?.height&&pic.complete!==false){
    const k=Math.max(1580/pic.width,856/pic.height)
    c.drawImage(pic,1040-pic.width*k*.5,0,pic.width*k,pic.height*k)
    rect(0,0,W,850,gradient(0,0,W,0,['#061429','#071b33f7','#0b224fe6','#102e565c','#20527915','#112d5033']))
    rect(0,0,W,320,gradient(0,0,0,320,['#091529dd','#06162900']))
   }else{
    sky(680);rocket(1058,110,.60,true);rocket(1058,354,.60,false)
    for(let i=0;i<40;i++)line(1058+(random()-.5)*34,655,1058+(random()-.5)*94,794,'#fff6ce9b',3)
   }
   for(const r of [253,262,368])oval(1060,415,r,r,0,'#dfedff45',2)
   for(let j=0;j<72;j++){
    const a=j*TAU/72
    line(1060+368*Math.cos(a),415+368*Math.sin(a),1060+(j%6?377:390)*Math.cos(a),415+(j%6?377:390)*Math.sin(a),'#ffffff6b',2)
   }
   for(let j=-9;j<=9;j++)rect(1350-(j%3?19:41),378+j*28,j%3?19:41,2,'#eefaffbb')
   line(1060,85,1060,152,'#ffffffcc');line(1029,119,1091,119,'#ffffffcc')
   c.restore()
   path([0,846,W,683,W,703,0,866],metal(0,780,W,0))
   line(0,875,W,712,spot,2)
   wordmark(81,130,1,white)
   label('FLIGHT 16',425,116,34,390,white,600,'left',mono,2)
   plate(86,249,62,7)
   label(grade+'   /   '+mode,175,270,44,618,white,700,'left',sans,1)
   label(title,76,461,155,706,metal(70,342,636,122),800,'left',sans,zh?6:-2)
   label(tr('完成全部八关，双级回收成功。','Eight missions. Both stages home.'),86,548,43,708,chalk,550)
   rect(87,626,322,76,'#e9f5ff')
   label(perfect?tr('满星毕业','ALL 24 STARS'):tr('入门  /  08 关','EASY  /  08'),248,678,40,291,'#0b274b',800,'center',zh?sans:mono,2)
   for(let j=0;j<4;j++)path([437+32*j,702,453+32*j,702,488+32*j,626,472+32*j,626],j<3?'#c1ddfc80':'#f0f8ff')
   label(zh?rank+'    /    '+englishRank:englishRank,88,916,33,765,spot,700,'left',zh?sans:mono,3)
   label(name,82,1022,99,perfect?778:1060,face,800)
   if(!perfect){
    for(let i=0;i<6;i++){
     const x=1224+20*i
     path([x,935,x+10,935,x-32,1017,x-42,1017],spot+(i===5?'ee':'62'))
    }
   }
  }
  function laurels(x,y){
   for(const side of [-1,1]){
    c.save();c.translate(x,y);c.scale(side,1)
    const leaf=metal(420,-140,158,279)
    c.beginPath();c.moveTo(416,134);c.bezierCurveTo(557,94,602,-22,529,-159);stroke(leaf,4)
    for(let j=0;j<12;j++){
     const a=j*.16-.94
     const x=353+206*Math.cos(a),y=-41-206*Math.sin(a)
     c.save();c.translate(x,y);c.rotate(-a)
     for(const d of [-1,1]){
      c.save();c.scale(d,1);c.beginPath();c.moveTo(1,3)
      c.bezierCurveTo(3,-17,16,-23,28,-40);c.bezierCurveTo(29,-20,24,-6,1,3)
      fill(leaf);c.restore()
     }
     c.restore()
    }
    c.restore()
   }
  }
  function goldEdition(){
   rect(0,0,W,H,gradient(0,0,0,H,perfect?['#19101f','#56301a','#23150b','#190f09','#090607']:['#050f23','#173553','#0e213b','#0a162b','#040e20']))
   sky(690)
   for(let j=0;j<27;j++)oval(720,350,470+j*11,290+j*2.3,-.19,'#d9ab5716',1.4)
   for(let j=0;j<32;j++){
    oval(720,1955,903-j*7,539-j*4,.22,'#ffdf8a12',1.5)
    oval(720,1955,903-j*7,539-j*4,-.22,'#ffdf8a12',1.5)
   }
   c.save();c.translate(720,perfect?332:350);if(perfect)c.scale(.955,.955)
   for(let i=0;i<120;i++){
    c.rotate(TAU/120);rect(-1,241,2,i%5?8:23,'#eac7798a')
   }
   circle(232,metal(-140,-230,230,400));circle(223,'#060e1e')
   circle(214,null,'#ffde9c',2);circle(193,gradient(0,-200,0,190,['#102034','#644221','#ffda80','#855027','#251f1e']))
   c.save();c.beginPath();c.arc(0,0,193,0,TAU);c.clip()
   for(let i=0;i<33;i++)rect(-200,-90+i*9,400,3,'#2e1f1494')
   circle(132,'#09152b')
   for(let i=0;i<12;i++)oval(0,0,127-i*5,128,.27,'#ffe89425',1.5)
   c.restore()
   for(const d of [-1,1]){
    c.save();c.scale(d,1)
    // Swept, articulated catch arms double as pilot wings.
    for(let i=0;i<5;i++){
     const x=605-i*51,y=-98+i*53
     path([235,y,x,y,x-51,y+39,226,y+39],metal(228,y,x-228,30))
     line(248,y+32,x-47,y+32,'#432400',1.6)
    }
    path([22,-130,135,-91,154,-70,263,-26,257,1,139,-46,111,-76,22,-106],metal(22,-130,185,90),'#fff2ba',1.6)
    path([20,-117,113,-82,139,-54,251,-15,247,-10,135,-49,107,-74,20,-106],'#4a2a11')
    dot(137,-69,13,'#ffe8ae');dot(137,-69,7,'#8d5c20')
    c.restore()
   }
   rocket(0,-151,.63,false)
   c.restore()
   wordmark(94,136,.81,chalk)
   label('FLIGHT 16',1343,126,35,296,face,600,'right',mono,3)
   center(grade+'    /    '+mode,655,43,900,spot,700,sans,3)
   center(title,795,139,989,metal(340,666,740,143),800,serif,zh?21:5)
   laurels(720,914)
   center(zh?rank+'    /    '+englishRank:englishRank,868,34,896,face,600,zh?sans:serif,3)
   center(name,973,94,883,white,700)
   center(tr('八关全通','8 OF 8')+'    /    '+motto,1038,37,775,muted,600,sans,1.8)
   c.strokeStyle=metal(0,0,W,H);c.lineWidth=4;c.strokeRect(32,32,W-64,H-64)
   c.strokeStyle='#f5d89294';c.lineWidth=1.5;c.strokeRect(46,46,W-92,H-92)
   for(const x of [45,W-45])for(const y of [45,H-45]){
    c.save();c.translate(x,y);c.scale(x>720?-1:1,y>900?-1:1)
    path([0,116,10,63,10,10,63,10,116,0,0,0],metal(0,0,75,90))
    cross(21,21,10,face);c.restore()
   }
  }
  function blackEdition(){
   rect(0,0,W,H,'#050506')
   for(let j=0;j<6;j++){
    const x=400+j*184
    path([x,0,W,0,W,830,x-595,930],gradient(x-270,260,x,390,['#090909','#171615','#080707']))
   }
   sky(716)
   // A thin, backlit planetary limb behind the two recovered stages.
   c.save();c.translate(1090,422)
   for(let i=30;i>0;i--)circle(259+i*3,null,'#f4932107',12)
   circle(263,gradient(-170,-172,65,207,['#d38e2f','#472e17','#1c1612','#050409','#080708']))
   circle(262,null,metal(-221,-171,315,166),4)
   c.translate(6,8)
   circle(256,gradient(-191,-213,134,217,['#563318','#181311','#09090c','#09090c']))
   c.restore()
   for(let j=0;j<14;j++)oval(1078,471,245+j*8,406+j*13,.54,j===0?'#ffe291':'#f0bc621f',j===0?3:1.5)
   for(let j=0;j<4;j++)oval(1054,461,468+10*j,97+19*j,-.66,j===0?'#f8c971b3':'#e2b86042',1.7)
   for(const [x,y] of [[876,233],[1140,133],[1306,599],[760,665],[813,525],[1318,203]])cross(x,y,12,'#fff5c3')
   rocket(986,174,perfect?1.045:1.14,false)
   rocket(1168,237,perfect?1.045:1.13,true)
   for(let i=0;i<49;i++){
    const k=i/48
    c.beginPath();c.moveTo(-40,728+130*k)
    c.bezierCurveTo(523,944+136*k,1114,840+174*k,1480,498+320*k)
    stroke(i?'#ecb45552':'#ffe2a4',i?1.2:4)
   }
   rect(0,815,W,206,gradient(0,815,0,1021,['#05050600','#050506ed','#050506']))
   wordmark(85,138,1,face)
   label('FLIGHT 16',432,121,34,339,face,600,'left',mono,2)
   for(let j=0;j<3;j++)path([91+49*j,282,116+49*j,282,144+49*j,218,119+49*j,218],metal(92,219,170,58))
   label(grade,264,272,52,450,face,800,'left',sans,zh?5:2)
   label(title,77,460,151,681,metal(90,295,659,171),800,'left',sans,zh?5:-1)
   label(mode,87,559,55,660,white,700,'left',sans,1)
   label(tr('八关全通','8 OF 8')+'   /   '+motto,88,641,37,661,spot,600)
   label(zh?rank+'    /    '+englishRank:englishRank,89,916,33,782,spot,700,'left',zh?sans:mono,3)
   label(name,83,1020,102,perfect?780:1080,chalk,750)
   if(!perfect){
    for(let i=0;i<3;i++){
     const x=1246+42*i
     path([x,951,x+22,951,x-9,1015,x-31,1015],metal(x-42,952,76,64))
    }
   }
  }
  if(light)silverEdition()
  else if(gold)goldEdition()
  else blackEdition()
  // A 24-star distinction is earned separately in each edition. Its halo
  // and seal are baked into the artwork so they survive a still screenshot.
  if(perfect){
   const colors=light?['#75fcff','#fff','#9fcbff','#dfc2ff','#fff','#87efff']:
    gold?['#ffd376','#fffdd4','#ffe9a1','#ffb349','#fff5bf']:['#cc8b27','#ffffed','#ffcf66','#e7872b','#ffc250']
   const halo=gradient(77,114,1290,665,colors)
   const [x,y,rx,ry]=light?[1070,397,249,249]:gold?[720,332,239,239]:[1080,418,278,350]
   c.save();c.translate(x,y)
   if(black)c.rotate(.28)
   const arc=light?'#152b4c85':gold?'#090d16de':'#140e04c9'
   oval(0,0,rx,ry,0,arc,48)
   for(const gap of [-25,25])oval(0,0,rx+gap,ry+gap,0,halo,2.5)
   for(let i=0;i<96;i++){
    const a=i*TAU/96
    line((rx+28)*Math.sin(a),(ry+28)*Math.cos(a),(rx+(i%4?34:41))*Math.sin(a),(ry+(i%4?34:41))*Math.cos(a),halo,2)
   }
   for(let i=0;i<24;i++){
    const a=i*TAU/24,X=rx*Math.sin(a),Y=-ry*Math.cos(a)
    const z=i%6===0?20:i%3===0?18:14
    const vertices=[]
    for(let j=0;j<10;j++){
     const b=j*TAU/10,r=j%2?z*.44:z
     vertices.push(X+r*Math.sin(b),Y-r*Math.cos(b))
    }
    path(vertices,colors[i%colors.length],white,1.8)
    if(i%6===0){
     line(X-55,Y,X+55,Y,'#ffffffa1',2)
     cross(X,Y,z*1.24,'#ffffffe0')
    }
   }
   c.restore()
   if(!gold){
    c.save();c.translate(1164,951);c.transform(1,0,-.24,1,0,0)
    const foil=gradient(-190,-32,205,14,colors)
    path([-191,-59,190,-59,190,59,-191,59],light?'#0d274b':foil)
    for(let i=0;i<3;i++)rect(-253+20*i,-59,11,118,light?spot:foil)
    label(tr('满星荣誉','HONORS'),33,20,55,271,light?foil:'#1f160e',850,'center',sans,3)
    cross(-132,0,30,light?'#b3fbff':'#201406')
    c.restore()
   }
   for(const x of [0,W])for(const y of [0,H]){
    c.save();c.translate(x,y);c.scale(x?-1:1,y?-1:1)
    path([0,0,251,0,208,15,15,15,15,199,0,254],halo)
    path([26,26,74,26,26,74],halo)
    c.restore()
   }
   c.strokeStyle=halo;c.lineWidth=6;c.strokeRect(9,9,W-18,H-18)
  }
  const scores=[
   [tr('累计星级','STARS'),stars+' / 24'],[tr('平均分','AVG SCORE'),Math.min(100,count(data.score))],
   [tr('飞行次数','ATTEMPTS'),tries],[tr('失败次数','FAILURES'),failures]
  ]
  const [main,sub]=perfect&&black?
    [tr('《论飞控失业的必然性》','On the Obsolescence of Autopilot'),tr('八关，二十四星。Elon，该给我 Offer 了。','Eight missions. All 24 stars. Elon, where’s my offer?')]:
    thesis(data.stats||{},failures,data.lang)
  const kind=tr('游戏成就认证','IN-GAME ACHIEVEMENT'),when=clean(data.date)
  const paper=tr('毕业论文','THESIS')
  const counts=data.missionStars
  function ratingRow(x,y,step,r,numbers){
   if(counts?.length!==8)return
   for(let i=0;i<8;i++){
    const u=x+step*i
    if(numbers)label(two(i+1),u,y-30,29,88,muted,600,'center',mono,2)
    for(let j=0;j<3;j++){
     const on=j<counts[i],a=[]
     for(let k=0;k<10;k++){
      const t=k*TAU/10,d=k%2?r*.44:r
      a.push(u+(j-1)*r*2.26+d*Math.sin(t),y-d*Math.cos(t))
     }
     path(a,on?spot:muted+'13',on?spot:muted+'ac',1.6)
    }
   }
  }
  function dataPoint(j,x,y,px,width,align='center'){
   const [caption,value]=scores[j]
   label(caption,x,y,33,width,muted,550,align,zh?sans:mono,1.4)
   label(value,x,y+px+13,px,width,j===0?spot:face,720,align,gold?serif:sans)
  }
  function signature(x,y,scale,a,b){
   c.save();c.translate(x,y);c.transform(scale,0,-.16*scale,scale,0,0)
   label('I DID IT.',-78,0,114,535,a,900,'right',sans,-3)
   for(let j=-1;j<=1;j++){
    const x=j*37-21
    path([x,-71,x+20,-71,x+44,-40,x+20,-8,x,-8,x+23,-40],b)
   }
   label('CAN U?',89,0,114,530,b,900,'left',sans,-3)
   c.restore()
  }
  if(light){
   // Perforated flight stub. The eight numbered groups correspond to the
   // individual mission marks rather than a decorative strip of stars.
   rect(89,1066,1262,2,spot+'80')
   for(let j=0;j<4;j++){
    const x=[88,472,777,1093][j]
    if(j)rect(x-52,1100,2,100,spot+'59')
    dataPoint(j,x,1123,65,j?240:296,'left')
   }
   rect(87,1234,1266,116,'#ffffff66')
   for(let j=1;j<8;j++)rect(87+158.25*j,1257,2,71,spot+'38')
   ratingRow(166,1314,158.25,16.8,true)
   for(let j=0;j<45;j++)rect(44+30.5*j,1390,14,2,spot+'a1')
   for(const x of [0,W])dot(x,1391,27,'#0c2747')
   label(paper,88,1461,34,247,spot,700,'left',zh?sans:mono,3)
   label(main,zh?297:281,1463,49,1050,face,700)
   label(sub,88,1532,40,1254,muted,520)
   rect(0,1580,W,220,gradient(0,1580,W,1759,['#071833','#0d3862','#0c213c']))
   rect(0,1580,W,5,metal(0,1580,W,0))
   signature(393,1694,.54,white,perfect?'#89f3ff':'#b4dbff')
   label(kind,86,1750,28,705,'#ccdaee',550,'left',zh?sans:mono,2.7)
   line(802,1631,802,1752,'#b4c9df80',2)
   label(serial,1351,1671,38,485,white,600,'right',mono,1.2)
   label(when,1351,1742,38,480,'#ccdaee',500,'right',mono,2)
  }else if(gold){
   // A formal double-ruled flight commission with a centred citation.
   for(const y of [1084,1347]){
    for(const d of [-1,1]){
     line(720+d*43,y,720+d*619,y,spot+'a1',2)
     line(720+d*68,y+6,720+d*580,y+6,spot+'6f',1)
    }
    cross(720,y,16,face)
   }
   for(let i=0;i<4;i++){
    if(i)cross(720+(i-2)*304,1182,8,spot)
    dataPoint(i,264+i*304,1150,68,277)
   }
   ratingRow(181,1289,154,17,false)
   center(paper,1415,33,580,spot,600,zh?sans:serif,6)
   center(main,1492,56,1201,face,700,serif)
   center(sub,1558,39,1201,'#e3d5b7',540)
   for(const d of [-1,1]){
    line(720+420*d,1631,720+615*d,1631,spot+'ab')
    cross(720+455*d,1631,12,spot)
   }
   signature(722,1662,.68,face,spot)
   label(kind+'   /   '+serial,96,1730,29,908,muted,600,'left',zh?sans:mono,1.3)
   label(when,1342,1730,32,330,muted,600,'right',mono,1)
  }else{
   // The commander's black panel has a 24-division instrument bezel.
   for(const y of [1062,1371]){
    rect(88,y,1264,1.8,spot+'89');rect(88,y,107,5,metal(88,y,107,5))
   }
   c.save();c.translate(226,1217)
   circle(137,'#20190fcc',spot+'6e',2);circle(115,'#070708',spot+'6e',2)
   for(let j=0;j<24;j++){
    c.beginPath();c.arc(0,0,126,TAU*(j+.084)/24-Math.PI/2,TAU*(j+.916)/24-Math.PI/2)
    stroke(j<stars?spot:'#44392c',13)
   }
   label(stars+' / 24',0,7,53,193,face,800,'center')
   label(tr('星级','STARS'),0,59,30,200,spot,650,'center',zh?sans:mono,2)
   c.restore()
   for(let i=1;i<=3;i++){
    if(i!==1)rect(410+(i-1)*315,1102,1.5,100,spot+'63')
    dataPoint(i,568+(i-1)*315,1123,62,279)
   }
   ratingRow(466,1313,118,14.25,true)
   rect(89,1420,6,158,metal(88,1420,6,158))
   label(paper,125,1445,31,436,spot,650,'left',zh?sans:mono,3)
   label(main,zh?106:125,1517,56,1228,face,700)
   label(sub,125,1579,39,1221,muted,540)
   for(let j=0;j<19;j++)oval(1000,1970,921,265+j*5,-.19,'#d1a05222',1.8)
   signature(427,1706,.6,face,spot)
   label(serial,1350,1666,36,470,face,650,'right',mono,2)
   label(when,1350,1730,34,468,muted,600,'right',mono,3)
   label(kind,88,1750,27,798,muted,540,'left',zh?sans:mono,3)
  }
 }
 if(grad){graduate();return canvas}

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
 label(tr('任务认证   /   ','MISSION   /   ')+two(n)+' OF 08',162,448,33,732,chalk,600,'left',zh?sans:mono,2)
 const title=clean(data.title)||course[zh?0:1]
 label(title,86,609,134,820,foil(86,480,780,132),800,'left',sans,-1)
 for(let i=0;i<3;i++)star(119+75*i,687,30,i<stars)
 label(course[zh?2:3],350,700,39,538,'#c1cbda',500)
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
 c.rotate([0,.15,.63,1.8,0,1.05,2.25,1.57,-.34][n])
 vehicle()
 c.restore()
 label(name,91,852,92,1228,chalk,700)
 label(tr('已完成第 '+two(n)+' 关。','Mission '+two(n)+' complete. ')+course[zh?4:5],94,922,41,1250,'#becada',500)
 const rule=y=>{rect(94,y,1252,2,'#9cafc342');rect(94,y,63,3,orange)}
 rule(976)
 function stat(x,w,a,b,px=67){
  label(a,x,1044,30,w,dim,500,'left',zh?sans:mono,2)
  label(b,x,1135,px,w,chalk,700)
 }
 stat(94,231,tr('星级','STARS'),stars+' / '+limit)
 stat(360,212,tr('得分','SCORE'),Math.min(100,count(data.score)))
 stat(602,201,tr('挑战次数','ATTEMPTS'),tries)
 stat(845,500,tr('难度','DIFFICULTY'),mode,zh?60:53)
 rule(1183)
 const [main,sub]=flightNote(n,tries,zh)
 label(tr('飞行手记','FLIGHT LOG'),94,1264,33,475,orange,600,'left',zh?sans:mono,3)
 label(accolade?tr('成就   /   ','BADGE   /   ')+accolade:tr('任务达成   /   ','PASSED   /   ')+two(n),1345,1264,33,712,'#d6e1ef',600,'right')
 label(main,92,1360,59,1274,chalk,700)
 label(sub,94,1434,40,1235,'#bac9da',500)
 c.save();c.translate(96,1607);c.transform(1,0,-.15,1,0,0)
 label('I DID IT.',0,0,121,574,foil(0,-115,552,122),900,'left',sans,-3)
 for(let i=0;i<3;i++){
  const x=611+43*i
  path([x,-76,x+22,-76,x+50,-43,x+22,-10,x,-10,x+27,-43],[dim,'#e3eef7',orange][i])
 }
 label('CAN U?',1244,0,121,440,orange,900,'right',sans,-3)
 c.restore()
 rule(1663)
 label(tr('SpaceU    /    游戏成就认证','SpaceU    /    IN-GAME ACHIEVEMENT'),94,1732,31,892,dim,600,'left',zh?sans:mono,1)
 label(clean(data.date),1345,1732,33,391,chalk,600,'right',mono,2)
 return canvas
}

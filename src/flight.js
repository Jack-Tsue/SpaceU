export const dt=1/120
export const clip=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
export const modes=[
 {name:'辅助回收',info:'只需左右修正。飞控负责减速和前后对准。',x:-14,z:0,vx:.48,vz:0,h:118,v:-18,tank:16,rad:2.15,drift:1.8,sink:4.5,tilt:4.8},
 {name:'手动推力',info:'发动机已点火。控制两个方向和垂直推力。',x:-14,z:6,vx:.85,vz:-.32,h:155,v:-21,tank:19,rad:1.85,drift:1.55,sink:4,tilt:4},
 {name:'全手动',info:'自由下落。自行点火、减速，控制两个方向。',x:-16,z:8,vx:1.1,vz:-.45,h:268,v:-26,tank:14.5,rad:1.6,drift:1.3,sink:3.5,tilt:3.6}
]
// Gameplay approximations for the final upright approach after the ship flip.
// h is the catch point's height above the arms for both vehicles.
const shipStarts=[
 {x:-13,z:0,vx:.64,vz:0,h:109,v:-17},
 {x:-12,z:5,vx:.81,vz:-.28,h:142,v:-20},
 {x:-14.6,z:6.5,vx:1.04,vz:-.42,h:249,v:-25}
]
const shipLength={pin:14,tail:39,nose:13.1}
export function initial(level,isShip=false){
 const {x,z,h,v,vx,vz}=isShip?shipStarts[level]:modes[level]
 const tank=modes[level].tank
 return {level,isShip,x,z,h,v,vx,vz,fuel:tank,lit:level!==2,ax:0,az:0,rx:0,rz:0,power:level===2?0:level===1?(isShip?.417:.45):.5,t:0,arm:0,done:'',score:0}
}
export function measures(s){
 const m=modes[s.level], pin=s.isShip?shipLength.pin:30
 const px=s.x+pin*s.ax,pz=s.z+pin*s.az,dx=s.vx+pin*s.rx,dz=s.vz+pin*s.rz
 const error=Math.hypot(px,pz),drift=Math.hypot(dx,dz),angle=Math.hypot(s.ax,s.az)*57.296,down=Math.max(0,-s.v)
 // Include part of the ship's aerodynamic braking after ignition.
 const brake=s.isShip?27.4+(s.lit?.00095*down*down:0):24
 const stopping=down*down/brake+((s.isShip?.19:.23)*(1-s.power)+.09)*down
 const guide=Math.min(23,Math.sqrt(Math.max(0,s.h)*3.1+3.5))
 const over=Math.max(Math.abs(s.z-(s.isShip?shipLength.tail-shipLength.pin:34)*s.az),Math.abs(pz))
 return {px,pz,dx,dz,angle,error,drift,stopping,guide,over,aligned:error<m.rad&&drift<m.drift&&angle<m.tilt}
}
export function step(s,u,delta=dt){
 if(s.done)return
 const m=modes[s.level],easy=s.level===0
 s.t+=delta
 if(u.fire&&s.fuel>0)s.lit=true
 const target=measures(s).guide
 const thrust=(s.isShip?23.5:21.6)+1.4*(1-s.fuel/m.tank)
 const balance=9.81/thrust
 let wanted=easy?(9.81+1.6+(-target-s.v)*1.8)/thrust:balance+(u.gas||0)*(u.gas>0?1-balance:balance-.135)
 if(!easy&&s.lit&&Math.abs(s.v)<4.1&&u.gas){
   const f=.27+.73*clip((Math.abs(s.v)-2.4)/1.7)
   wanted=balance+(wanted-balance)*f
 }
 if(!s.lit||s.fuel<=0)wanted=0
 s.power+=(clip(wanted)-s.power)*(1-Math.exp(-delta*(s.power>wanted?9:6)*(s.isShip?1.18:1)))
 s.fuel=Math.max(0,s.fuel-delta*s.power*thrust/9.81)
 // Damped attitude servos, with weaker fins before ignition.
 const len=Math.max(1,Math.hypot(u.x||0,u.z||0))
 for(const k of ['x','z']){
   const a='a'+k,r='r'+k,v='v'+k
   let stick=(u[k]||0)/len
   if(easy&&k==='z')stick=0
   let aim=stick*(easy?.129:.155)*(s.isShip?1.08:1)
   if(easy)aim-=s[v]*(stick?.015:.058)
   if(easy&&k==='z')aim-=s.z*.025
   const omega=s.isShip?(s.lit?7.15:4.1):(s.lit?5.6:3.2)
   s[r]+=(omega*omega*(clip(aim,-.168,.168)-s[a])-1.85*omega*s[r])*delta
   s[a]+=s[r]*delta
 }
 const a=s.power*thrust, slip=s.lit?0:s.isShip?4.15:3.5
 const wind=(easy?.037:.13)*Math.sin(s.t*1.31+.4)
 const drag=(s.isShip?.00052:.00038)*Math.abs(s.v)
 s.vx+=((a+slip)*s.ax+wind-(.08+drag)*s.vx)*delta
 s.vz+=((a+slip)*s.az+.5*wind-(.08+drag)*s.vz)*delta
 s.v+=(a*Math.sqrt(1-s.ax*s.ax-s.az*s.az)-9.81-drag*s.v)*delta
 s.h+=s.v*delta;s.x+=s.vx*delta;s.z+=s.vz*delta
 const p=measures(s)
 let collide=false,contact=false
 // Check the hull section at arm height, then the ends against the tower.
 const tail=s.isShip?shipLength.tail:66
 const aft=s.x-(s.isShip?shipLength.tail-shipLength.pin:34)*s.ax
 const forward=s.isShip?p.px+shipLength.nose*s.ax:p.px
 const crossX=p.px-s.h*s.ax,crossZ=p.pz-s.h*s.az
 const inReach=crossX>-10&&crossX<9
 if(s.h<=tail+3&&Math.max(aft,crossX)>8.8&&Math.abs(crossZ)<12)collide=true
 if(s.h<tail+46&&Math.max(aft,forward)>13&&Math.abs(s.z)<12)collide=true
 if(s.h<9&&s.h>0&&inReach&&Math.abs(crossZ)<2.8&&Math.abs(crossX)<4.9)s.arm=clip(s.arm+delta*1.75)
 else s.arm=clip(s.arm-delta*1.75)
 if(s.h<tail&&s.h>0&&inReach&&Math.abs(crossZ)>4.65-s.arm*3.3&&Math.abs(crossZ)<13)contact=true
 if(collide)s.done='tower'
 else if(contact)s.done='arm'
 else if(s.h<=0){
   s.h=0
   s.done= p.error>m.rad?'miss':-s.v>m.sink?'speed':p.drift>m.drift?'drift':p.angle>m.tilt?'lean':s.arm<.93?'late':'caught'
   if(s.done==='caught'){
     s.score=Math.round(100-18*p.error/m.rad-12*p.drift/m.drift-10*Math.abs(-s.v-1.6)/m.sink-9*p.angle/m.tilt-4*(1-s.fuel/m.tank))
     s.arm=1
   }
 }else if(s.h>(s.isShip?shipStarts[s.level].h:m.h)+40||Math.abs(s.x)>63||Math.abs(s.z)>58)s.done='out'
 else if(!s.fuel&&s.v<-m.sink&&s.h>4)s.done='empty'
}
export function diagnose(s){
 const p=measures(s),m=modes[s.level]
 switch(s.done){
 case 'caught':return '机械臂已承重，发动机关机。'
 case 'tower':return '碰撞塔体。靠近中心前先反向修正，刹住横移。'
 case 'arm':return '擦碰机械臂。先用 W / S 把白点移到中线，再靠近塔架。'
 case 'miss':return '支点偏离中心 '+p.error.toFixed(1)+' 米。让俯视图的白点停在目标圈内。'
 case 'speed':return (s.lit?'减速过晚。':'未及时点火。')+'抵达时下降速度需低于 '+m.sink+' m/s。'
 case 'drift':return '对准了，但还在横移。提前松开方向，反向轻推刹住惯性。'
 case 'lean':return '箭体倾角过大。接触前松开方向，留出回正时间。'
 case 'late':return '进入捕获区过晚，机械臂来不及合拢。提前消除偏移。'
 case 'empty':return '推进剂耗尽。避免持续悬停和反复爬升。'
 case 'out':return '飞出了回收区。注意水平速度和上升趋势。'
 }
 return ''
}
// Sample inputs use the exact same simulation as a live attempt.
const boosterInputs=[[3.94,0,0,0,0],[1.2,.7,0,6.6,8.1],[2.7,2,2.7,3.4,7.3]]
const shipInputs=[[3.37,0,0,0,0],[.85,.53,0,6.48,7.765],[2.5,1.525,2.7,3.8,7.11]]
export function lesson(level,i,isShip=false){
 const [x,z,ignite,up,release]=(isShip?shipInputs:boosterInputs)[level]
 let t=i/120
 return {x:Number(t<x),z:-Number(t<z),fire:t>=ignite,gas:Number(t>=up&&t<release)}
}

// SpaceU's eight arcade segments use simulated time and metres. The long
// coasts are abridged. State stays flat so rewind can restore a single frame.
import {ascentTime,missionTime,coastReadout} from './clock.js'
import {duration,countAt,total} from './payload.js'
import {dt,clip,initial,modes,step as catchStep,measures,lesson} from './flight.js'
export {dt}
const {sin,cos,abs,hypot,exp,PI,max,min,round}=Math
const rad=PI/180
// On the final flight the flip already started the landing engines.
const approachLevel=(i,l)=>i===8&&l===2?1:l
const shipH=modes.map((_,l)=>initial(approachLevel(8,l),true).h)
const sat=x=>clip(x,-1,1)
const f=(n,d=1)=>n.toFixed(d)
const key=(v,e)=>v < -e ? -1 : v>e ? 1:0
const steer=(s,u,speed,rate)=>{
  s.omega+=(speed*rad*u.x-s.omega)*(1-exp(-dt*rate))
  s.rot+=dt*s.omega
}
const catchStart=(s)=>{
  const q=initial(approachLevel(s.stage,s.level),s.stage===8)
  q.level=s.level;q.fuel=modes[s.level].tank
  // A late brake in the original scenarios left only half a second of fuel.
  // A small reserve makes a second correction possible on a human keyboard.
  q.extra=(s.level===2?1.9:.44)+s.bonus
  q.fuel+=q.extra
  return q
}
export function create(stage,level,carry=0){
  if(!Number.isInteger(stage)||stage<1||stage>8||![0,1,2].includes(level))throw Error('Invalid mission')
  const s={...initial(level,stage>=5),stage,progress:0,stars:0,precise:false,efficient:false,
    x:0,z:0,vx:0,vz:0,v:0,h:0,rot:0,omega:0,t:0,power:0,lit:false,heat:0,peak:0,
    eventT:-1,flip:false,fireDown:false,gas:0,phase:0,wait:0,clock:0,track:0,
    fuel:100,bonus:Number.isFinite(carry)&&carry>0?clip(carry/100)*.68:0,
    spinTime:0,sum:0,err:0,extent:0,range:0,target:0,pressure:0,effort:0,
    drag:0,early:0,bank:0,limit:0,extra:0,stickX:0,stickZ:0}
  s.fuel+=s.bonus
  switch(stage){
    case 1:s.lit=level!==2;s.power=s.lit?.81:0;s.limit=8;break
    case 2:s.rot=20*rad;s.h=1380;s.v=145;s.lit=true;s.target=20;s.power=.82;break
    case 3:s.h=65000;s.v=170;s.range=13;break
    case 4:Object.assign(s,catchStart(s));break
    case 5:s.rot=65*rad;s.target=90;s.h=264000;s.v=7160;s.lit=true;s.power=.79;break
    case 6:s.h=85000;s.v=7666;s.rot=87*rad;s.heat=.14-.028*s.bonus;s.target=68;break
    case 7:s.h=12000;s.v=-180;s.x=112;s.z=level?-65:0;s.rot=PI*.5;s.limit=[32,24,18][level];break
    case 8:{
      const q=catchStart(s)
      s.lit=level!==2;s.power=s.lit?.58:0;s.h=500;s.v=-54;s.x=q.x;s.z=q.z;s.rot=PI*.5;s.flip=true;s.fuel=q.fuel;s.extra=q.extra
      break
    }
  }
  if(stage===4||stage===7)s.err=hypot(s.x,s.z)
  if(stage===8)s.err=90
  return s
}
const fail=(s,name)=>{s.done=name;s.score=s.stars=0}
function win(s,precision,efficiency,points){
  s.done='win';s.precise=!!precision;s.efficient=!!efficiency
  s.stars=1+Number(s.precise)+Number(s.efficient)
  s.score=round(clip(points,5,100));s.progress=1
}
function release(s){s.eventT=s.t;s.phase=2}
const cleanOffset=s=>s.level===2?.65:.8
const reserve=s=>.12*(modes[s.level].tank+s.extra)
const burnWindow=s=>[1.25,.92,.69][s.level]+s.bonus*.075
const turnWindow=s=>[19,16,13][s.level]
const stageWindow=s=>[8.2,6.4,5][s.level]
const readyTurn=s=>abs(s.rot/rad-180)<turnWindow(s)&&abs(s.omega/rad)<22
const orbitalWindow=s=>[65,48,37][s.level]
const eligibleOrbit=s=>abs(s.v-7800)<=orbitalWindow(s)&&abs(s.rot/rad-90)<[10,8,6][s.level]
const liftQ=s=>clip(s.h/1380)
const openStage=s=>s.track>=.87&&s.track<=1.055&&abs(s.rot/rad-s.target)<=stageWindow(s)
const entryTarget=q=>68-12*sin(q*PI*1.39)+7*q
const rollTarget=q=>12*sin(PI*2.26*q)
function ignite(s,u){
  if(u.fire){s.lit=true;s.wait=s.t}
  if(!s.lit&&s.t>8)fail(s,'ignition')
  return s.lit
}
function launch(s,u){
  if(!s.lit&&!ignite(s,u))return
  const l=s.level,t=s.t-s.wait
  const wind=(3.65+.48*l)*(.56+.73*sin(t*.53+.56)-.17*cos(t*1.67))
  const windZ=l?3.65*sin(t*.66-.52):0
  s.power+=(.82+.17*u.gas-s.power)*dt*3.8
  s.ax+=(u.x*.089-s.ax)*dt*4.3
  s.az+=(u.z*.089-s.az)*dt*4.3
  s.v=max(0,s.v+dt*(s.power*24-9.81-s.v*.009))
  s.h+=dt*s.v
  s.vx+=(s.ax*92+wind-s.vx)*dt*1.26
  s.vz+=(s.az*92+windZ-s.vz)*dt*1.26
  s.x+=dt*s.vx;s.z+=dt*s.vz
  s.progress=liftQ(s)
  s.limit=8+min(1,s.h/280)*[13,10,6][l]+s.bonus
  s.err=hypot(s.x,s.z);s.peak=max(s.peak,s.err)
  s.effort+=dt*(abs(u.x)+abs(u.z))
  s.fuel-=dt*(s.power*4.3+.34*(abs(u.x)+abs(u.z)))
  if(s.err>s.limit)fail(s,s.h<97&&s.x>0?'tower':'offcourse')
  else if(s.h>=1380)win(s,s.peak<=6,s.fuel>=35,103-1.3*s.peak-.76*s.err-.35*s.effort)
}
function separation(s,u,press){
  const l=s.level
  if(s.phase===2){
    s.h+=s.v*dt
    if(s.t-s.eventT>=4.35)win(s,s.err<=3,s.peak<.88,101-2.1*s.err-abs(s.track-.95)*49-max(0,s.peak-.75)*36)
    return
  }
  s.power+=(.81+.18*u.gas-s.power)*dt*3.4
  s.track+=dt*(.45+.68*s.power)/14.6
  const q=clip(s.track)
  s.progress=clip(s.track*.93)
  // Piecewise game interpolation through webcast frames T+78 and T+102.
  const time=ascentTime(s.track)
  const interp=(t0,t1,a,b)=>a+(b-a)*clip((time-t0)/(t1-t0))
  s.h=time<58?interp(23,58,1380,7900):time<78?interp(58,78,7900,14900):time<102?interp(78,102,14900,27200):interp(102,140,27200,54800)
  s.v=(time<58?interp(23,58,522,1260):time<78?interp(58,78,1260,2142):time<102?interp(78,102,2142,3569):interp(102,140,3569,5930))/3.6
  s.target=20+46*(q*q*(3-2*q))
  steer(s,u,13.5,2.8-l*.31)
  s.rot=clip(s.rot,0,1.48)
  s.err=abs(s.rot/rad-s.target)
  const pressure=.32+.53*exp(-((q-.48)**2)/.056)
  s.pressure=pressure*(1-s.bonus*.03)*(.95+.28*u.gas)+s.err*(l?.012+.004*l:.009)
  s.peak=max(s.peak,s.pressure)
  s.heat=clip(s.pressure)
  if(s.pressure>=1)fail(s,'pressure')
  else if(s.track>1.055)fail(s,'window')
  else if(openStage(s)&&(press||(!l&&s.early>s.t+.65)))release(s)
  else if(press)s.early=s.t+.92
}
function turn(s,u,press){
  const l=s.level
  s.v-=5.7*dt;s.h+=s.v*dt
  steer(s,u,40.5,1.94-.32*l)
  s.rot=clip(s.rot,-1.25,4.62)
  s.err=abs(s.rot/rad-180)
  s.effort+=dt*abs(u.x)
  if(s.rot>4.16||s.rot<-.96)return fail(s,'spin')
  if(!s.lit){
    s.range+=.047*dt
    s.progress=.43*clip(s.rot/PI)
    if(press&&readyTurn(s)){s.lit=true;s.spinTime=s.t}
    else if(press)s.early=s.t+.94
    if(s.t>14)return fail(s,'window')
  }
  if(s.lit){
    s.power+=(.75+.24*u.gas-s.power)*dt*4.4
    s.range+=1.96*s.power*cos(s.rot)*dt
    s.fuel-=s.power*9.5*dt
    s.progress=.43+.57*clip(1-s.range/13)
    s.peak=max(s.peak,s.err)
    if(s.err>turnWindow(s)+9)return fail(s,'spin')
    if(s.range < -burnWindow(s)||s.fuel<=0)return fail(s,'window')
    if(press&&s.t>s.spinTime+.36){
      s.lit=false;s.power=0
      if(abs(s.range)>burnWindow(s))return fail(s,'miss')
      win(s,abs(s.range)<=.42,s.spinTime<=7,101-17*abs(s.range)-.42*s.peak-max(0,s.spinTime-6)*2.3)
    }
  }
}
function orbit(s,u,press){
  const l=s.level
  if(s.phase!==2)steer(s,u,10.2,3.45-l*.32)
  s.rot=clip(s.rot,.72,1.94)
  s.err=abs(s.rot/rad-s.target)
  s.range=7800-s.v
  if(s.phase===2){
    s.h=coastReadout(missionTime(s)).altitude
    s.progress=.82+.18*countAt(s.t-s.eventT)/total
    if(s.t-s.eventT>=duration&&countAt(s.t-s.eventT)===total)win(s,abs(s.range)<=18,s.err<=3,101-abs(s.range)*.38-s.err*1.08-s.peak*.52)
    return
  }
  if(!s.phase){
    s.power+=(.74+.25*u.gas-s.power)*dt*4
    s.v+=dt*61*s.power*sin(s.rot)
    s.h=264000+11000*clip((s.v-7160)/640)
    s.fuel-=dt*s.power*6.5
    s.range=7800-s.v
    s.progress=.72*clip((s.v-7160)/640)
    s.peak+=dt*abs(cos(s.rot))*1.83
    if(s.v>7800+orbitalWindow(s)||s.peak>9.5+s.bonus)return fail(s,'orbit')
    if(press){
      if(eligibleOrbit(s)){s.lit=false;s.power=0;s.phase=1;s.clock=s.t}
      else if(s.range<106)return fail(s,'orbit')
      else s.early=s.t+.9
    }
  }else{
    // The carrier drifts after cut-off, exposing the payload bay.
    const age=s.t-s.clock
    s.target=77
    s.progress=.72+.10*clip(age/5)
    s.h=coastReadout(missionTime(s)).altitude
    s.err=abs(s.rot/rad-s.target)
    if(press&&age>.55&&s.err<stageWindow(s))release(s)
    else if(press)s.early=s.t+.72
    if(age>6.2-l*.47)fail(s,'window')
  }
}
function entry(s,u){
  const l=s.level
  const q=clip(s.t/17.8)
  steer(s,u,14.5,2.74-l*.34)
  s.rot=clip(s.rot,.44,1.73)
  s.bank+=(u.z*23-s.bank)*dt*1.62
  s.az=s.bank*rad
  s.target=entryTarget(q)
  s.err=abs(s.rot/rad-s.target)
  s.drag=abs(s.bank-(l?rollTarget(q):0))
  const flux=sin(PI*q)**.82
  const heat=flux*(.047+.00036*(s.err*s.err+.65*s.drag*s.drag)*(1+.2*l))
  s.heat=clip(s.heat+dt*(heat-.067*(1-flux)),.07,1)
  s.peak=max(s.peak,s.heat)
  s.sum+=dt*(s.err+s.drag*.5)
  s.h=85000-73000*(1-(1-q)**1.63)
  s.v=7500*(1-q*q*(3-2*q))+166
  s.progress=q
  if(s.heat>=1)fail(s,'heat')
  else if(q===1)win(s,s.peak<=.59,s.sum/s.t<5.2,105-26*s.peak-.093*s.sum)
}
function glide(s,u){
  const l=s.level
  s.track+=dt*(1-.14*u.gas)/17.3
  const q=clip(s.track)
  s.v=-(150+53*(1-q))*(1-.14*u.gas)
  s.h=500+11500*(1-q)**1.16
  s.progress=q
  s.ax+=(u.x*.31-s.ax)*dt*2.02
  s.az+=(u.z*.31-s.az)*dt*2.02
  s.rot=PI*.5+s.ax*.4
  const gust=4.35+l*1.54
  s.vx+=dt*(65*s.ax+gust*sin(7.4*q+.64)-s.vx)*.71
  s.vz+=dt*(65*s.az+(l?gust*cos(9*q-1.03):0)-s.vz)*.71
  s.x+=dt*s.vx;s.z+=dt*s.vz
  s.err=hypot(s.x,s.z)
  s.peak=max(s.peak,s.err)
  s.effort+=dt*(abs(u.x)+abs(u.z))
  if(s.err>230)fail(s,'offcourse')
  else if(q===1){
    const drift=hypot(s.vx,s.vz)
    if(s.err>s.limit+s.bonus)fail(s,'sea')
    else if(drift>10-l*.85)fail(s,'drift')
    else win(s,s.err<8,drift<4,102-s.err*1.05-2.1*drift-.28*s.effort)
  }
}
function recover(s,u,press){
  if(s.flip){
    const l=s.level
    if(!s.lit){
      if(!press){if(s.t>5)fail(s,'ignition');return}
      s.lit=true;s.power=.58;s.wait=s.t
    }
    if(s.t-s.wait<.35)return
    steer(s,u,33,2.16-l*.25)
    s.err=abs(s.rot/rad)
    s.h-=dt*54
    const entryH=shipH[l]
    s.progress=.41*clip((500-s.h)/(500-entryH))
    if(s.rot<-.82||s.rot>2.36)return fail(s,'spin')
    if(s.h<=entryH){
      if(s.err>[19,15,11][l]||abs(s.omega/rad)>23)return fail(s,'spin')
      const {t,err}=s
      Object.assign(s,catchStart(s),{flip:false,t,rot:0,omega:0,clock:t,extent:err})
      const trim=min(s.extra,err*.027)
      s.fuel-=trim;s.extra-=trim;s.err=hypot(s.x,s.z)
    }
    return
  }
  // The very same fixed-step catch used by the original two single missions.
  const m=modes[s.level]
  // Auxiliary tank feeds the main line only as it nears depletion.
  s.fuel-=s.extra
  if(s.fuel<.18&&s.extra>0){s.fuel+=s.extra;s.extra=0}
  s.t-=s.clock
  catchStep(s,{...u,fire:press},dt)
  s.t+=s.clock
  s.fuel+=s.extra
  const p=measures(s)
  s.err=p.error
  s.peak=max(s.peak,p.drift)
  s.progress=clip(1-s.h/(s.isShip?shipH[s.level]/.59:m.h))
  if(s.done==='caught'){
    win(s,p.error<=cleanOffset(s),s.fuel>=reserve(s),s.score)
  }else if(s.done&&!s.lit&&s.h<=p.stopping)fail(s,'ignition')
}
const ticks=[null,launch,separation,turn,recover,orbit,entry,glide,recover]
export function advance(s,input={}){
  if(s.done)return s
  const u={x:sat(+input.x||0),z:s.level?sat(+input.z||0):0,gas:s.level?sat(+input.gas||0):0,fire:!!input.fire}
  const press=u.fire&&!s.fireDown
  s.fireDown=u.fire
  if((s.stage!==4&&s.stage!==8)||s.flip)s.t+=dt
  s.gas=u.gas;s.stickX=u.x;s.stickZ=u.z
  ticks[s.stage](s,u,press)
  if(!s.done&&s.t>42)fail(s,s.stage===4||s.stage===8?'late':'window')
  if(!Number.isFinite(s.t+s.x+s.z+s.h+s.v+s.vx+s.vz+s.rot+s.omega+s.ax+s.az+s.fuel+s.power+s.heat+s.score+s.progress+s.err)){
    const fresh=create(s.stage,s.level)
    Object.assign(s,fresh);fail(s,'out')
  }
  return s
}

// The AI flies through the same inputs, including digital key presses.
// The player can take different routes and still earn the same three stars.
export function autopilot(s){
  const {stage:i,level:l,t}=s
  const a=s.rot/rad,w=s.omega/rad
  let x=0,z=0,gas=0,fire=false
  // Hold each correction for a visible keyboard pulse. The existing tower
  // lesson already has human-length holds and precise brake release times.
  if(i!==4&&i!==8&&round(t/dt)%15)return {x:s.stickX,z:s.stickZ,gas:s.gas,fire:s.fireDown}
  switch(i){
    case 1:
      fire=!s.lit
      x=-key(s.x+s.vx*.74+s.ax*1.36,1.3)
      z=-key(s.z+s.vz*.74+s.az*1.36,1.35)
      gas=l&&s.h<620?1:0
      break
    case 2:
      x=key(s.target+1.15-a-w/(2.8-l*.31),.54)
      gas=l&&(s.track>.21&&s.track<.69)?-1:0
      fire=s.track>=.94&&openStage(s)
      break
    case 3:
      x=key(180-a-w/(1.94-.32*l),.62)
      fire=s.lit?s.range<.04:readyTurn(s)&&s.err<2.4
      break
    case 4:case 8:
      if(s.flip){fire=!s.lit;x=s.lit?key(-a-w/(2.16-l*.25),.41):0;break}
      const sample=lesson(approachLevel(i,l),round((t-s.clock)/dt),s.isShip)
      sample.fire=l===2&&sample.fire&&!s.lit
      return sample
    case 5:
      x=key(s.target-a-w/(3.45-l*.32),.56)
      fire=s.phase===1?s.err<.85&&t>s.clock+.67:s.v>=7799
      break
    case 6:
      x=key(entryTarget(clip((t+.25)/17.8))-a-w/(2.74-l*.34),.75)
      z=l?key(rollTarget(clip((t+.43)/17.8))-s.bank,.32):0
      break
    case 7:
      x=-key(s.x+s.vx*1.43+s.ax*31,2.2)
      z=-key(s.z+s.vz*1.43+s.az*31,2.2)
      break
  }
  return {x,z,gas,fire}
}

// Strings are paired, not translated at render time. Controls enumerate
// only the axes actually in use for this mission and assistance level.
export function brief(stage,level,lang='zh'){
  const t=(zh,en)=>lang==='en'?en:zh
  const desc=(goal,controls,...objectives)=>({goal,controls:controls.filter(Boolean),objectives})
  const xx=['AD',t('左右修正','Steer')]
  const zz=level&&['WS',t('前后修正','Fore / aft')]
  const gas=level&&['↑↓',t('调节推力','Throttle')]
  const pitch=['AD',t('调整俯仰','Pitch')]
  const space=(cn,en)=>['SPACE',t(cn,en)]
  const ignite=level===2&&space('点火','Ignite')
  switch(stage){
    case 1:return desc(
      (level===2?t('先点火。','Ignite first. '):'')+t('控制机身姿态，顶住侧风，留在发射走廊内。','Steer against the crosswind to stay in the launch corridor.'),
      [xx,zz,gas,ignite],t('升至 1,380 米','Climb to 1,380 m'),t('全程偏差 ≤ 6 米','Stay within 6 m'),t('剩余燃料 ≥ 35%','Save 35% of fuel'))
    case 2:return desc(
      t('向右微调，跟上目标角度。稳住白点，分离键变绿时按下。','Pitch right to follow the target angle. Keep pressure low and stage on green.'),
      [pitch,gas,space('热分离','Separate')],t('在窗口内分离','Stage on time'),t('分离偏差 ≤ 3°','Stage within 3°'),t('峰值动压 < 88%','Peak load < 88%'))
    case 3:return desc(
      t('向右翻转至 180°，提前松手刹停。点火反推，落点接近零时关机。','Turn right to 180°. Release early to stop the spin. Burn back, then cut near zero.'),
      [['AD',t('翻转 / 反向刹停','Turn / brake')],gas,space('反推 / 关机','Burn / cut')],t('返场锁定','Target the pad'),t('落点偏差 ≤ 420 米','Aim within 420 m'),t('7 秒内点火','Ignite within 7 s'))
    case 4:case 8:{
      const intro=stage===8?(level===2?t('点火后向左翻身至直立。','Ignite, then flip left to vertical. '):t('主机点火后向左翻身。','Flip left under thrust. ')):''
      const ap=level===0?t('向右靠近，提前松开消除惯性。飞控负责减速。','Steer right and release early. Auto-braking is on.'):
        (level===2&&stage===4?t('按提示点火。','Ignite on cue. '):'')+t('向右前方对准，末段加推刹车。','Steer forward and right. Add thrust to brake at the end.')
      return desc(intro+ap,[[xx[0],stage===8?t('翻身 / 左右','Flip / steer'):xx[1]],zz,gas,ignite],
        t('安全捕获','Catch safely'),t('偏差 ≤ '+(level===2?'0.65':'0.8')+' 米','Within '+(level===2?'0.65':'0.8')+' m'),t('剩余燃料 ≥ 12%','Save 12% of fuel'))
    }
    case 5:return desc(
      t('向右转至 90°，接近 7,800 m/s 时关机。左转至 77°，逐颗释放 24 颗星链。','Pitch right to 90°. Cut at 7,800 m/s. Pitch back to 77° and deploy 24 Starlinks.'),
      [pitch,gas,space('关机 / 释放','Cut / deploy')],t('部署 24 颗星链','Deploy 24 Starlinks'),t('速度误差 ≤ 18 m/s','Within 18 m/s'),t('释放偏差 ≤ 3°','Deploy within 3°'))
    case 6:return desc(
      t('让隔热瓦迎风，跟随不断变化的目标角度。偏离过久会烧穿热盾。','Follow the shifting target. Keep the heat shield facing the flow or it will burn through.'),
      [pitch,level&&['WS',t('调整滚转','Bank')]],t('穿过再入区','Survive reentry'),t('峰值温度 ≤ 59%','Peak heat ≤ 59%'),t('平均误差 < 5.2°','Mean error < 5.2°'))
    case 7:return desc(
      t('用襟翼把预计落点推向靶心，提前反向修正，压住横移速度。','Use the flaps to move the predicted landing point to center. Countersteer before overshooting.'),
      [['AD',t('左右襟翼','Side flaps')],level&&['WS',t('前后襟翼','Fore / aft flaps')],level&&['↑↓',t('增加 / 减小阻力','Air brakes')]],t('进入翻身区','Reach flip zone'),t('落点偏差 < 8 米','Miss by < 8 m'),t('横移速度 < 4 m/s','Drift < 4 m/s'))
  }
}
function diagnosis(s,t){
  if(!s.done)return ''
  switch(s.done){
    case 'win':return [
      '',t('已脱离发射塔。','Tower cleared.'),t('两级分离，接管助推器。','Stages clear. Take the booster.'),
      t('返场轨迹已锁定。','Return course locked.'),t('塔架已承重，切换到星舰。','Tower has the load. Back to Starship.'),
      t('24 颗星链已离舱，准备再入。','24 Starlinks clear. Prepare for reentry.'),t('热盾完好，开始腹降。','Heat shield intact. Start the glide.'),
      t('进入末段，准备翻身。','Final approach. Prepare to flip.'),t('星舰已停稳，双级回收完成。','Both stages home. Welcome back.')
    ][s.stage]
    case 'tower':return s.stage===1?t('离塔前向左顶住侧风。','Push left against the gust before clearing the tower.'):t('靠近塔架前先反向修正，刹住横移。','Countersteer earlier to avoid the tower.')
    case 'offcourse':return t('偏离航线。跟随靶心方向轻推，不要一直压满。','Off course. Tap toward the center instead of holding full tilt.')
    case 'window':return s.stage===2?t('角度对准后，在绿色窗口内按下分离。','Match the pitch and separate in the green window.'):s.stage===3?t('翻转后及时反推，落点归零时立刻关机。','Burn after the turn. Cut as the miss distance hits zero.'):t('时间耗尽。关机后转到 77°，及时释放卫星。','Out of time. Pitch to 77° after cutoff and deploy promptly.')
    case 'pressure':return t('动压超限。起飞后向右微调，跟上目标角度。','Stay below 100% load. Follow the pitch target with small taps.')
    case 'spin':return s.stage===8?t('接近直立前提前松手，让翻转惯性消退。','Release before vertical so the spin can settle.'):t('接近 180° 前松手，偏过头就反向轻推。','Release before 180° and countersteer if needed.')
    case 'orbit':return t('先把俯仰调到 90°，再于 7,800 m/s 附近关机。','Aim for 90° first. Cut thrust near 7,800 m/s.')
    case 'heat':return t('热盾过热。追随目标角度，让误差回到绿色范围。','Shield overheated. Keep the angle error inside the green zone.')
    case 'sea':return t('预计落点滑到了海上。早些用襟翼拉回靶心。','Overshot into the sea. Start steering toward center sooner.')
    case 'ignition':return t('没有及时点火。提示出现后按点火键。','No ignition. Fire the engines when prompted.')
    case 'arm':return t('碰到了机械臂。先修正前后偏移，再靠近塔架。','Clipped an arm. Correct fore/aft drift before closing in.')
    case 'miss':return s.stage===3?t('关机太早。等落点偏差接近 0 米再关机。','Cut too early. Wait for the miss distance to approach zero.'):t('偏差 '+f(s.err)+' 米。接触时让支点停在绿圈内。','Missed by '+f(s.err)+' m. Get the support pins into the green ring.')
    case 'speed':return t('制动太晚。按住加推，下降接近 5 m/s 时松开。','Brake earlier. Hold thrust, then release near 5 m/s.')
    case 'drift':return t('横移过快。到达中心前松开方向，必要时反向轻推。','Too much drift. Release early or tap the opposite direction.')
    case 'lean':return t('倾角太大。接触前留时间让箭体回正。','Too much tilt. Allow time for the vehicle to level out.')
    case 'late':return t('进入捕获区过晚。提前消除偏移。','Too late for the arms. Line up earlier.')
    case 'empty':return t('燃料耗尽。减少悬停和反复爬升。','Fuel exhausted. Avoid hovering or climbing again.')
    default:return t('飞离任务范围。小幅修正，避免长按。','Outside mission bounds. Try shorter control inputs.')
  }
}

// Human reaction plus engine spool-down adds ~0.25 s of braking. Give
// the cue before the theoretical last instant. This never actuates controls.
function approachCue(s,margin,t,steady){
  const hard=approachLevel(s.stage,s.level)===2,ship=s.isShip,time=s.t-s.clock
  if(!s.lit&&margin<(ship?63:60))return t('立即点火！','Ignite now!')
  if(s.lit){
    const brakeAt=hard?(ship?12.2:17.4):4.8
    const releaseAt=hard?(ship?6.17:6.86):(ship?6.1:6.6)
    if(s.v>-.9)return t('减推下降','Throttle down')
    if(s.gas>0?s.v< -releaseAt:margin<brakeAt&&s.v< -5)return t('加推刹车','Thrust to brake')
  }
  const omega=ship?(s.lit?7.15:4.1):(s.lit?5.6:3.2)
  const accel=s.lit?max(s.power*22,9.81):ship?4.15:3.5
  const tail=(a,r)=>accel*(a*(1.85/omega+(hard?.18:.16))+r/(omega*omega))
  const vx=s.vx+tail(s.ax,s.rx),vz=s.vz+tail(s.az,s.rz)
  let x=0,z=0
  if(hard){
    if(!s.lit){
      x=Number(vx<(ship?2.16:1.88))
      z=-Number(vz>(ship?-.915:-.975))
    }else if(s.h>35&&abs(s.v)<35){
      x=-key(s.x+vx*5.45,4)
      z=-key(s.z+vz*5.45,3)
    }
  }else{
    const eta=(ship?8.65:8.55)-time
    if(eta>1.1&&s.h>5){
      const lead=(1-exp(-.09*eta))/.09
      x=-key(s.x+vx*lead,1.28)
      z=-key(s.z+vz*lead,1.28)
    }
  }
  if(!x&&!z)return steady
  if(!z)return x>0?t('向右推','Steer right'):t('向左推','Steer left')
  if(!x)return z>0?t('向后拉','Pull back'):t('向前推','Push forward')
  if(z<0)return x>0?t('推向右前方','Forward + right'):t('推向左前方','Forward + left')
  return x>0?t('拉向右后方','Back + right'):t('拉向左后方','Back + left')
}

// Current errors go on the radar. Prompts use the projected errors, taking
// angular momentum and the time it takes to settle after release into account.
export function guide(s,lang='zh',demo=null){
  const t=(zh,en)=>lang==='en'?en:zh
  const {stage:i,level:l}=s,m=modes[l],a=s.rot/rad,w=s.omega/rad
  const pct=x=>f(clip(x)*100,0)+'%'
  const angle=x=>f(x)+'°'
  const dist=x=>f(x,x>100?0:1)+' m'
  const speed=x=>f(x,abs(x)>100?0:1)+' m/s'
  const alt=[t('高度','Height'),dist(s.h)]
  const aim=[t('偏差','Offset'),dist(s.err)]
  const pitch=[t('俯仰','Pitch'),angle(a)]
  const target=[t('目标','Target'),angle(s.target)]
  const fuel=t('燃料','Fuel'),right=t('向右推','Steer right'),left=t('向左推','Steer left')
  const steady=t('松手，保持姿态','Release · hold steady')
  const ignite=t('点火','Ignite'),cut=t('关机','Cut off')
  const align=(x,z,e)=>hypot(x,z)<e?steady:abs(x)>=abs(z)?(x>0?left:right):(z>0?t('向前推','Push forward'):t('向后拉','Pull back'))
  let cue='',advice='',metrics=[],x=0,z=0,axis=t('航线偏差','Track error'),fill=s.fuel/100,bar=fuel,action=''
  switch(i){
    case 1:
      x=s.x*.2/s.limit;z=s.z*.2/s.limit
      action=s.lit?'':ignite
      cue=action||align(s.x+s.vx*.79+1.68*s.ax,s.z+s.vz*.79+1.68*s.az,2.06)
      advice=s.lit?t('逆风轻推，偏差别超过 '+dist(s.limit),'Steer into the wind · stay within '+dist(s.limit)):t('按下点火，准备离塔','Fire the engines to lift off')
      metrics=[alt,[t('上升','Climb'),speed(s.v)],aim]
      break
    case 2:{
      const delta=a-s.target
      const eta=(.87-s.track)*14.6/(.45+.68*s.power)
      x=!l&&!openStage(s)?Math.tanh((delta+w/2.8-1.2)*.109):delta*.2/stageWindow(s);axis=t('俯仰误差','Pitch error')
      fill=s.pressure;bar=t('动压','Load');action=t('分离','Separate')
      cue=openStage(s)?t('现在分离！','Separate now!'):l&&s.pressure>.81&&s.track<.8?t('减小推力','Throttle down'):align(delta+w/(2.8-l*.31)-1.2,0,1.85)
      advice=s.early>s.t?t('尚未对准窗口，松开再按','Outside the window · release and retry'):eta>0?t(f(eta)+' 秒后可分离','Staging in '+f(eta)+' s'):t('对准 '+angle(s.target)+'，按下分离','Align at '+angle(s.target)+' and separate')
      metrics=[pitch,target,[t('峰值动压','Peak load'),pct(s.peak)]]
      break
    }
    case 3:{
      const lead=a-180+w/(1.94-.32*l)
      x=s.lit?s.range*.2/burnWindow(s):(a-180)*.2/turnWindow(s)
      axis=s.lit?t('落点偏差','Miss distance'):t('翻转角差','Turn error')
      action=s.lit?cut:t('反推','Burn')
      if(s.lit){
        cue=s.range<.53-.08*l?t('现在关机！','Cut now!'):s.range<2&&l?t('减推，准备关机','Throttle down · prepare to cut'):t('继续反推','Keep burning')
        advice=t('在 0 米附近关机，允许 ±'+f(burnWindow(s)*1000,0)+' 米','Cut near zero · tolerance ±'+f(burnWindow(s)*1000,0)+' m')
      }else{
        cue=readyTurn(s)&&abs(lead)<5?t('点火反推！','Start boostback!'):align(lead,0,4)
        advice=s.early>s.t?t('还在旋转，回稳后再按','Still turning · retry once stable'):t('提前松手，停在 180°','Release early to stop at 180°')
      }
      metrics=[[t('翻转','Turn'),angle(a)],[t('角速度','Spin'),angle(w)+'/s'],[t('落点','Miss'),dist(s.range*1000)]]
      break
    }
    case 4:case 8:{
      const entryH=shipH[l]
      fill=s.fuel/(m.tank+s.extra);bar=fuel
      if(s.flip){
        x=a*.2/[19,15,11][l];axis=t('直立偏差','Tilt error')
        action=s.lit?'':ignite
        cue=action?ignite:align(a+w/(2.16-l*.25),0,4.3)
        advice=action?t('先点燃三台主机，再向左翻身','Light three engines before the flip'):t('向左翻身至 0°，提前松手','Flip left to 0° · release early')
        metrics=[alt,[t('倾角','Tilt'),angle(a)],[t('倒计时','Time left'),f(max(0,(s.h-entryH)/54))+' s']]
      }else{
        const p=measures(s),margin=s.h-p.stopping
        axis=t('支点偏差','Catch pins')
        x=p.px*.2/m.rad;z=p.pz*.2/m.rad
        if(!l){
          const forecast={...s}
          for(let n=0;n<132&&!forecast.done;n++)catchStep(forecast,{x:0},1/24)
          cue=align(measures(forecast).px,0,.83)
          advice=t('提前松手，飞控帮你减速','Release early · auto-braking active')
        }else{
          action=s.lit?'':ignite
          cue=approachCue(s,margin,t,steady)
          advice=!s.lit?(margin<(s.isShip?63:60)?t('点火减速，保持对准塔臂','Fire to slow down · stay aligned'):t('先对准，等待点火提示','Aim first · wait for ignition cue')):t('下降低于 '+m.sink+' m/s，偏差小于 '+m.rad+' m','Sink below '+m.sink+' m/s · aim within '+m.rad+' m')
        }
        metrics=[[t('距塔臂','To arms'),dist(s.h)],[t('下降','Sink'),speed(-s.v)],[t('偏差','Offset'),dist(p.error)]]
      }
      break
    }
    case 5:{
      const dx=a-s.target+w/(3.45-l*.32)
      x=(a-s.target)*.2/(s.phase?stageWindow(s):[10,8,6][l]);axis=t('姿态误差','Pitch error')
      action=s.phase?t('释放','Deploy'):cut
      if(s.phase){
        cue=s.t-s.clock>.55&&s.err<stageWindow(s)&&abs(dx)<3?t('释放卫星！','Deploy now!'):align(dx,0,2)
        advice=t('调整至 77° 后启动连续部署','Pitch left to 77° and deploy')
      }else{
        cue=eligibleOrbit(s)&&s.v>=7786?t('现在关机！','Cut now!'):l&&s.v>7710?t('减推，准备关机','Throttle down · prepare to cut'):align(dx,0,2)
        advice=s.early>s.t?t('速度还不够，稍后再按','Too slow · release and try again'):t('瞄准 90°，在 7800 m/s 关机','Aim at 90° · cut at 7800 m/s')
      }
      metrics=[pitch,target,[t('速度','Speed'),speed(s.v)]]
      break
    }
    case 6:{
      const dz=l?s.bank-rollTarget(s.progress):0
      x=(a-s.target)*.2/8;z=dz*.2/12;axis=t('迎风角差','Entry error')
      cue=align(a-s.target+w/(2.74-.34*l),dz*.6,2.3)
      advice=l?t('左右调俯仰，前后调滚转','Left / right to pitch · fore / aft to bank'):t('跟随目标，保护热盾','Match the target to shield the ship')
      metrics=[pitch,target,[l?t('滚转差','Bank error'):t('峰值','Peak heat'),l?angle(dz):pct(s.peak)]]
      fill=s.heat;bar=t('热盾温度','Heat')
      break
    }
    case 7:{
      const px=s.x+s.vx*1.43+s.ax*31,pz=s.z+s.vz*1.43+s.az*31
      x=px*.2/s.limit;z=pz*.2/s.limit;axis=t('预计落点','Prediction')
      cue=align(px,pz,5)
      advice=t('预计落点居中，横移低于 '+f(10-l*.85)+' m/s','Center the prediction · drift below '+f(10-l*.85)+' m/s')
      metrics=[alt,aim,[t('横移','Drift'),speed(hypot(s.vx,s.vz))]]
      fill=s.progress;bar=t('腹降进度','Glide')
      break
    }
  }
  if(demo&&s.eventT<0&&!s.done){
    const {x:dx,z:dz,gas:g,fire}=demo
    const turns=align(-dx,-dz,.1)
    const throttle=g>0?t('加推','Throttle up'):t('减推','Throttle down')
    if(fire){
      action=i===3?(s.lit?t('反推','Burn'):cut):i===5?(s.phase===1?cut:t('释放','Deploy')):i===2?t('分离','Separate'):ignite
      cue=action+t('！','!')
    }
    else if(dx||dz){
      if(dx&&dz)cue=dz<0?(dx>0?t('推向右前方','Forward + right'):t('推向左前方','Forward + left')):(dx>0?t('拉向右后方','Back + right'):t('拉向左后方','Back + left'))
      else cue=turns
      if(g)cue+=' · '+throttle
    }
    else if(g)cue=g>0&&(i===4||i===8)?t('加推刹车','Thrust to brake'):throttle
    else if(!/[！!]/.test(cue))cue=i===3&&s.lit?t('继续反推','Keep burning'):steady
  }
  if(!demo&&action&&s.fireDown&&/[！!]/.test(cue)){
    advice=t('松开动作键，再按一次','Release the action key and tap again')
  }
  if(s.eventT>=0){
    action=''
    cue=i===2?t('两级分离','Stages clear'):t('卫星已释放','Payload clear')
    advice=t('姿态稳定，等待确认','Hold steady · confirming')
  }
  if(i===5&&s.eventT>=0){
    const count=countAt(s.t-s.eventT)
    cue=count===total?t('部署完成','All spacecraft clear'):t('星链卫星正在离舱','Deploying Starlinks')
    advice='STARLINK V3    '+count+' / '+total
    fill=count/total;bar=t('部署','Deploy')
    metrics=[[t('离舱','Deployed'),count+' / '+total],pitch,[t('速度','Speed'),speed(s.v)]]
  }
  if(s.done)action=''
  const ready=!!action&&(action===cue||/[！!]/.test(cue))
  return {cue,ready,advice,metrics,x:sat(x),z:sat(z),zone:.2,axis,fill:clip(fill),bar,action,reason:diagnosis(s,t)}
}

// Show the actual measurement beside each awarded star, in objective order.
export function debrief(s){
  const seconds=x=>f(x,2)+' s',metres=x=>f(abs(x),2)+' m',speed=x=>f(abs(x),2)+' m/s',deg=x=>f(x,2)+'°',pct=x=>f(100*x,1)+'%'
  const time=seconds(s.t)
  switch(s.stage){
    case 1:return [metres(s.h),metres(s.peak),pct(s.fuel/100)]
    case 2:return [seconds(s.eventT),deg(s.err),pct(s.peak)]
    case 3:return [time,metres(s.range*1000),seconds(s.spinTime)]
    case 4:case 8:return [speed(s.v),metres(s.err),pct(s.fuel/(modes[s.level].tank+s.extra))]
    case 5:return [countAt(s.t-s.eventT)+' / '+total,speed(s.range),deg(s.err)]
    case 6:return [time,pct(s.peak),deg(s.sum/s.t)]
    case 7:return [time,metres(s.err),speed(hypot(s.vx,s.vz))]
  }
}

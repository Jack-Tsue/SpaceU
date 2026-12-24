// Game time is compressed. Milestones are based on the Flight 16 timeline.
// Keep the clock independent from the physics timestep, also during replay.
import {duration} from './starlink.js'
const lerp=(a,b,u)=>a+(b-a)*Math.min(1,Math.max(0,u))
export const events=[
 [0,'升空','LIFTOFF'],[58,'最大动压','MAX Q'],[138,'主机关机','MECO'],[140,'热分离','STAGE SEP'],
 [145,'返场点火','BOOSTBACK'],[182,'关机','CUTOFF'],[364,'着陆点火','LANDING BURN'],[389,'助推器捕获','BOOSTER CATCH'],
 [488,'星舰关机','SECO'],[1556,'入轨点火','INSERTION'],[1576,'入轨关机','CUTOFF'],[2087,'载荷部署','DEPLOY'],
 [4510,'部署完成','DEPLOY END'],[5256,'夏威夷检查','HAWAII'],[25373,'智利检查','CHILE'],[74312,'返航确认','FINAL CHECK'],
 [77727,'离轨点火','DEORBIT'],[77737,'离轨关机','CUTOFF'],[79801,'再入','ENTRY'],[80947,'跨声速','TRANSONIC'],
 [80987,'亚声速','SUBSONIC'],[81111,'着陆点火','LANDING BURN'],[81112,'翻身','FLIP'],
 [81121,'三转二','3 TO 2'],[81128,'二转一','2 TO 1'],[81129,'星舰捕获','SHIP CATCH']
]
export const ascentTime=q=>q<.48?lerp(23,58,q/.48):q<.85?lerp(58,138,(q-.48)/.37):lerp(138,139.95,(q-.85)/.205)
// The first two passes are deliberately slowed down in the game. The
// webcast showed two clear at T+00:39:28. Keep the HUD on that count there.
function deployTime(t){
 if(t<4.06)return lerp(2087,2368,t/4.06)
 return lerp(2368,4510,(t-4.06)/(duration-4.06))
}
export function missionTime(s){
 const p=s.progress,dt=s.t-s.eventT,win=s.done==='win'
 switch(s.stage){
  case 1:return lerp(0,23,p)
  case 2:return s.eventT>=0?140+Math.min(4.35,dt):ascentTime(s.track)
  case 3:return p<.43?lerp(144.35,145,p/.43):lerp(145,182,(p-.43)/.57)
  case 4:return lerp(364,389,p)
  case 5:return s.eventT>=0?deployTime(dt):s.phase?lerp(1576,2086,(p-.72)/.1):lerp(1556,1576,p/.72)
  case 6:return lerp(79801,80947,p)
  case 7:return lerp(80947,81111,p)
  default:return win?81129:!s.lit?81111:s.flip?lerp(81111,81112,(s.t-s.wait)/.35)+4*p/.41:lerp(81116,81128.99,(p-.41)/.59)
 }
}
export function timecode(seconds){
 const u=Math.max(0,Math.floor(seconds))
 return [Math.floor(u/3600),Math.floor(u/60)%60,u%60].map(v=>String(v).padStart(2,'0')).join(':')
}

// Approximate coast for the ground-relative readout, independent of the
// arcade insertion target. Adopt the reported 264 × 275 km, 30.5° orbit,
// apogee at cutoff, spherical Earth, first-order small-eccentricity radius.
// The latitude at cutoff is unknown. Omit the small cross-track spin term.
export function coastReadout(time){
 const earth=6378137, a=earth+269500, mu=3.986004418e14
 const phase=(time-1576)*Math.sqrt(mu/(a*a*a))
 const r=a+5500*Math.cos(phase)
 const speed=Math.sqrt(mu*(2/r-1/a))-7.292115e-5*r*Math.cos(30.5*Math.PI/180)
 return {altitude:r-earth,speed}
}

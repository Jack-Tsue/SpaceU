// Visual sequencing for SpaceU. Never feeds the physics, fuel or controls.
// Flight 16 event times: https://www.spacex.com/launches/starship-flight-16/
// B23: 13 on boostback. Reports of one central engine lost on landing
// distinguish the initial landing burn from the nominal 13-engine plan.
// Later cut points, selection and timing are illustrative, not telemetry.
import {missionTime} from './clock.js'

// Index order: centre 0–2, middle ring 3–12, then outer ring.
// Keep two central engines. Illustrate a compensating middle-ring engine
// in the same sector as the missing centre, plus a pair for the 5 phase.
export const b23LandingOrder=[1,2,3,5,10,4,6,7,8,9,11,12]
export function engineState(s,post=0){
 let booster=0,ship=0
 const live=s.lit&&s.power>0&&s.fuel!==0
 const caught=s.done==='caught'||s.done==='win'
 if(s.done&&!caught&&post>0)return {booster,ship}
 switch(s.stage){
 case 1:
   if(live)booster=33
   break
 case 2:
   if(s.eventT>=0){
     // Both stages are powered as the upper stage clears the interstage.
     booster=3;ship=6
   }else if(live)booster=missionTime(s)>=138?3:33
   break
 case 3:
   // The player's boostback command brings the middle ring online.
   if(!s.done)booster=s.lit?13:3
   break
 case 4:
   if(live&&!caught)booster=s.progress<.64?12:s.progress<.923?5:3
   break
 case 5:
   if(live&&!s.phase&&s.eventT<0)ship=1
   break
 case 8:
   if(live&&!caught){
     const t=missionTime(s)
     ship=t<81121?3:t<81128?2:1
   }
   break
 }
 return {booster,ship}
}

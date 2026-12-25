// NOAA solar equations in the surveyed pad frame (+X east, +Y up, +Z south).
// Flight 16 launched 2026-12-21 21:13:57 UTC. Mission seconds are distinct
// from compressed game time. This approximation excludes atmospheric refraction.
export function sunlight(elapsedSeconds=0){
 const rad=Math.PI/180,lat=25.997*rad,lon=-97.16
 const minutes=21*60+13+(57+elapsedSeconds)/60
 const g=2*Math.PI/365*(354+(minutes/60-12)/24)
 const {sin,cos}=Math
 const eq=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g))
 const dec=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g)
 const hour=((minutes+eq+4*lon)/4-180)*rad
 const east=-cos(dec)*sin(hour)
 const up=sin(lat)*sin(dec)+cos(lat)*cos(dec)*cos(hour)
 const south=sin(lat)*cos(dec)*cos(hour)-cos(lat)*sin(dec)
 return [east,up,south]
}

// The camera is tied to the vehicle. Geographic anchors are illustrative,
// not an ephemeris. Use the original slow replay clock for displacement.
export function track(stage,drift,epoch){
  const rad=Math.PI/180
  const lat=25.997*rad,lon=-97.16*rad
  const {cos,sin}=Math
  const south=stage!==6
  const heading=(south?1:-1)*Math.acos(Math.cos(30.5*rad)/Math.cos(lat))
  const distance=stage===5?(epoch===undefined?14300+drift-296:14300+(epoch-2087)*7.74):
    stage===6?-Math.max(0,2590-(drift-691)*24.82):stage===3?102-(drift-26):Math.max(0,drift*(.64+.126*drift))
  const arc=distance/6371
  const startLon=lon-(stage===5?(epoch??2112)*.00007292115:0)
  const east=[-sin(startLon),cos(startLon),0]
  const up=[cos(lat)*cos(startLon),cos(lat)*sin(startLon),sin(lat)]
  const down=[sin(lat)*cos(startLon),sin(lat)*sin(startLon),-cos(lat)]
  const forward=east.map((x,i)=>cos(heading)*x+sin(heading)*down[i])
  const cross=down.map((x,i)=>cos(heading)*x-sin(heading)*east[i])
  return [...forward.map((x,i)=>x*cos(arc)-up[i]*sin(arc)),
    ...up.map((x,i)=>x*cos(arc)+forward[i]*sin(arc)),...cross]
}
export async function atlas(T,source,wrap=false){
  const map=await new T.TextureLoader().loadAsync(source)
  if(wrap)map.wrapS=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
export const laguna=T=>atlas(T,'@laguna.jpg@')

export async function earth(T){
  // Day, night and the western Gulf are geographic data, embedded offline.
  const [day,night,gulf]=await Promise.all([
    atlas(T,'@december.jpg@',true),atlas(T,'@lights.jpg@',true),atlas(T,'@gulf.jpg@')
  ])
  return {day,night,gulf}
}

// Compressed orbital time spans roughly half a revolution of deployment.
// Anchor the three tracking cuts separately so the ground does not race past
// at hundreds of km/s. Preserve true angular speed inside each shot.
export function cameraEpoch(stage,s,post=0){
  if(stage!==5)return 0
  if(s.eventT<0)return 1556+s.t
  const e=s.t+post-s.eventT
  return (e<4.35?2364:e<8.1?2617:4146)+e
}

// Transform the same Sun used at the surveyed pad to the moving local
// tangent frame. The component along local vertical determines eclipse.
export function solarVector(frame,epoch){
  const rad=Math.PI/180,lat=25.997*rad,lon=-97.16*rad
  const {sin,cos}=Math,[e,u,s]=sunlight(epoch)
  const a=cos(lat)*u+sin(lat)*s
  const x=a*cos(lon)-sin(lon)*e,y=a*sin(lon)+cos(lon)*e,z=sin(lat)*u-cos(lat)*s
  return [0,3,6].map(i=>x*frame[i]+y*frame[i+1]+z*frame[i+2])
}

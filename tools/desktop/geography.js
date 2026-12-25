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
export function track(stage,drift){
  const rad=Math.PI/180
  const lat=25.997*rad,lon=-97.16*rad
  const {cos,sin}=Math
  const south=stage!==6
  const heading=(south?1:-1)*Math.acos(Math.cos(30.5*rad)/Math.cos(lat))
  const distance=stage===5?14300+drift-296:stage===6?-Math.max(0,790-(drift-691)*8.6):stage===3?85-(drift-26):Math.max(0,drift)
  const arc=distance/6371
  const startLon=lon-(stage===5?.154:0)
  const east=[-sin(startLon),cos(startLon),0]
  const up=[cos(lat)*cos(startLon),cos(lat)*sin(startLon),sin(lat)]
  const down=[sin(lat)*cos(startLon),sin(lat)*sin(startLon),-cos(lat)]
  const forward=east.map((x,i)=>cos(heading)*x+sin(heading)*down[i])
  const cross=down.map((x,i)=>cos(heading)*x-sin(heading)*east[i])
  return [...forward.map((x,i)=>x*cos(arc)-up[i]*sin(arc)),
    ...up.map((x,i)=>x*cos(arc)+forward[i]*sin(arc)),...cross]
}
export async function earth(T){
  // NASA Blue Marble, December 2004. Embedded in the desktop build only.
  const map=await new T.TextureLoader().loadAsync('@december.jpg@')
  map.wrapS=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

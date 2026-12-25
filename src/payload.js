// Starship Flight 16. Distances in metres, times in game seconds.
// The actual sequence is accelerated after the first two passes. All craft
// continue on one common clock, including those already clear of the vehicle.
export const total=24, duration=12.6
const {min,max}=Math
const clamp=x=>min(1,max(0,x))
export function smooth(a,b,x){const q=clamp((x-a)/(b-a));return q*q*(3-2*q)}
export const spacing=8.83,clearAt=6.62
export function distanceAt(t){
  const x=max(0,t-.58), u=clamp((t-3.3)/1.7)
  return spacing*(.55*x+(2.97-.55)*(1.7*(u*u*u-.5*u*u*u*u)+max(0,t-5)))
}
// Short accelerator stroke with constant speed from the throat onward.
export function travel(x){return x<0?0:x<1.7?x*x/3.4:x-.85}
export function countAt(t){return max(0,min(total,1+Math.floor((distanceAt(t)-.85-clearAt)/spacing)))}

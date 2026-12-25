// SpaceU's non-musical foley. Build short mono pressure/noise buffers once,
// then let Web Audio resample, pan and blend them on its own rendering thread.
// Fixed noise seeds make offline recordings and flight replays reproducible.
const {exp,sin,PI,min,max,sqrt,tanh}=Math
const seconds={core:3.17,jet:2.47,air:3.53,plasma:2.13,drive:1.03,
  ignition:1.35,shock:1.04,vent:.62,claw:.92,servo:.59,deploy:.21,
  impact:1.82,switch:.072,tick:.155,scan:.32,alarm:.37,lock:.42,stamp:.57,shutter:.19}
const looped=new Set(['core','jet','air','plasma','drive'])
const tau=2*PI
export function pressure(name){
 const rate=24000,n=Math.round(seconds[name]*rate),fade=looped.has(name)?2400:0
 const pcm=new Float32Array(n+fade)
 let seed=n+5423
 const white=()=>((seed=Math.imul(1664525,seed)+1013904223|0)/2147483648)
 function pole(freq){
   const k=1-exp(-tau*freq/rate)
   let z=0
   return x=>z+=k*(x-z)
 }
 const rumble=pole(92),dc=pole(30),throat=pole(246),skin=pole(1270),edge=pole(4200)
 const slow=pole(3.7),rough=pole(27),whip=pole(63)
 let rattle=0
 for(let i=0;i<pcm.length;i++){
   const t=i/rate,w=white(),p=rumble(w),b=p-dc(p),m=throat(w)-p,h=skin(w)-m-p,a=edge(w)-h-m-p
   const flow=1+slow(white())*22,pulse=rough(white())*11
   rattle*=.987
   if(white()>.994)rattle+=.26+.76*white()
   let v=0
   switch(name){
     case 'core':v=tanh((12*b+3.15*m+1.05*h)*(.87+.41*pulse+.24*flow))+1.26*b+1.72*whip(white())+.139*sin(tau*79*t+3*sin(18*t)+pulse*.18);break
     case 'jet':v=tanh((2.42*h+.57*a+2.4*m)*(.41+.48*flow+pulse*.32)+rattle*(h*3+a+2.2*m));break
     case 'air':v=(5*b+2.6*m+.98*h+.14*a)*flow*(1+.31*pulse);break
     case 'plasma':v=(h+.47*a+.085*w)*(.41+.63*flow+1.71*rattle)+1.8*m+.061*sin(tau*527*t+4*sin(7*t)+pulse*.6);break
     case 'drive':v=(h+.67*m+.14*a)*(1+.28*sin(tau*36*t))+.086*sin(tau*246*t+2*sin(11*t));break
     case 'ignition':
       v=exp(-3.5*t)*(sin(tau*(43*t+.77*(1-exp(-129*t))))+5*b+5*m+1.87*h)
         +exp(-16*t)*(.91*a+2.1*h)+2*(p+.3*m)*exp(-1.6*t);break
     case 'shock':
       v=(12*b+6*m+1.72*h)*exp(-4.7*t)+sin(tau*(50*t+1.95*(1-exp(-96*t))))*exp(-8*t)
         +(3*h+1.9*a+w)*exp(-33*t);break
     case 'vent':v=(2.8*h+.99*a+.24*w)*exp(-6*t)*(1-exp(-90*t))+2*m*exp(-11*t);break
     case 'servo':
       v=(.19*sin(tau*(415*t-83*t*t))+.1*sin(tau*1030*t)+1.42*h+.8*m+.48*a)
         *min(1,t*12,(.59-t)*7);break
     case 'claw':case 'stamp':case 'deploy':case 'shutter':{
       // Double contact of a slide and its end stop, inharmonic steel decay.
       const k=name==='claw'?1:name==='stamp'?1.82:name==='deploy'?4.32:5.45
       const x=t*k,y=x-.189
       v=(2.7*h+1.65*a+3*m)*exp(-x*21)+.62*sin(tau*388*x)*exp(-x*9)
       if(y>0)v+=(9*b+5*m+.62*sin(tau*113*y))*exp(-y*9)+(5*h+2*a)*exp(-y*43)
         +(.31*sin(tau*461*y)+.135*sin(tau*734*y)+.078*sin(tau*1313*y))*exp(-y*5.6)
       break
     }
     case 'impact':v=tanh((13*b+6*m+2*h+.52*a)*(1+.51*pulse))*exp(-2.15*t)
       +1.23*rattle*(h+a*.83)*exp(-1.89*t)+.8*sin(tau*(37*t+2*(1-exp(-74*t))))*exp(-7*t);break
     case 'switch':v=(1.8*h+a+.24*w+.57*sin(tau*(1195*t-6120*t*t)))*exp(-111*t);break
     case 'tick':v=(.56*sin(tau*1455*t)+.13*sin(tau*3215*t)+1.55*a)*exp(-36*t);break
     case 'scan':v=(sin(tau*(433*t+1300*t*t))*.41+.45*h+a*.44)*exp(-13*t);break
     case 'alarm':{
       const x=t%.182
       v=sin(tau*895*x)*min(1,x*220)*exp(-23*x)+(.18*h+sin(tau*1790*x)*.17)*exp(-31*x);break
     }
     case 'lock':v=(.4*sin(tau*(1222*t+5*(1-exp(-81*t))))+.38*h)*exp(-15*t)
       +(m+.41*h)*exp(-12*t);break
   }
   pcm[i]=v
 }
 // Equal-power join for noise loops. One-shots have zero ends even at
 // non-native sample rates. Keep the low end in mono for phone speakers.
 let energy=0,peak=0
 for(let i=0;i<n;i++){
   let v=pcm[i]
   if(fade&&i<fade)v=v*sqrt(i/fade)+pcm[n+i]*sqrt(1-i/fade)
   if(!fade)v*=min(1,i/28,(n-i-1)/306)
   pcm[i]=v;peak=max(peak,Math.abs(v));energy+=v*v
 }
 const gain=min(.95/peak,(fade?.206:.127)/sqrt(energy/n))
 for(let i=0;i<n;i++)pcm[i]*=gain
 return {rate,pcm:pcm.subarray(0,n),loop:!!fade}
}

/*@desktop*/// Synthesize the existing effects between loading passes. WebKit may not
// schedule idle callbacks before ignition. No audio context is opened here.
const prepared=new Map(),effects=Object.keys(seconds)
export function primeEffects(index,parts){
 if(!Number.isInteger(parts)||!Number.isInteger(index)||index<0||index>=parts)throw RangeError('Invalid preparation pass')
 for(let i=index;i<effects.length;i+=parts){
   const name=effects[i]
   if(!prepared.has(name))prepared.set(name,pressure(name))
 }
}
/*@end*/// The same mixer can be used in a live AudioContext or scheduled offline.
export function createMixer(ctx){
 const bank=new Map(),loops=new Map(),voices=new Set(),master=ctx.createGain()
 const limit=ctx.createDynamicsCompressor()
 limit.threshold.value=-11;limit.knee.value=7;limit.ratio.value=5
 limit.attack.value=.004;limit.release.value=.21
 master.gain.value=.86
 master.connect(limit);limit.connect(ctx.destination)
 function prepare(name){
   if(!bank.has(name)){
     const {pcm,rate}=/*@desktop*/prepared.get(name)??/*@end*/pressure(name),buf=ctx.createBuffer(1,pcm.length,rate)/*@desktop*/
     prepared.delete(name)/*@end*/
     buf.getChannelData(0).set(pcm);bank.set(name,buf)
   }
   return bank.get(name)
 }
 function start(name,gain,rate,pan,time,loop){
   const buffer=prepare(name),source=ctx.createBufferSource(),volume=ctx.createGain()
   const field=ctx.createStereoPanner?.()
   source.buffer=buffer;source.loop=loop;source.playbackRate.value=rate
   volume.gain.value=gain
   source.connect(volume)
   if(field){field.pan.value=pan;volume.connect(field);field.connect(master)}
   else volume.connect(master)
   const v={name,source,volume,field,rate,gain,pan}
   voices.add(v)
   source.onended=()=>{voices.delete(v);source.disconnect();volume.disconnect();field?.disconnect()}
   source.start(time)
   return v
 }
 function hit(name,gain=1,rate=1,pan=0,time=ctx.currentTime){
   return start(name,gain,rate,pan,time,false)
 }
 function release(v,time){
   const param=v.volume.gain
   param.cancelScheduledValues(time);param.setTargetAtTime(0,time,.008)
   v.source.stop(time+.05)
   voices.delete(v)
 }
 function bed(name,gain=0,rate=1,pan=0,time=ctx.currentTime){
   if(!loops.has(name)){
     if(gain<.001)return
     loops.set(name,start(name,0,rate,pan,time,true))
   }
   const v=loops.get(name)
   if(gain<.001){
     gain=0;v.quiet??=time
     if(time-v.quiet>.55){release(v,time);loops.delete(name);return}
   }else v.quiet=null
   if(Math.abs(gain-v.gain)>.001||gain===0&&v.gain){
     v.volume.gain.setTargetAtTime(gain,time,gain>v.gain?.041:.073);v.gain=gain
   }
   if(Math.abs(rate-v.rate)>.002){v.source.playbackRate.setTargetAtTime(rate,time,.063);v.rate=rate}
   if(v.field&&Math.abs(pan-v.pan)>.012){v.field.pan.setTargetAtTime(pan,time,.083);v.pan=pan}
 }
 function clear(time=ctx.currentTime){
   for(const v of voices)release(v,time)
   loops.clear()
 }
 return {hit,bed,clear,prepare}
}

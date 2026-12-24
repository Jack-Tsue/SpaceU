import {DoubleSide} from 'three'
// V3 forward assembly. Units in metres, catch rail datum y=0. The truss is
// part of the booster. Only the grid casting and its catch shoe turn on a shaft.
// Approximate form from public launch and rollout views, not engineering data.
const pi=Math.PI,tau=pi*2,{sin,cos,min,max,abs,sqrt}=Math
export function addForward({material,raw,dark,rim,quad,block,link,ring,lathe,rad,grids}){
  // Form the cap from steel gores. Offset the lap seams just enough to
  // survive minification. Uneven temper colours run toward the perimeter.
  const crown=material('Forward dome / ablation shield',.43,.57)
  const sectors=20,neck=2.47
  const cap=(a,u,lift=0)=>rad(a,(4.502+lift)*cos(u),neck+(1.87+lift)*sin(u))
  const metal=[0x918782,0xaca7a3,0x979594,0x8c8d92,0x999795,0x9c9693,0x888488,0x83797a,0x837a75,0x867b74]
  for(let j=0;j<sectors;j++){
    const a=j*tau/sectors
    for(let k=0;k<9;k++){
      const u=k*1.486/9,v=(k+1)*1.486/9
      for(let d=0;d<6;d++){
        const b=a+d*tau/120,c=a+(d+1)*tau/120
        const tone=metal[k] + ([3,-4,7,-2,4,-6,0][j%7] + (d===0?-4:0))*0x010101
        quad(crown,tone,cap(b,u),cap(c,u),cap(c,v),cap(b,v))
        if(k===1||k===4||k===7)quad(crown,0x655951,cap(b,u,.006),cap(c,u,.006),cap(c,u+.012,.006),cap(b,u+.012,.006))
      }
      quad(crown,0x625958,cap(a,u,.008),cap(a+.012,u,.008),cap(a+.012,v,.008),cap(a,v,.008))
      quad(crown,0xbcb9b7,cap(a+.002,u,.01),cap(a+.006,u,.01),cap(a+.006,v,.01),cap(a+.002,v,.01))
    }
    // Two small rows of panel fasteners down each meridian.
    for(let k=0;k<23;k++){
      const u=(k+.37)*1.405/23
      for(const side of [-1,1]){
        const w=.004/(cos(u)+.13),b=a+w*3.5*side
        quad(crown,0x493d39,cap(b-w,u,.016),cap(b+w,u,.016),cap(b+w,u+.008,.016),cap(b-w,u+.008,.016))
      }
    }
  }
  lathe(raw,0x7c7271,[[.4,4.329],[.39,4.36],[.24,4.386],[.001,4.386]],48)
  ring(rim,0xbfb8af,.34,4.385,.03,48)
  // A smooth top seat, paired struts, and clevises bolted over the shell.
  ring(raw,0x8a8884,4.521,neck,.118)
  ring(rim,0xb2b3ad,4.528,neck-.1,.035)
  lathe(raw,0x969491,[[4.198,5.455],[4.23,5.5],[4.5,5.5],[4.5,5.22],[4.326,5.224],[4.242,5.315],[4.198,5.455]],120)
  ring(rim,0xdad9d1,4.514,5.477,.044,120)
  ring(dark,0x35343a,4.51,5.248,.05,120)
  ring(raw,0x625c58,4.519,5.382,.025,120)
  for(let j=0;j<sectors;j++){
    const a=j*tau/sectors
    block(dark,0x373635,a,4.49,2.208,0,.326,.58,.112)
    block(rim,0x7d7772,a,4.56,2.48,0,.347,.25,.125)
    for(const s of [-1,1]){
      const b=a+s*pi/sectors
      const p=rad(a,4.465,2.456,s*.055),q=rad(b,4.39,5.265,-s*.129)
      const at=t=>p.clone().lerp(q,t)
      link(raw,0xb5b5b2,at(.092),at(.927),.107,12)
      for(const [m,t0,t1,r,c] of [
        [dark,-.021,.101,.078,0x555457],[raw,.051,.153,.11,0x868386],
        [rim,.144,.156,.116,0xbdbab5],[dark,.921,1.01,.079,0x504e48],
        [rim,.88,.929,.115,0xb7b8b4],[raw,.939,.984,.092,0x928a81]]){
        link(m,c,at(t0),at(t1),r,9)
      }
      block(raw,0x646361,a,4.554,2.202,.126*s,.061,.746,.118)
      block(rim,0xbeb9b0,a,4.621,2.38,.128*s,.028,.334,.022)
      block(dark,0x635e5a,b,4.436,5.196,-s*.124,.188,.205,.171)
      for(const y of [2,2.174,2.434])block(rim,0xbbb6aa,a,4.621,y,.11*s,.046,.046,.036)
      block(rim,0xc9c4b9,b,4.535,5.329,-.129*s,.063,.065,.043)
      block(dark,0x292624,b,4.46,5.472,-.26*s,.05,.061,.16)
    }
  }
  // Annular bearing, outer flange and indexed bolt heads. The shaft's
  // drive and support structure are internal on the third generation.
  const hub=(a,h)=>{
    const barrel=(m,c,r,d,l)=>link(m,c,rad(a,r,h),rad(a,r+l,h),d,36)
    barrel(dark,0x404544,4.39,.791,.127)
    barrel(raw,0x8f8c88,4.43,.735,.142)
    barrel(rim,0xbbb8b2,4.56,.716,.046)
    barrel(dark,0x403d38,4.582,.626,.099)
    barrel(raw,0x948e83,4.645,.55,.065)
    barrel(rim,0xc7c0ad,4.698,.471,.061)
    barrel(dark,0x5d5851,4.73,.416,.261)
    block(raw,0x888782,a,4.517,h,0,.888,.888,.136)
    block(dark,0x575352,a,4.694,h,0,.732,.729,.1)
    const face=(g,c,r0,r1,d,t,cy=h)=>{
      const p=(r,b)=>rad(a,d,cy+r*sin(b),r*cos(b))
      quad(g,c,p(r0,t),p(r1,t),p(r1,t+pi/18),p(r0,t+pi/18))
    }
    for(let j=0;j<36;j++){
      const b=j*pi/18
      face(raw,0x787572,.612,.717,4.6,b)
      face(rim,0xb4ab97,.553,.624,4.651,b)
      face(dark,0x565150,.466,.553,4.705,b)
      face(raw,0x938a79,.002,.464,4.754,b)
      face(raw,0x918882,.002,.415,4.985,b)
      const y=h+.667*sin(b),u=.666*cos(b)
      block(dark,0x393c39,a,4.609,y,u,.076,.076,.04)
      block(rim,0xaeb3b3,a,4.644,y,u,.051,.05,.04)
      face(dark,0x443f3a,.001,.276,4.508,2*pi*j/36,1.684)
      face(rim,0xb5b5b2,.121,.223,4.536,b,1.684)
      face(raw,0x888784,.001,.124,4.541,b,1.684)
      if(j%3===0)block(dark,0x3b3b3b,a,4.56,1.684+.178*sin(b),.178*cos(b),.04,.04,.058)
    }
    for(let i=0;i<7;i++)block(raw,0x9f9b96,a,4.52,h+1.001-.082*i,-.903,.095,.028,.04)
  }
  function fin(a,catchFin){
    const h=.706
    const grid=material('Grid vanes '+(grids.length+1),.442,.59,DoubleSide)
    grid.pivot=h
    grid.axis=rad(a,1,0)
    grids.push(grid)
    hub(a,h)
    const R=4.92,width=1.81,root=1.28,length=4.48,top=.28,base=-.28
    const pt=(r,x,y)=>rad(a,R+r,y,x)
    const corners=[[0,-.53],[root,-width],[3.59,-width],[length,-.92],[length,.92],[3.59,width],[root,width],[0,.53]]
    const pitch=2*width/8
    const notch=(v)=>base+.239*sqrt(max(0,1-(2*(v-Math.floor(v)) -1)**2))
    // Thin crossed ribs. A real milled top edge on each rib stays legible in
    // a plan view. The scallops face the engines, the upper edges stay flat.
    function rib(p,q,j,edge=false){
      const [x,y]=p,dx=q[0]-x,dy=q[1]-y,L=Math.hypot(dx,dy)
      if(L<.005)return
      const nx=-dy/L,ny=dx/L
      const width=edge?.026:.0115
      const start=edge?0:2*(x-root)/pitch,cycles=edge?Math.round(L/pitch):2*dx/pitch
      const n=edge?8:6
      function section(t){
        const r=x+t*dx,u=y+t*dy
        const low=notch(start+cycles*t)
        return [pt(r,u,low),pt(r,u,top-.013),pt(r+nx*width,u+ny*width,top),pt(r-nx*width,u-ny*width,top),pt(r+nx*width*.3,u+ny*width*.3,low+.031)]
      }
      const steel=edge?0x74777b:j%2?0x656970:0x555b60
      let prev=section(0),end=section(1)
      quad(grid,edge?0xbac1c9:0xbbbcb8,prev[2],prev[3],end[3],end[2])
      quad(grid,0xa2a09f,prev[1],prev[2],end[2],end[1])
      quad(grid,0x797e87,prev[3],prev[1],end[1],end[3])
      // Sample every rib at the exact junctions so the underside scallops
      // meet cleanly, even where the edge of the octagon clips a cell.
      for(let i=Math.floor(start*n)+1;i<=Math.ceil((start+cycles)*n);i++){
        const t=(i/n-start)/cycles
        if(t<.0001)continue
        const next=t>=1?end:section(t)
        quad(grid,steel,prev[4],next[4],next[1],prev[1])
        quad(grid,0x91969a,prev[0],next[0],next[4],prev[4])
        prev=next
      }
    }
    for(let k=0;k<8;k++){
      const p=corners[k],q=corners[(k+1)%8]
      rib(p,q,k,true)
    }
    // Half-pitch spacing between successive junctions. Eight full diamonds
    // span the wide part of the fin, clipped to the external octagon.
    for(const slope of [-1,1])for(let j=-14;j<=14;j++){
      const off=j*pitch-root*slope
      const hits=[]
      for(let k=0;k<8;k++){
        const [r0,x0]=corners[k],[r1,x1]=corners[(k+1)%8]
        const a0=x0-r0*slope-off,a1=x1-r1*slope-off
        if(a0*a1<=0&&a0!==a1)hits.push(r0+(r1-r0)*a0/(a0-a1))
      }
      if(hits.length<2)continue
      const r=max(.069,min(...hits)),end=max(...hits)
      if(end<=r)continue
      rib([r,r*slope+off],[end,end*slope+off],j)
    }
    rib([root,-width],[root,width],0,true)
    // Reinforced throat, gusset flanges and the two integrated lifting shoes.
    for(const s of [-1,1]){
      const edge=s*.545
      const r0=pt(-.093,edge,top+.015),r1=pt(.347,edge*.93,top+.017)
      const r2=pt(root,.071*s,top+.017),r3=pt(root,.003*s,top+.017)
      quad(grid,0x6b6d6c,pt(-.093,0,top+.014),r0,r1,r2)
      quad(grid,0x6b6d6c,pt(-.093,0,top+.014),r2,r3,pt(.58,.001*s,top+.014))
      for(const y of [-.214,.266]){
        link(grid,0x8a8b89,pt(-.046,edge,y),pt(root,.078*s,y),.066,6)
        link(grid,0x7b7e7f,pt(-.025,edge,y),pt(root,s*width,y),.05,6)
      }
      link(grid,0x9e9b94,pt(-.031,edge*.87,-.196),pt(-.031,edge*.87,.304),.068,9)
      for(let i=0;i<6;i++)block(grid,0xb7b9b5,a,R+.02+i*.182,.321,(.45-i*.052)*s,.051,.037,.063)
    }
    if(catchFin){
      block(grid,0x534f4b,a,4.862,-.312,0,.494,.361,.48)
      block(grid,0x76736f,a,4.867,-.512,.103,.51,.21,.44)
      block(grid,0x35322e,a,4.864,-.626,.096,.671,.133,.498)
      block(grid,0xc1bbb1,a,4.851,-.674,.102,.714,.064,.477)
      for(const s of [-1,1])block(grid,0x96948f,a,4.865,-.364,s*.221,.105,.333,.466)
    }
  }
  // The two load-bearing fins straddle the catch rails. Opposite the tower
  // is a third independently deflectable fin, without a lifting shoe.
  fin(0,true);fin(pi,true);fin(-pi/2,false)
}

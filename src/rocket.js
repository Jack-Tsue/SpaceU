import {powerpacks} from './block3.js'
import * as T from 'three'
import {addForward} from './boosterDetail.js'

const pi=Math.PI, tau=2*pi, {sin,cos,abs,max,min,exp,floor}=Math
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const rad=(a,r,y,x=0)=>vec(r*sin(a)+x*cos(a),y,r*cos(a)-x*sin(a))
const clamp=x=>min(1,max(0,x))
const mix=(a,b,t)=>a+(b-a)*t

// Tangent-space corrugation, weld discolouration, frosting, and re-entry patina.
function rolledSteel(){
  const W=768,H=2048, rows=37
  const col=new Uint8Array(W*H*4),nrm=new Uint8Array(W*H*4),mat=new Uint8Array(W*H*4)
  let seed=67899
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const lattice=Float32Array.from({length:256*256},rnd)
  function noise(x,y){
    const i=floor(x),j=floor(y),u=x-i,v=y-j
    const a=u*u*(3-2*u),b=v*v*(3-2*v),j0=(j&255)<<8,j1=((j+1)&255)<<8,x0=i&255,x1=(i+1)&255
    return mix(mix(lattice[j0+x0],lattice[j0+x1],a),mix(lattice[j1+x0],lattice[j1+x1],a),b)-.5
  }
  const px=(ar,i,r,g,b)=>{ar[i]=min(255,max(0,r)); ar[i+1]=min(255,max(0,g)); ar[i+2]=min(255,max(0,b)); ar[i+3]=255}
  const ridges=Array.from({length:rows},()=>[rnd(),rnd(),rnd(),rnd()])
  const U=Array.from({length:W},(_,x)=>{
    const a=tau*(x+.5)/W
    const trail=(k,y,w)=>max(0,1-abs(cos(k*a+y))/w)
    return {a,streak:noise(x/3,12)+.54*noise(x/11,18),grime:trail(2,.37,.16)+.75*trail(4,1,.21),
      port:trail(1,.18,.1),base:trail(2,pi/2,.41),fin:max(0,cos(2*a))**13+max(0,-sin(a))**20,
      fold:sin(13*a)+.3*sin(33*a+.52)}
  })
  for(let y=0;y<H;y++){
    const f=(y+.5)*rows/H,row=floor(f),u=f-row,v=(y+.5)/H
    const [light,heat,offset,wave]=ridges[row],line=min(u,1-u),weld=clamp(1-line*31)
    const heatAffected=exp(-line*24),weldSide=(u<.5?1:-1)*exp(-line*26)
    const scratch=noise(.7*y,6)+.42*noise(.12*y,1)
    const aft=clamp(1-v/.17),nose=clamp((v-.91)/.09)
    const shadow=clamp(1-abs(v-.974)*30),sheet=exp(-abs(v-.653)*48)
    for(let x=0;x<W;x++){
      const i=4*(y*W+x),p=U[x],a=p.a
      const patch=noise(x*.026,y*.01)+.37*noise(x*.12,y*.072)
      const grain=rnd()-.5,long=noise(x*.35,y*.007)+.58*noise(x*.85,y*.04)
      const streak=p.streak*.58+long*.62
      const mark=clamp(1-abs(sin((a-tau*offset)*.5))*48)
      const soot=clamp((aft*aft*1.04+nose*nose+.42*sheet)*(.73+.7*patch+.46*streak+.27*p.grime))
      const ao=p.fin*shadow*.34+p.base*clamp((.44-v)*10)*.19+p.port*.12
      const frost=clamp((.27-v)*8+.91*patch+.23*streak+.28*grain)*.46
      const oxide=clamp(.96*soot+.33*heatAffected+.26*max(0,streak))
      const rowsOfStuds=(abs(sin(70*a))>.786?0:1)*(.38+.62*max(0,cos(a*20))**6)*max(0,1-abs(sin(85*v*tau))*3)
      const rail=max(0,cos(20*a))**65*clamp((v-.81)*10)
      const vertical=(.77+.33*scratch)*rail
      const L=(192+26*(light-.5)+10*scratch+15*grain+12*streak+12*patch-56*weld-34*mark-19*heatAffected-64*soot+42*frost-19*vertical-37*rowsOfStuds)*(1-ao)
      px(col,i,L*(.96+.12*oxide),L*(.989-.041*oxide),L*(1.025-.164*oxide))
      const nx=.041*p.fold+.038*sin(8*a+1.6*wave+.17*f)+.092*long+.029*patch+.035*grain+.072*mark+.032*vertical
      const ny=.035*cos(3*a+2.2*wave)+.021*sin(16*u+5*a)+.034*scratch+.034*grain+.145*weldSide+.02*(heat-.5)
      px(nrm,i,128+127*nx,128+127*ny,255-63*(nx*nx+ny*ny))
      px(mat,i,255,57+28*heatAffected+13*heat+10*patch+18*streak+42*soot+73*frost+18*grain,218-49*soot-139*frost+12*grain)
    }
  }
  function map(data,srgb=false){
    const t=new T.DataTexture(data,W,H,T.RGBAFormat)
    if(srgb)t.colorSpace=T.SRGBColorSpace
    t.generateMipmaps=true;t.anisotropy=4;t.wrapS=T.RepeatWrapping
    t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.needsUpdate=true
    return t
  }
  const m=map(mat)
  return new T.MeshStandardMaterial({name:'Brushed cryogenic steel',map:map(col,true),normalMap:map(nrm),roughnessMap:m,metalnessMap:m,roughness:.9,metalness:1,envMapIntensity:1.42})
}

export function makeRocket(){
  const ship=new T.Group()
  ship.name='Super Heavy · 23'
  const groups=[],V=vec(),N=vec(),up=vec(0,1,0),C=new T.Color(),sc=vec(),M=new T.Matrix4(),NM=new T.Matrix3(),Q=new T.Quaternion(),D=vec()
  function material(name,roughness,metalness,side=T.FrontSide){
    const mat=new T.MeshStandardMaterial({name,roughness,metalness,vertexColors:true,side})
    const group={mat,p:[],n:[],c:[],i:[]}
    groups.push(group);return group
  }
  const raw=material('Rolled plate',.34,.73,T.DoubleSide)
  const dark=material('Thermal barrier',.68,.41,T.DoubleSide)
  const rim=material('Flanges',.265,.81,T.DoubleSide)
  const grids=[]
  const core=material('Nozzle interior',.54,.34,T.DoubleSide)
  core.mat.envMapIntensity=1.04
  core.mat.emissive.setRGB(.002,.0021,.0024)
  const plate=new T.BoxGeometry(),cyl=new Map()
  function add(g,geom,color,position,scale,rotation){
    C.set(color);M.compose(position,rotation,scale);NM.getNormalMatrix(M)
    const base=g.p.length/3,I=geom.index,P=geom.attributes.position,A=geom.attributes.normal
    for(let k=0;k<P.count;k++){
      V.fromBufferAttribute(P,k).applyMatrix4(M);N.fromBufferAttribute(A,k).applyNormalMatrix(NM)
      g.p.push(V.x,V.y,V.z);g.n.push(N.x,N.y,N.z);g.c.push(C.r,C.g,C.b)
    }
    if(I)for(let k=0;k<I.count;k++)g.i.push(base+I.array[k])
    else for(let k=0;k<P.count;k++)g.i.push(base+k)
  }
  function block(g,c,a,r,y,s,w,h,d,tilt=0){
    Q.setFromEuler(new T.Euler(tilt,a,0,'YXZ'))
    add(g,plate,c,rad(a,r,y,s),sc.set(w,h,d),Q)
  }
  function link(g,c,p,q,r,n=8){
    if(!cyl.has(n))cyl.set(n,new T.CylinderGeometry(1,1,1,n,1,true))
    D.subVectors(q,p)
    const l=D.length()
    if(l<.0001)return
    Q.setFromUnitVectors(up,D.normalize())
    add(g,cyl.get(n),c,V.lerpVectors(p,q,.5),sc.set(r,l,r),Q)
  }
  const ring=(g,c,r,y,h,n=96)=>link(g,c,vec(0,y-h*.5),vec(0,y+h*.5),r,n)
  function quad(g,col,a,b,c,d){
    const start=g.p.length/3
    N.subVectors(b,a).cross(D.subVectors(d,a)).normalize()
    C.set(col)
    for(const p of [a,b,c,d]){
      g.p.push(p.x,p.y,p.z)
      g.n.push(N.x,N.y,N.z);g.c.push(C.r,C.g,C.b)
    }
    g.i.push(start,start+1,start+2,start,start+2,start+3)
  }
  function lathe(g,color,path,n=96,x=0,z=0){
    const geom=new T.LatheGeometry(path.map(([r,y])=>new T.Vector2(r,y)),n)
    add(g,geom,color,vec(x,0,z),sc.set(1,1,1),Q.identity())
  }
  // Per-ring tint keeps the rolled lip, hot nickel, and shadowed chamber in one draw.
  function nozzle(g,section,n,x,z,phase){
    const offset=g.c.length
    lathe(g,0xffffff,section,n,x,z)
    for(let row=0;row<section.length;row++){
      C.set(section[row][2])
      for(let k=0;k<=n;k++){
        const u=k*tau/n, light=.89+.075*cos(5*u+phase)+.062*sin(9*u-2*phase)+.077*sin(phase)+.046*cos(7*u-1.94*phase+row*.13)
        const b=offset+3*(k*section.length+row)
        g.c[b]=C.r*light;g.c[b+1]=C.g*light;g.c[b+2]=C.b*light
      }
    }
  }
  const shell=new T.Mesh(new T.CylinderGeometry(4.5,4.5,65.07,128,1,true),rolledSteel())
  shell.name='Pressure vessel';shell.position.y=-30.065;shell.castShadow=shell.receiveShadow=true;ship.add(shell)
  for(let j=1;j<37;j++){
    const y=2.47-j*65.07/37
    ring(raw,j%4===2?0x888988:0xa2a09a,4.509,y,.027)
    if(j===13||j===14||j===34)ring(rim,0xbdbbb1,4.52,y+.07,.039)
  }

  addForward({material,raw,dark,rim,quad,block,link,ring,lathe,rad,grids})
  // Retractable interface hardware, separate from the fixed truss and fins.
  // The travel and representative positions are visual approximations.
  const pins=new T.InstancedMesh(new T.CylinderGeometry(.079,.095,.242,12),new T.MeshStandardMaterial({color:0xa2a6aa,roughness:.39,metalness:.79}),20)
  pins.name='Interstage coupling actuators'
  for(let i=0;i<pins.count;i++){
    const a=(i+.5)*tau/pins.count
    pins.setMatrixAt(i,new T.Matrix4().makeTranslation(4.405*sin(a),0,4.405*cos(a)))
  }
  pins.receiveShadow=true;ship.add(pins)
  ship.userData.retract=(amount=0)=>{pins.position.y=5.42-.235*min(1,max(0,amount))}
  ship.userData.retract()
  // These are control deflections in radians about the radial bearings.
  // A zero command leaves the fins out, parallel to the plane of the truss.
  ship.userData.finCount=grids.length
  const vanes=[]
  ship.userData.setFins=(pitch=0,roll=0)=>{
    for(const m of vanes){
      const axis=m.userData.axis
      m.quaternion.setFromAxisAngle(axis,min(.38,max(-.38,pitch*axis.x+roll*axis.z)))
    }
  }

  // Donor umbilicals and four full-length chines are mounted with powerpacks.
  // Keep the forward harnesses above the donor's instrumentation belt.
  for(let k=0;k<8;k++){
    const a=(k+.5)*pi/4
    for(const y of [-1.87]){
      link(raw,0x8e8c85,rad(a,4.44,y),rad(a,4.61,y),.153,12)
      link(dark,0x313235,rad(a,4.61,y),rad(a,4.672,y),.118,12)
      block(dark,0x292c2e,a,4.666,y,0,.137,.147,.017)
    }
    if(k!==1&&k!==2)continue
    for(const x of [-.15,.15]){
      link(raw,0x93968e,rad(a,4.52,-6.72,x),rad(a,4.52,-3.27,x),.051,6)
      link(rim,0xb9bbb4,rad(a,4.52,-3.27,x),rad(a,4.474,-2.27,x*.27),.048,6)
      link(rim,0x818078,rad(a,4.52,-6.72,x),rad(a,4.475,-7.69,x*.27),.047,6)
    }
    block(dark,0x4f5354,a,4.5,-5,0,.294,3.46,.101)
    for(let j=0;j<8;j++)block(raw,0x8e8c85,a,4.56,-3.4-j*.45,0,.404,.061,.036)
  }

  // Aft thrust section, launch clamps, exposed turbine plumbing.
  lathe(dark,0x373939,[[4.4,-63.44],[4.5,-63.39],[4.5,-62.49],[4.472,-62.41]])
  lathe(core,0x17181a,[[.001,-63.23],[4.456,-63.23]])
  for(const r of [1.485,2.895,4.308]){
    lathe(raw,0x66676a,[[r-.071,-63.22],[r-.079,-63.52],[r+.069,-63.52],[r+.069,-63.22]])
    lathe(rim,0x929292,[[r-.085,-63.5],[r-.085,-63.56],[r+.075,-63.56],[r+.075,-63.5]])
  }
  lathe(raw,0x989997,[[4.501,-61.48],[4.565,-61.515],[4.565,-61.655],[4.49,-61.685]])
  lathe(rim,0xc4beb4,[[4.503,-62.111],[4.554,-62.146],[4.554,-62.226],[4.494,-62.255]])
  ring(raw,0x7c796f,4.536,-62.48,.127)
  lathe(rim,0xb4b1ab,[[4.506,-63.269],[4.58,-63.335],[4.58,-63.422],[4.476,-63.45],[4.38,-63.443]])
  for(let j=0;j<20;j++){
    const a=j*tau/20
    block(dark,0x24262a,a,4.479,-62.31,0,.805,1.61,.165)
    block(raw,0x797572,a,4.553,-62.08,0,.549,1.183,.099)
    block(dark,0x26282a,a,4.597,-62.22,0,.327,.465,.021)
    block(dark,0x3b3b39,a,4.613,-62.21,0,.208,.322,.021)
    block(rim,0x969598,a,4.618,-61.661,0,.469,.102,.084)
    for(const s of [-1,1]){
      block(raw,0x98948c,a,4.563,-62.703,.37*s,.083,1.39,.152)
      for(const h of [-62.11,-62.346,-63.123])block(rim,0xcbcaca,a,4.647,h,.37*s,.052,.051,.017)
      link(rim,0x8e9298,rad(a,4.579,-63.147,.282*s),rad(a,4.547,-62.645,.092*s),.036,6)
      link(raw,0x82817b,rad(a,4.44,-63.14,.34*s),rad(a,3.63,-64.44,.26*s),.056,6)
    }
    block(dark,0x43413c,a,4.493,-63.216,0,.58,.219,.202)
    block(raw,0x908b81,a,4.564,-63.291,0,.548,.087,.174)
    const b=a+pi/20
    block(dark,0x272929,b,4.505,-62.963,0,.432,.459,.07)
    for(let k=0;k<4;k++)block(raw,0x757579,b,4.546,-62.818-k*.095,0,.398,.031,.084,.36)
    for(const s of [-1,1])block(raw,0x999696,b,4.561,-62.962,.214*s,.03,.468,.088)
    link(raw,0x898c88,rad(b,2.97,-63.37),rad(b,4.33,-63.38),.088)
    link(rim,0xbcb9ae,rad(b,3.69,-63.51),rad(b,4.294,-63.83),.058)
    block(raw,0x8d908e,b,4.23,-63.75,0,.193,.39,.22)
    block(rim,0xb3b5b5,b,4.23,-63.96,0,.164,.06,.205)
  }
  powerpacks(ship)
  for(const b of groups){
    const geom=new T.BufferGeometry()
    for(const [name,key] of [['position','p'],['normal','n'],['color','c']])geom.setAttribute(name,new T.Float32BufferAttribute(b[key],3))
    geom.setIndex(b.i);geom.computeBoundingSphere()
    const m=new T.Mesh(geom,b.mat)
    if(b.pivot){m.position.y=b.pivot;m.userData.axis=b.axis;vanes.push(m)}
    m.name=b.mat.name;m.receiveShadow=true;m.castShadow=b!==core;ship.add(m)
  }
  return ship
}

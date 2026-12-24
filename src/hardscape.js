import * as T from 'three'
import {sitePolygons} from './site.js'

// Local X points towards the catch tower. Local Z follows the flame trench.
// Apron details are an interpretation of the pad footprint, not survey data.
export function addHardscape(parent,small=false){
  const root=new T.Group(),pad=new T.Group()
  root.name='Pad 2 / paved apron and sea wall'
  pad.rotation.y=Math.PI/5
  root.add(pad);parent.add(root)
  const {sin,PI,hypot,floor,max,min}=Math
  let seed=30713
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const tint=(col,k=1)=>new T.Color(col).multiplyScalar(k)
  const N=small?256:512,data=new Uint8Array(N*N*4)
  const grain=Float32Array.from({length:N*N},()=>rnd()-.5)
  function noise(x,z){
    const i=floor(x),j=floor(z),u=x-i,v=z-j
    const a=i&(N-1),b=(i+1)&(N-1),c=(j&(N-1))*N,d=((j+1)&(N-1))*N
    return (grain[c+a]*(1-u)+grain[c+b]*u)*(1-v)+(grain[d+a]*(1-u)+grain[d+b]*u)*v
  }
  // Broom finish, wet patches and exposed aggregate. Mipmaps keep the fine
  // relief quiet in orbital views. The displacement here is only millimetres.
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const k=i+j*N
    const x=i/N,z=j/N
    const p=noise(x*8,z*8),q=noise(x*32,z*32),r=noise(x*128,z*128)
    const t=noise(x*256,z*16)
    const m=min(254,224+27*p+24*q+23*r+18*t+grain[k]*44-31*max(0,.1-p-q)**2)
    data.set([m+1,m,m-3,255],4*k)
  }
  const map=new T.DataTexture(data,N,N)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.needsUpdate=map.generateMipmaps=true
  map.anisotropy=small?2:4
  const concrete=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.92,
    bumpMap:small?null:map,bumpScale:.012})
  const detail=new T.MeshStandardMaterial({vertexColors:true,roughness:.73,metalness:.13})
  const painted=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.9,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  // Merge the strips into a single draw per finish. Winding of ground-level
  // loops is clockwise seen from above in X,Z, so reverse the top triangles.
  function batch(){
    const pos=[],rgb=[],uv=[],ids=[]
    return {
      poly(points,c,reverse=false){
        const k=pos.length/3
        for(let j=0;j<points.length;j++){
          const [x,y,z]=points[j]
          pos.push(x,y,z);uv.push((x+.13*z+y)/13.1,(z-.13*x+y)/13.1)
          const col=Array.isArray(c)?c[j]:c
          rgb.push(col.r,col.g,col.b)
          if(j>1)ids.push(k,k+j-(reverse?0:1),k+j-(reverse?1:0))
        }
      },
      finish(group,name,mat,cast){
        const g=new T.BufferGeometry()
        for(const [key,a,n] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])g.setAttribute(key,new T.Float32BufferAttribute(a,n))
        g.setIndex(ids);g.computeVertexNormals();g.computeBoundingSphere()
        const m=new T.Mesh(g,mat);m.name=name;m.castShadow=cast;m.receiveShadow=true;group.add(m)
      }
    }
  }
  const deck=batch(),stripes=batch(),grates=batch(),retaining=batch()
  const top=-.088 // Site occlusion lies at -.081, the survey grading at -.12.
  function quad(b,x,z,w,d,y,c){
    b.poly([[x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2]],c)
  }
  // Section the pad into separate concrete pours and clip the outside cuts
  // to the diagonal access road, pipe chase and the two trench outlets.
  const outline=[[-40,-16],[-18,-49.5],[29,-49.5],[42,-30],[42,23],[24,49.5],[-21,49.5],[-40,20]]
  function clip(loop,a,b){
    const signed=([x,z])=>(x-a[0])*(a[1]-b[1])+(z-a[1])*(b[0]-a[0])
    const out=[]
    for(let i=0;i<loop.length;i++){
      const p=loop[i],q=loop[(i+1)%loop.length],u=signed(p),v=signed(q)
      if(u>=0)out.push(p)
      if((u<0&&v>0)||(u>0&&v<0)){
        const t=u/(u-v)
        out.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])
      }
    }
    return out
  }
  deck.poly(outline.map(([x,z])=>[x,-.115,z]),tint(0x464540),true)
  for(let x=-40;x<42;x+=5)for(let z=-49.5;z<49;z+=5.5){
    let p=[[x,z],[x+5,z],[x+5,z+5.5],[x,z+5.5]]
    for(let i=0;i<outline.length&&p.length;i++)p=clip(p,outline[i],outline[(i+1)%outline.length])
    if(p.length<3)continue
    const n=p.length,cx=p.reduce((s,a)=>s+a[0],0)/n,cz=p.reduce((s,a)=>s+a[1],0)/n
    const range=hypot(cx,cz)
    const plume=Math.exp(-cx*cx/171-cz*cz/930)
    const wear=.95+.105*rnd()+.045*sin(.14*cx+.046*cz)-.28*plume-.26*Math.exp(-range*range/112)
    const c=tint(rnd()<.09?0xaba89f:rnd()<.18?0xaaa49b:0xb5b1a6,wear)
    const grime=tint(0x645e58,wear)
    const height=top-.003*rnd()
    const ring=(k,y)=>p.map(([u,v])=>[u+(cx-u)*k,y,v+(cz-v)*k])
    const ledge=ring(.007,-.114),lip=ring(.017,height-.005),center=ring(.054,height)
    deck.poly(center,c,true)
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      const edge=c.clone().multiplyScalar(.78+.13*rnd())
      deck.poly([ledge[i],lip[i],lip[j],ledge[j]],[grime,edge,edge,grime])
      deck.poly([lip[i],center[i],center[j],lip[j]],[edge,c,c,edge])
    }
  }
  // Tie the footings and trench abutments into the slab. The tower's
  // concrete box starts at -.05 and the two trench walls start at zero.
  const boxes=[],rods=[],o=new T.Object3D()
  function part(set,x,y,z,w,h,d,c,a=0){
    o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(0,-a,0);o.updateMatrix()
    set.push([o.matrix.clone(),tint(c,.94+rnd()*.11)])
  }
  const box=(...p)=>part(boxes,...p)
  const post=(x,y,z,r,h,c)=>part(rods,x,y,z,r,h,r,c)
  const lead=0x474949,alloy=0x838783,seal=0x383c3d,buff=0xada89b,amber=0xc7903e
  box(26,-.066,0,23.95,.158,22.9,0x77766e)
  box(26,.064,0,23.56,.16,22.56,0x8b8880)
  const section=[[13.65,17.8],[20.1,17],[27.5,14.2],[35,12.2],[49.6,11.1]]
  for(const s of [-1,1]){
    for(let i=1;i<section.length;i++){
      const [a,u]=section[i-1],[b,v]=section[i]
      const ring=[[ -u-.18,s*a],[u+.18,s*a],[v+.18,s*b],[-v-.18,s*b]]
      const high=ring.map(([x,z])=>[x,.012,z]),low=ring.map(([x,z])=>[x,-.12,z])
      deck.poly(high,tint(0x5e5c57),s>0)
      for(let j=0;j<4;j++){
        if((j===0&&i!==1)||(j===2&&i!==section.length-1))continue
        const k=(j+1)%4
        deck.poly([low[j],high[j],high[k],low[k]],tint(0x5e5c57),s<0)
      }
    }
  }
  // Cast steel channel sections. A slotted drain has a dark bottom behind
  // the transverse slats and a continuous zinc lip at each side.
  function channel(x,z,len){
    quad(grates,x,z,.59,len,-.073,tint(0x272c2c))
    for(const side of [-1,1]){
      box(x+.293*side,-.063,z,.067,.08,len,alloy)
      quad(grates,x+side*.114,z,.022,len,-.049,tint(lead))
    }
    const count=Math.round(len/(small?.225:.126))
    for(let j=0;j<count;j++){
      const stop=j%14===0
      quad(grates,x,z+len*((j+.5)/count-.5),.531,stop?.108:.045,-.032,tint(stop?alloy:0x747978,.84+rnd()*.26))
    }
  }
  channel(-24.96,2,47)
  channel(39.68,-2,35)
  channel(18.4,30,29)
  for(const s of [-1,1]){
    // Short protective kerbs and mushroom-topped posts flank the pipe
    // transitions. Leave the full mouth of each trench open.
    for(let i=0;i<5;i++){
      const z=s*(13.38+i*3.2)
      box(-21.78,.049,z,.5,.33,3.03,0x8e8b81)
      box(-21.78,.219,z,.4,.057,3.02,buff)
      if(i%2===0){
        post(-21.77,.68,z,.147,.88,amber)
        post(-21.77,1.07,z,.157,.115,seal)
        post(-21.77,.305,z,.268,.106,lead)
      }
    }
    for(let k=0;k<2;k++){
      const x=-21.77
      box(x,.68+k*.365,s*19.78,.095,.074,12.81,0xb2894f)
    }
  }
  // Broken cream perimeter stripes and worn chevrons on the service lanes.
  const paintY=-.078
  function paint(x,z,w,d,tone){
    quad(stripes,x,z,w,d,paintY,tint(tone,.78+rnd()*.26))
  }
  for(let j=-4;j<=4;j++){
    paint(-29.75,1+j*4.75,.142,2.3,0xd9c085)
    paint(-26.52,1+j*4.75,.104,4.71,0xe4dfcc)
  }
  for(let i=0;i<9;i++){
    const z=12.65+1.66*i
    for(const s of [-1,1]){
      const x=-23.3
      stripes.poly([[x-.94,paintY,z*s],[x-.94,paintY,(z+.25)*s],[x+.93,paintY,(z+1.7)*s],[x+.93,paintY,(z+1.45)*s]],tint(0xd3aa56,.69+rnd()*.29),s<0)
    }
  }
  for(const x of [20.8,35.7]){
    paint(x,14.47,2.23,.12,0xe7e1ce);paint(x,20.97,2.23,.12,0xe7e1ce)
    for(const k of [-1,1])paint(x+1.055*k,17.72,.12,6.35,0xe7e1ce)
  }
  // Electrical service kiosks outside the trench, with grated doors,
  // sacrificial bollards, drop steps and conduit glands on the end plates.
  function cabinet(x,z,s){
    box(x,.019,z,2.02,.238,5.75,0x787872)
    box(x,.24,z,1.28,.28,4.73,lead)
    box(x,1.31,z,1.16,1.96,4.59,0x989995)
    box(x,2.333,z,1.35,.108,4.84,0xc2c2b9)
    box(x+.83*s,.156,z,.40,.075,4.56,alloy)
    for(let i=-2;i<=2;i++){
      const v=z+i*.894
      box(x+.589*s,1.316,v,.037,1.804,.85,0x777f80)
      box(x+.618*s,1.329,v,.035,1.739,.808,0xadb2ad)
      box(x+.654*s,1.364,v+.276,.052,.226,.05,seal)
      if(!small)for(let k=0;k<5;k++)box(x+.64*s,1.85+k*.055,v,.034,.026,.55,lead)
    }
    for(const d of [-1,1])for(const u of [-1,1]){
      const p=x+u*.768,v=z+d*3.053
      post(p,.43,v,.143,1.065,amber);post(p,.766,v,.15,.143,lead)
      post(p,.008,v,.29,.2,alloy)
    }
  }
  cabinet(-35.3,-8.8,1)
  cabinet(36.75,-24.05,-1)
  // Dune-side concrete flood wall follows the surveyed western and southern
  // boundaries. A battered toe, coping, joints and weep slots give it depth.
  function wall([ax,az],[bx,bz],height){
    const length=hypot(bx-ax,bz-az),e=(bx-ax)/length,f=(bz-az)/length
    const point=(u,v,y)=>[ax+u*e-v*f,y,az+u*f+v*e]
    const count=Math.ceil(length/4.8)
    for(let i=0;i<count;i++){
      const a=.06+i*length/count,b=(i+1)*length/count-.06
      const gain=.89+.15*rnd(),cap=height+.015*rnd()
      const profile=[[.38,-.52],[.38,.15],[.71,cap-.12],[.66,cap],[1.16,cap],[1.20,cap-.12],[1.55,.15],[1.55,-.52]]
      const colors=[0x77756f,0x9d9a92,0xb5b1a9,0xc3c1b8,0xa9a69c,0xa6a295,0x706c65]
      for(let j=1;j<profile.length;j++){
        const q=profile[j-1],r=profile[j]
        retaining.poly([point(a,...q),point(a,...r),point(b,...r),point(b,...q)],tint(colors[j-1],gain))
      }
      // Close the concrete ends with strips so even the stepped coping is solid.
      for(const u of [a,b])for(let j=0;j<3;j++){
        retaining.poly([point(u,...profile[j]),point(u,...profile[7-j]),point(u,...profile[6-j]),point(u,...profile[j+1])],tint(0x6f6c66,gain),u===b)
      }
    }
  }
  const p=sitePolygons[0]
  wall(p[18],p[19],1.46)
  wall(p[19],p[20],1.46)
  wall(p[20],p[0],2.15)
  const metal=new T.MeshStandardMaterial({metalness:.26,roughness:.64})
  for(const [set,g,name] of [[boxes,new T.BoxGeometry(),'Pipe protection and service cabinets'],[rods,new T.CylinderGeometry(.5,.5,1,10),'Impact bollards']]){
    const m=new T.InstancedMesh(g,metal,set.length)
    set.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,c)})
    m.name=name;m.castShadow=m.receiveShadow=true;pad.add(m)
  }
  deck.finish(pad,'Apron / cut concrete pours',concrete,false)
  grates.finish(pad,'Apron / trench drains',detail,false)
  stripes.finish(pad,'Apron / traffic markings',painted,false)
  retaining.finish(root,'Sea wall / cap and battered footing',concrete,true)
  return root
}

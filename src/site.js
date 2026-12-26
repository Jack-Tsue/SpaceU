import * as T from 'three'

// North-up January 2026 NOAA reference. Coordinates are metres east and south of Pad 2.
export const sitePolygons=[
  [[-63,-134],[-8,-147],[50,-142],[99,-134],[496,-16],[538,-3],[518,73],[502,95],[488,75],[462,68],[413,146],[328,183],[287,170],[284,139],[251,132],[211,122],[181,87],[189,47],[157,25],[56,70],[-48,92]],
  [[55,-140],[62,-202],[115,-211],[132,-190],[119,-126]]
]

export function addSite(scene){
  const site=new T.Group()
  site.name='Starbase  /  January 2026 site plan'
  scene.add(site)
  const {cos,sin,PI,min,max,abs,hypot}=Math, sides=[-1,1]
  const V=(...a)=>new T.Vector3(...a),up=V(0,1,0)
  let seed=221612
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const steel=0x717576,satin=0xb3b5ae,ash=0x4d5254,shadow=0x303739,ochre=0xbe8742,pearl=0xc9c8be
  const noise=new Uint8Array(128*128*4)
  for(let x=0;x<128;x++){
    let stain=rnd()**3*27
    for(let y=0;y<128;y++){
      const seam=x%16===0?-27:x%16===1?11:0
      const v=min(252,237+seam-rnd()*19-stain)
      noise.set([v+2,v,v-2,255],4*(x+y*128))
      stain*=.967
    }
  }
  function tex(data,w,h){
    const t=new T.DataTexture(data,w,h)
    t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
    t.generateMipmaps=t.needsUpdate=true
    return t
  }
  const map=tex(noise,128,128)
  const metal=new T.MeshStandardMaterial({map,metalness:.39,roughness:.59})
  const paint=new T.MeshStandardMaterial({map,metalness:.13,roughness:.79})
  const vent=new T.CylinderGeometry(.5,.5,1,8),cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(.5,.5,1,8,1,true)
  const shell=new T.CylinderGeometry(.5,.5,1,18), dome=new T.SphereGeometry(.5,16,5,0,2*PI,0,PI/2)
  const o=new T.Object3D(), sets=new Map()
  let ox=0,oz=0,angle=0,ca=1,sa=0
  function orient(x=0,z=0,a=0){
    ox=x;oz=z;angle=a;ca=cos(a);sa=sin(a)
  }
  const point=(x,y,z)=>V(ox+ca*x-sa*z,y-.12,oz+sa*x+ca*z)
  function put(g,m,c,cast){
    const key=g.id*10000+m.id*2+Number(cast)
    if(!sets.has(key))sets.set(key,{g,m,cast,items:[]})
    o.updateMatrix()
    sets.get(key).items.push([o.matrix.clone(),new T.Color(c).multiplyScalar(.93+.13*rnd())])
  }
  function add(x,y,z,w,h,d,c=steel,g=cube,m=metal,pitch=0,yaw=0){
    o.position.copy(point(x,y,z));o.scale.set(w,h,d)
    o.rotation.set(pitch,-angle-yaw,0,'YXZ')
    put(g,m,c,y>.23 && max(w,h,d)>.52)
  }
  function line(a,b,d,c=steel,g=tube){
    const u=point(...a),v=point(...b).sub(u)
    o.position.copy(u).addScaledVector(v,.5);o.scale.set(d,v.length(),d)
    o.quaternion.setFromUnitVectors(up,v.normalize())
    put(g,metal,c,d>.25)
  }

  // Soft contact darkening only. Directional shadows are cast by the meshes.
  const W=1536,H=896,S=2, mask=new Uint8Array(W*H*4)
  function occlude(x,z,w,d,strength=.38,blur=1.9) {
    const p=point(x,0,z),cx=(p.x+120)*S,cy=(206-p.z)*S
    const rx=(w*abs(ca)+d*abs(sa))*.5+blur,rz=(w*abs(sa)+d*abs(ca))*.5+blur
    for(let j=max(0,Math.floor(cy-rz*S));j<min(H,cy+rz*S);j++){
      for(let i=max(0,Math.floor(cx-rx*S));i<min(W,cx+rx*S);i++){
        const u=(i-cx)/S,v=(cy-j)/S
        const dist=max(abs(u*ca+v*sa)-w*.5,abs(v*ca-u*sa)-d*.5)
        const t=1-max(0,min(1,dist/blur)),k=(j*W+i)*4
        mask[k]=11;mask[k+1]=14;mask[k+2]=16
        mask[k+3]=max(mask[k+3],255*strength*t*t*(3-2*t))
      }
    }
  }
  const pts=[],tints=[],idx=[]
  function face(a,b,c,d,color){
    const k=pts.length/3,u=new T.Color(color).multiplyScalar(.94+rnd()*.12)
    for(const p of [a,b,c,d]){pts.push(...point(...p).toArray());tints.push(u.r,u.g,u.b)}
    idx.push(k,k+1,k+2,k,k+2,k+3)
  }
  // The open ends of the bidirectional flame trench flank the mount.
  orient(0,0,-PI/5)
  for(const sign of sides){
    const O=(x,h,z)=>[x,h,z*sign]
    occlude(0,26*sign,20,26,.48)
    const profile=[[13.65,14.35,8.05,17.8],[20.1,14.2,8.25,17],[27.5,10.6,8.6,14.2],[35,5.7,9.3,12.2],[49.6,.49,10.4,11.1]]
    for(let i=0;i<profile.length-1;i++){
      const [a,h,w,d]=profile[i],[b,H,U,D]=profile[i+1]
      face(O(-w,.14,a),O(w,.14,a),O(U,.14,b),O(-U,.14,b),i<2?0x504e49:0x716f69)
      for(const side of sides){
        const A=O(w*side,h,a),B=O(U*side,H,b)
        const C=O((w+.94)*side,h,a),D1=O((U+.94)*side,H,b)
        const E=O(d*side,.12,a),F=O(D*side,.12,b)
        face(A,B,O(U*side,.12,b),O(w*side,.12,a),i<2?0x696964:0x87847b)
        face(A,C,D1,B,0x938f87);face(C,D1,F,E,0x8c887f)
        line(C,D1,.2,0x777977,cube)
        line(C,E,.14,0x65645e,cube)
        if(i===0)face(A,C,E,O(w*side,.12,a),ash)
        if(i===3)face(B,D1,F,O(U*side,.12,b),ash)
        for(let j=1;j<=3;j++) {
          const f=j/4
          line(O((w+.94+(d-w-.94)*f)*side,h*(1-f)+.16,a),O((U+.94+(D-U-.94)*f)*side,H*(1-f)+.16,b),.089,0x736e62,cube)
        }
      }
    }
    for(let j=-10;j<=10;j++){
      line(O(j*.74,.39,13.75),O(j*.74,.34,26),.38,0x3b3d3d)
      line(O(j*.74,.39,13.75),O(j*.74,4.8,12.85),.39,0x404648)
    }
    for(let j=0;j<3;j++){
      const x=-18.7-j*.68
      line(O(x,.74,12),O(x,.74,26),.47,satin)
      line(O(x,.74,26),O(-10.35,11.81,24),.47,steel)
    }
    for(let j=0;j<4;j++)add(-19.72,.27,sign*(12+j*4.45),3.21,.58,.44,ash)
  }
  occlude(0,0,27,26,.56,4)
  occlude(26,0,22.4,22.2,.49,3)
  for(let i=0;i<6;i++){
    const x=22+i*1.02
    line([x,1.56,-12],[x,1.56,-41],.71,steel)
    line([x,1.56,-41],[x+12,1.56,-51],.71,satin)
  }
  for(let i=0;i<5;i++)add(24.41,.61,-13-6.63*i,7.16,1.25,.69,ash)

  // Tank and feed axes follow the road, rotated 16.7 degrees from east.
  orient(299,-3,.291)
  function bullet(x,z,L,d,c){
    const y=d*.5+.92
    occlude(x,z,d*.89,L+d*.42,.57,2.3)
    add(x,y,z,d,L,d,c,shell,paint,PI/2)
    for(const s of sides){
      add(x,y,z+s*L*.5,d,d*.73,d,c,dome,paint,s*PI/2)
      add(x,.77,z+s*L*.32,d*1.05,1.54,1.71,ash,cube,paint)
      add(x,y,z+s*L*.32,d+.12,.23,d+.12,0x969794,shell,metal,PI/2)
      add(x,y+.5*d,z+s*L*.39,.49,.7,.49,satin,tube)
      if(d>5){
        add(x,.97+y*.6,z+s*(L*.5+d*.34),.33,y+.75,.33,steel,tube)
        add(x,y+.51*d,z+s*L*.21,.72,.26,.72,satin,shell)
        add(x,y+.49*d,z+s*L*.21,1.16,.14,1.16,steel,shell)
      }
    }
    add(x-d*.505,y+.17,z,.14,L*.99,.14,0x8f9593,tube,metal,PI/2)
  }
  for(let i=0;i<17;i++)bullet(-53.3+i*7.31,-.65,44.3,6.66,i===13?0xb9bbb6:0xd1d1c9)
  for(let i=0;i<6;i++)bullet(-225+4.06*i,12,33.6,3.55,pearl)
  for(let i=0;i<7;i++)bullet(-201+4.23*i,18,23.3,3.49,satin)
  for(let i=0;i<2;i++)bullet(153+10.8*i,-15,33,8.93,pearl)
  function rack(a,b,z,h,n){
    const d=n*.83+.42,m=Math.ceil((b-a)/10)
    occlude((a+b)/2,z,b-a,d,.21,2.65)
    for(let j=0;j<n;j++){
      const zz=z+.83*(j-(n-1)*.5)
      line([a,h+.54,zz],[b,h+.54,zz],j%2?.53:.62,j%3?satin:steel)
      for(let u of [a,b])line([u,.42,zz],[u,h+.54,zz],.5,steel)
    }
    for(let i=0;i<=m;i++){
      const x=a+(b-a)*i/m
      for(let s of sides)add(x,h/2,z+s*d*.5,.37,h,.34,ash)
      add(x,h,z,.47,.58,d+.72,steel)
      if(i===m)break
      const p=(b-a)/m
      for(let s of sides){
        const u=z+s*d*.5
        line([x,h-1.21,u],[x+p,h-1.21,u],.19,ash,cube)
        for(let j=0;j<4;j++)line([x+p*j*.25,h-(j%2)*1.22,u],[x+p*(j+1)*.25,h-(1-j%2)*1.22,u],.153,steel,cube)
      }
    }
  }
  rack(-245,-175,34.1,4.65,4)
  rack(-130,79,27.4,4.6,4)
  rack(-118,68,-33,3.74,5)
  rack(-106,175,-50.4,3.27,4)
  rack(90,149,10,3.75,3)
  rack(-236,-169,-21.5,3.2,4)
  for(const [x,a,b,n] of [[73,-46,29,5],[-241,-17,34,4],[180,-49,3,3],[-60,-33,25,3]]){
    for(let i=0;i<n;i++)line([x+i*.85,3.6,a],[x+i*.85,3.6,b],.56,i%2?satin:steel)
    for(let j=a;j<b;j+=8.1)add(x+n*.4,1.55,j,n*.93,3.12,.51,ash)
  }
  function pumps(x,z,n,width=4.74){
    for(let j=0;j<n;j++){
      const u=x+width*j,h=2.34+1.1*rnd()
      occlude(u,z,width-1,7,.45)
      add(u,.38,z,width-.3,.76,7.91,ash)
      add(u,h*.52,z,width-.84,h,6.98,j%3?0x777a78:0x616665,cube,paint)
      add(u,h+.16,z,width-.39,.24,7.27,0x979b98)
      for(const s of sides){
        const b=z+s*1.71
        add(u,h+.44,b,2.29,.41,2.29,ash,vent)
        add(u,h+.69,b,1.37,.14,1.37,steel,vent)
      }
      for(let k=0;k<4;k++)add(u,1.1+k*.4,z+3.51,width-1,.14,.22,shadow)
    }
  }
  for(let g of [[-125,-8,12],[-125,13,10],[-105,-23,9],[-238,-13,7],[-255,1,5],[-260,14,5],[27,-42,8],[89,-21,5],[94,-2,4],[-247,49,4]])pumps(...g)
  function building(x,z,w,d,h,c,n){
    occlude(x,z,w,d,.47,3.9)
    add(x,h*.5,z,w,h,d,c,cube,paint)
    add(x,h,z,w+.4,.58,d+.44,ash)
    add(x,h+.36,z,w+.33,.34,d+.4,0xb3b3a9,cube,paint)
    for(let s of sides)add(x,h+.69,z+s*d*.5,w,.35,.17,satin)
    for(let i=0;i<n;i++){
      const u=x-w*.5+4+i*6.58
      add(u,h*.35,z+d*.5,5.1,h*.7,.26,i%3?ash:shadow)
      add(u,h*.72,z+d*.5+.41,5.48,.25,1.06,steel)
      for(let j=-1;j<=1;j++)add(u+j*1.39,.49*h,z+d*.5+.18,1.18,.54,.13,0x262e33)
    }
    for(let i=0;i<w/18;i++){
      const u=x-w*.33+i*11.9
      add(u,h+1.14,z-2,4.1,1.2,3.1,0x8d8c84)
      for(let s of sides)add(u+s*1.08,h+1.86,z-2,1.57,.28,1.57,ash,shell)
    }
    for(let j=0;j<d*.37;j++)add(x,h+.56,z-d*.48+j*2.52,w,.071,.098,steel)
  }
  building(-222,-41,48,18,6.6,0x7f8181,5)
  building(-148,-44,49,24,7.31,0x999b98,6)
  building(-192,-11.1,24,8.9,4.37,steel,3)
  building(124,-13,21,15,5.7,0x8c8885,2)
  building(-54,116,33,15,4.37,0x92948d,2)
  /*@desktop*/const paving=globalThis.spaceuVisuals?.coastSurvey?.servicePaving?.(T)
  /*@end*/function barrier(a,b,z,h=3){
    const n=Math.ceil((b-a)/4.3)
    for(let i=0;i<n;i++){
      const x=a+(i+.5)*(b-a)/n
      /*@desktop*/if(paving&&z===-58&&Math.abs(x+244)<8){
        // The north driveway crosses this blast wall. Leave a flush
        // concrete threshold and preserve the two seeded colour samples.
        add(x,.017,z,(b-a)/n-.09,.051,1.63,0xa49f95,cube,paint)
        add(x,.047,z+.63,(b-a)/n-.19,.017,.15,0xc1af88,cube,paint)
        continue
      }
      /*@end*/add(x,h*.5,z,(b-a)/n-.09,h,.68,0x87867e,cube,paint)
      add(x,.29,z,(b-a)/n-.04,.62,1.23,ash)
    }
  }
  barrier(-284,-125,-58,4.2);barrier(-119,116,-54,3.52)
  barrier(-258,-175,39);barrier(-126,68,31.18);barrier(89,144,14)
  barrier(-86,-53,103,1.53)
  function truck(x,z,c=0xb6b5ab){
    occlude(x,z,5.21,2.31,.55,1)
    add(x,.57,z,5.2,.69,2.27,ash)
    add(x,.98,z,5.57,.7,2.33,c,cube,paint)
    add(x+.43,1.61,z,2.73,.84,2.19,shadow)
    add(x+.43,2.08,z,2.68,.21,2.23,c)
    for(let u of sides)for(let s of sides)add(x+u*1.67,.46,z+s*1.09,.96,.32,.96,0x24272b,tube,metal,PI*.5)
  }
  for(let a of [[-252,-35],[-260,-34],[-166,9],[-164,20],[-85,73],[117,33],[149,23],[-221,70],[-241,67],[-233,67],[-120,43],[-128,43],[-102,43]])truck(...a)
  function crane(x,z,dir,L){
    occlude(x,z,9,4.18,.53)
    add(x,1.21,z,10.9,1.25,3.77,ash)
    for(let k of [-4,-2.6,2.6,4])line([x+k,.7,z-2],[x+k,.7,z+2],1.48,0x2b2e2e,shell)
    add(x+3.68,2.84,z,3.36,2.14,3.67,ochre)
    add(x+4,3.3,z,2.8,1.05,3.71,shadow)
    add(x-1.77,2.8,z,5.9,2.05,3.71,ochre)
    const p=t=>[x-1+L*cos(dir)*t,3.2+L*t*1.11,z+L*sin(dir)*t]
    for(let i=0;i<4;i++)line(p(i/4),p((i+1)/4),1.17-.19*i,i<2?ochre:steel,cube)
    const [a,h,b]=p(1)
    line([a,h,b],[a,h*.36,b],.13,ash);add(a,h*.36,b,.76,.89,.71,ochre)
  }
  crane(132,77,2.83,26);crane(48,99,1.77,20)
  for(let i=0;i<11;i++){
    const x=9+4.6*(i%4),z=100+Math.floor(i/4)*9,h=1.3+rnd()*2.76
    occlude(x,z,4,8,.48)
    add(x,h*.5,z,3.69,h,7.8,i%3?0x6f716c:0x764e3b)
    for(let s of sides)add(x,h+.05,z+s*2.7,3.86,.16,.23,ash)
  }
  // Ground imagery carries the asphalt. Model its curbs and access ramps selectively.
  function road(x,z,w,length,alpha=.0){/*@desktop*/
    paving?.border(point(x,0,z),angle+alpha,w,length)/*@end*/
    // The access strips fade into the photographic ground at each end.
    const n=Math.max(2,Math.round(length/5))
    for(let i=0;i<n;i++){
      const u=length*((i+.5)/n-.5),v=cos(alpha),s=sin(alpha)
      const shade=(i===0||i===n-1)?0xb1aea5:i%4===1?0x999891:0xa3a097
      add(x+u*v,.036,z+u*s,length/n-.02,.064,w,shade,cube,/*@desktop*/paving?.surface??/*@end*/paint,0,alpha)
      if(i>0&&i<n-1&&i%2===1)add(x+u*v,.088,z+u*s,2.22,.04,.145,0xc5ad79,cube,paint,0,alpha)
    }
    for(let s of sides){
      const k=s*(w/2-.34)
      add(x-sin(alpha)*k,.083,z+cos(alpha)*k,length,.02,.14,0xcdc6b3,cube,paint,0,alpha)
    }
  }
  road(-151,-9,11,73,PI/2);road(-68,39,8,107);road(67,40,8,97)
  for(let a of [[-279,-36,4],[-103,36,5],[99,22,5],[117,-42,4]]){
    for(let j=0;j<a[2];j++)truck(a[0]+j*7,a[1]+rnd()*1.44,j%2?0x787e80:satin)
  }
  orient()
  // Service bays just inside the north-west retaining wall. Their vehicles
  // and wheels cast real shadows; do not retain the painted-in parking row.
  orient(-29,-131,-.145)
  add(0,.026,0,54,.05,10.2,0x85847e,cube,paint)
  for(let bay=-7;bay<=7;bay++){
    const u=bay*3.51
    add(u,.065,-1.22,.104,.018,5.8,0xe2d8b0,cube,paint)
    add(u+1.74,.15,-3.91,2.1,.22,.26,0xa7a198)
  }
  for(let i=0;i<14;i++){
    if([2,7,8,12].includes(i))continue
    const x=3.51*(i-6.5),z=-1.09+.22*sin(34*i)
    const color=[0xb2b7bb,0x404e5b,0xbbb9aa,0xe1dfcf,0x52616b,0xb7b6b0,0x874232][i%7]
    occlude(x,z,2.16,4.6,.64,1.09)
    add(x,.53,z,1.94,.44,4.75,0x343637)
    add(x,.95,z,2.03,.56,4.91,color,cube,paint)
    add(x,1.46,z-.32,1.85,.51,2.41,0x25323a)
    add(x,1.765,z-.28,1.88,.128,2.16,color,cube,paint)
    add(x,1.24,z+1.56,1.72,.08,1.6,0x4b4a46)
    for(let e of sides){
      add(x+e*.72,.94,z+2.47,.31,.23,.076,0x7a3428)
      for(let a of sides)add(x+e*.95,.448,z+a*1.58,.8,.29,.8,0x24262a,tube,metal,PI/2,PI/2)
    }
  }
  orient()
  // Northern Starhopper staging area and west-wall staging sheds.
  building(6,-116,24,19,5.65,0x919997,3)
  building(84,-186,17,8.1,4.33,0x9e9d8e,1)
  truck(103,-175);truck(74,-164);truck(-15,44)
  for(let k=0;k<3;k++){
    const a=k*2*PI/3
    line([106+5.1*cos(a),0,-174+5.1*sin(a)],[106+3.4*cos(a),5.6,-174+3.4*sin(a)],1.08,steel)
  }
  add(106,9.1,-174,8.76,9.47,8.76,0x989994,shell)
  add(106,13.83,-174,8.76,5.14,8.76,steel,dome)
  occlude(106,-174,9,9)
  for(let i=0;i<7;i++) {
    const x=-44+i*.58
    line([x,.6,-118],[x+3,.6,-62],.39,i%2?satin:ash)
  }
  for(let j=0;j<6;j++)add(-42.3+j*.56,.24,-114+j*9,5.1,.58,.47,steel)
  road(-47,-23,6,75,1.48)
  road(84,-143,11,36,1.71)
  for(const [x,z,h] of [[-34,-46,24],[41,-69,19],[-16,54,21],[103,12,25],[215,21,27],[378,51,24],[473,43,17]]){
    line([x,0,z],[x,h,z],.39,steel)
    add(x,h,z,3.79,1.29,.45,ash)
    for(let j=0;j<4;j++)add(x-1.41+j*.93,h,z+.24,.77,.77,.22,0xc4b599)
  }
  occlude(358,90,22,22,.54,4)
  const wedge=new T.BufferGeometry()
  wedge.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  wedge.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  wedge.setIndex(idx);wedge.computeVertexNormals()
  const sidesMesh=new T.Mesh(wedge,new T.MeshStandardMaterial({vertexColors:true,roughness:.91,side:T.DoubleSide}))
  sidesMesh.castShadow=sidesMesh.receiveShadow=true
  site.add(sidesMesh)
  for(const {g,m,items,cast} of sets.values()){
    const mesh=new T.InstancedMesh(g,m,items.length)
    items.forEach(([mat,c],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,c)})
    mesh.castShadow=cast;mesh.receiveShadow=true
    site.add(mesh)
  }
  const ao=new T.Mesh(new T.PlaneGeometry(W/S,H/S),new T.MeshBasicMaterial({
    map:tex(mask,W,H),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
  }))
  ao.rotation.x=-PI*.5;ao.position.set(W/S*.5-120,-.081,206-H/S*.5)
  ao.renderOrder=-2
  site.add(ao)/*@desktop*/
  paving?.finish(site)/*@end*/
  return site
}

import * as T from 'three'

// Local axes match the booster, with the two open trench exits along ±Z.
// Keep every layer of the table clear of the 9.5 m exhaust bore.
export function makeMount() {
  const rig = new T.Group()
  rig.name = 'Pad 2 / water-cooled deck and twin flame diverter'
  const pi = Math.PI, pitch = pi / 10, up = new T.Vector3(0,1,0)
  const polar = (a,r,y,u=0) => new T.Vector3(
    r*Math.sin(a)+u*Math.cos(a), y, r*Math.cos(a)-u*Math.sin(a))
  const vertex = (x,y,z) => new T.Vector3(x,y,z)
  let seed = 23029
  const rand = () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
  // Short oxide streaks and mill marks. DataTexture also works in the Node tests.
  const w=256, h=128, pixels = new Uint8Array(w*h*4)
  let streak = 0
  for (let x=0; x<w; ++x) {
    streak = streak*.77 + rand()*5.2
    let rust = rand()*9
    for (let y=h-1; y>=0; --y) {
      rust = rand()<.006 ? rand()*53 : rust*.94
      const c = 253-streak-rust-18*rand()-5*Math.sin(y*.84)**2
      pixels.set([c+rust*.18,c,c-rust*.27,255],(y*w+x)*4)
    }
  }
  const map = new T.DataTexture(pixels,w,h)
  map.generateMipmaps = true
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  const alloy = new T.MeshStandardMaterial({map,roughness:.49,metalness:.48})
  const nickel = new T.MeshStandardMaterial({map,roughness:.31,metalness:.72})
  const refractory = new T.MeshStandardMaterial({map,roughness:.74,metalness:.22})
  const lights = new T.MeshBasicMaterial({color:new T.Color(2.1,2.25,2.5)})
  const dark=0x373f48, iron=0x626d77, steel=0x97a1aa, silver=0xc1c9d0
  const cube = new T.BoxGeometry()
  const pipe = new T.CylinderGeometry(.5,.5,1,10)
  const rivet = new T.CylinderGeometry(.5,.5,1,6)
  const groups = new Map(), o = new T.Object3D()
  function instance(geo,mat,col,shadow) {
    const id = geo.id+'/'+mat.id+'/'+shadow
    if (!groups.has(id)) groups.set(id,{geo,mat,shadow,items:[]})
    o.updateMatrix()
    const color = new T.Color(col).multiplyScalar(.90+rand()*.17)
    groups.get(id).items.push([o.matrix.clone(),color])
  }
  function box(a,r,y,u,b,h,d,col,mat=alloy) {
    o.position.copy(polar(a,r,y,u))
    o.rotation.set(0,a,0)
    o.scale.set(b,h,d)
    instance(cube,mat,col,Math.min(b,h,d)>.18)
  }
  function rod(p,q,d,col,geo=pipe,mat=alloy) {
    o.position.lerpVectors(p,q,.5)
    const axis=q.clone().sub(p)
    o.scale.set(d,axis.length(),d)
    o.quaternion.setFromUnitVectors(up,axis.normalize())
    instance(geo,mat,col,d>.28)
  }
  // Revolve a stepped cross section in individual sections. Duplicate corners
  // so the stainless trim catches a fine highlight without rounding the joints.
  function skin(profile,count,gap,mat,shadow=false) {
    const positions=[], normals=[], colors=[], uv=[], index=[]
    const steps=Math.ceil(160/count), arc=2*pi/count
    for (let k=0;k<count;k++) {
      const shade=.91+rand()*.17
      for (let j=0;j<profile.length-1;j++) {
        const [r,y,col]=profile[j], [R,Y]=profile[j+1]
        const edge=Math.hypot(R-r,Y-y), tint=new T.Color(col).multiplyScalar(shade)
        for (let i=0;i<=steps;i++) {
          const a=(k-.5)*arc+gap*.5+(arc-gap)*i/steps, sn=Math.sin(a), cs=Math.cos(a)
          const n=positions.length/3
          positions.push(sn*r,y,cs*r,sn*R,Y,cs*R)
          for (let v=0;v<2;v++) {
            normals.push(sn*(Y-y)/edge,(r-R)/edge,cs*(Y-y)/edge)
            colors.push(tint.r,tint.g,tint.b)
            uv.push(i/steps*Math.max(1,arc*r/3),v)
          }
          if (i) index.push(n-2,n,n-1,n,n+1,n-1)
        }
      }
    }
    const geo=new T.BufferGeometry()
    for (const [name,data,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['uv',uv,2]]) {
      geo.setAttribute(name,new T.Float32BufferAttribute(data,size))
    }
    geo.setIndex(index)
    const finish=mat.clone()
    finish.vertexColors=true
    const mesh = new T.Mesh(geo,finish)
    mesh.castShadow=shadow
    mesh.receiveShadow=true
    rig.add(mesh)
  }
  // Pad 2: an armoured rectangular bridge with a round central opening.
  // The footprint is fitted to the game trench in site.js; dimensions are
  // visual estimates. Reference: Space Explored, Pad A vs B, July 2025.
  const half=13.4, reach=13.5, bore=5.67
  function plate(corners,depth,colour,mat,x,y,z,rotX=0,hole=0) {
    const outline=new T.Shape(corners.map(([u,v])=>new T.Vector2(u,v)))
    if(hole){
      const opening=new T.Path()
      opening.absarc(0,0,hole,0,2*pi,false)
      outline.holes.push(opening)
    }
    const g=new T.ExtrudeGeometry(outline,{depth,bevelEnabled:false,curveSegments:80})
    o.rotation.set(rotX,0,0);o.position.set(x,y,z);o.scale.setScalar(1)
    instance(g,mat,colour,true)
  }
  const plan=[[-half,-reach],[-half,reach],[half,reach],[half,-reach]]
  plate(plan,3.49,0x454c52,refractory,0,12.89,0,-pi/2,bore)
  plate(plan,.14,0x91979a,alloy,0,16.38,0,-pi/2,bore)
  // The throat is circular, with a fire-resistant liner and segmented lip.
  skin([[4.79,16.52,iron],[4.79,12.92,steel],[4.91,12.82,dark],
    [5.676,12.82,iron],[5.676,16.52,0x656c72],[4.79,16.52]],1,0,alloy,true)
  skin([[4.775,13.06,steel],[4.775,12.74,silver],[4.875,12.68,0x515a61],
    [5.62,12.68,iron],[5.7,12.79,dark],[5.7,12.92]],40,.003,alloy)
  skin([[6.94,12.92,0x29323c],[6.94,12.8,0x4e575f],[7.09,12.64,0x414952],
    [9.37,12.64,iron],[9.55,12.86,dark],[9.55,12.95]],40,.0036,refractory)

  // Parallel abutments continue the walls at both open mouths, ending
  // short of the tower plinth at x=14.4. The tower stands on the +X side.
  const slab=(x,y,z,a,b,c,col,mat)=>box(0,z,y,x,a,b,c,col,mat)
  for(const sign of [-1,1]){
    const wall=[[8.05,.03],[8.05,12.895],[12.87,12.895],[13.65,8.8],[13.65,.03]]
    plate(wall.map(([x,y])=>[x*sign,y]),27.28,0x888983,refractory,0,0,-13.64)
    slab(sign*10.81,.12,0,5.83,.4,27.28,0x706e69,refractory)
    for(let j=-7;j<=7;j++){
      slab(sign*8.018,6.63,j*1.81,.066,12.47,1.79,j%2?0x525554:0x616463,refractory)
      slab(sign*13.658,4.72,j*1.81,.035,8.64,.054,0x595e60)
    }
    for(const height of [.76,5.6,8.74])slab(sign*13.68,height,0,.088,.092,27.21,iron)
    for(let side=0;side<2;side++){
      const a=side*pi/2+ (sign<0?pi:0)
      const d=side?half:reach
      for(let i=-8;i<=8;i++){
        const u=i*1.56
        box(a,d+.021,14.65,u,1.53,3.35,.06,0x747c7f,refractory)
        box(a,d+.055,14.65,u+.769,.053,3.41,.071,iron)
        for(const y of [13.18,16.01])box(a,d+.067,y,u,.88,.055,.048,dark)
      }
      box(a,d+.049,16.42,0,26.78,.188,.116,steel)
      box(a,d+.041,12.996,0,26.78,.194,.088,dark)
      // Water plate weld lines stop at the clamp housings.
      for(let j=-7;j<=7;j++){
        const start=Math.max(9.39,Math.abs(j*1.75))
        box(a,(start+d)/2,16.524,j*1.75,.03,.011,d-start,iron)
      }
      for(let j=0;j<3;j++)box(a,9.57+j*1.52,16.525,0,19.06+j*3,.013,.035,dark)
    }
  }
  // Broad inverted V with curved lower aprons. Keep the crown below the
  // lowest inspection camera, and preserve the open ±Z exhaust corridor.
  const ridge=[[0,3.4],[.48,3.3],[1.77,2.59],[3.77,1.47],[5.82,.75],[8.37,.39],[12.83,.29]]
  const g=new T.BufferGeometry(),xyz=[],uv=[],idx=[]
  for(const sign of [-1,1]){
    for(let j=0;j<ridge.length;j++){
      const [z,y]=ridge[j],k=xyz.length/3
      for(const side of [-1,1]){xyz.push(side*7.99,y,z*sign);uv.push(side*2,z/3)}
      if(j&&sign>0)idx.push(k-2,k,k+1,k-2,k+1,k-1)
      if(j&&sign<0)idx.push(k-2,k+1,k,k-2,k-1,k+1)
    }
    for(let x=-7.7;x<7.8;x+=.48){
      for(let j=1;j<ridge.length;j++){
        const [z,y]=ridge[j],[u,v]=ridge[j-1]
        rod(vertex(x,v,sign*u),vertex(x,y,sign*z),.145,0x54595c,pipe,refractory)
      }
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals()
  const cladding=refractory.clone();cladding.side=T.DoubleSide;cladding.color.setHex(0x37393a)
  const shield=new T.Mesh(g,cladding);shield.receiveShadow=true;rig.add(shield)
  rod(vertex(-8,3.4,0),vertex(8,3.4,0),.36,steel,pipe,nickel)
  // Machined circumferential pipes, protective collars and an oxidised drain.
  for (const [r,y,d,col] of [[5.88,12.79,.135,iron],[6.24,12.65,.144,steel],
      [6.58,12.68,.076,0x886750],[5.32,16.6,.084,iron]]) {
    const geo=new T.TorusGeometry(r,d,8,120).rotateX(pi/2).translate(0,y,0)
    o.position.set(0,0,0); o.scale.setScalar(1); o.quaternion.identity()
    instance(geo,nickel,col,false)
  }
  for (let j=0;j<40;j++) {
    const a=j*pitch/2
    const R=(r,y,u=0)=>polar(a,r,y,u)
    box(a,6.32,12.46,0,.122,.11,1.41,iron)
    for (const r of [5.69,6.92]) box(a,r,12.67,0,.122,.46,.104,iron)
    for (const u of [-.259,.259]) {
      rod(R(5.11,12.65,u),R(5.11,12.73,u),.11,silver,rivet,nickel)
      rod(R(5.49,12.63,u),R(5.49,12.72,u),.128,iron,rivet)
    }
    if(j%2) continue
    // Twenty hold-down cradles, hydraulic pins, cheek plates and deck cutouts.
    box(a,5.89,16.63,0,1.16,.22,2.21,dark)
    box(a,5.12,16.89,0,.68,.39,.676,0x252a30)
    box(a,5.097,17.146,0,.704,.108,.652,iron,nickel)
    box(a,7.78,16.57,0,1.38,.095,1.59,0x4e575d)
    rod(R(5.56,16.91,-.618),R(5.56,16.91,.618),.312,steel,pipe,nickel)
    for (const s of [-1,1]) {
      box(a,5.47,16.886,s*.458,.177,.434,1.04,iron)
      rod(R(5.44,16.96,.33*s),R(6.72,16.77,.33*s),.134,silver,pipe,nickel)
      rod(R(5.94,16.88,.33*s),R(6.85,16.75,.33*s),.227,dark)
      box(a,8.72,16.664,s*.516,.122,.282,1.14,iron)
      box(a,8.06,12.582,s*.45,.073,.116,1.84,iron)
    }
    box(a,7.61,12.53,0,.791,.24,.42,dark)
    if (j%4===0) box(a,7.61,12.394,0,.612,.047,.118,0xffffff,lights)
  }
  for (const {geo,mat,shadow,items} of groups.values()) {
    const mesh=new T.InstancedMesh(geo,mat,items.length)
    items.forEach(([matrix,color],i)=>{
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color)
    })
    mesh.castShadow=shadow
    mesh.receiveShadow=mat!==lights
    mesh.computeBoundingSphere()
    rig.add(mesh)
  }
  return rig
}

import * as T from 'three'

// All distances in metres. The catch rail's upper surface is at Y = 100.
export function makeTower() {
  const rig = new T.Group(), arms = []
  rig.name = 'Pad 2  /  orbital launch integration tower'
  let seed = 429045
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const w = 128, h = 256, patina = new Uint8Array(w*h*4)
  let grime = 0
  for (let x = 0; x < w; x++) {
    grime = .76 * grime + rand() * 8
    let oxide = rand() < .1 ? 50 * rand() : 0
    for (let y = 0; y < h; y++) {
      if (rand() < .004) oxide = rand() * 37
      oxide *= .976
      const q = Math.min(255, 250 - grime - 17 * rand() - oxide + 5 * Math.cos(6.28 * y / h))
      patina.set([q+1, q, q - oxide * .28, 255], (x + w*y)*4)
    }
  }
  const map = new T.DataTexture(patina, w,h)
  map.generateMipmaps = true
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  const steel = new T.MeshStandardMaterial({map, metalness:.46, roughness:.58})
  const satin = new T.MeshStandardMaterial({map, metalness:.69, roughness:.37})
  const cast = new T.MeshStandardMaterial({map, metalness:.08, roughness:.92})
  const lamps = new T.MeshBasicMaterial({color: new T.Color(2.8,2.8,2.8)})
  const unit = new T.BoxGeometry(1,1,1), rod = new T.CylinderGeometry(.5,.5,1,10)
  const bunker = new T.CylinderGeometry(.48,Math.SQRT1_2,1,4).rotateY(Math.PI/4)
  const vec = (x,y,z) => new T.Vector3(x,y,z)
  const yAxis = vec(0,1,0), obj = new T.Object3D()
  let buckets = new Map()
  function part(geo, mat, tint, shadow = true) {
    const id = [geo.id, mat.id, shadow].join('/')
    if (!buckets.has(id)) buckets.set(id, {geo,mat,shadow,parts:[]})
    obj.updateMatrix()
    const color = new T.Color(tint)
    if (mat !== lamps) color.multiplyScalar(.90 + rand() * .19)
    buckets.get(id).parts.push([obj.matrix.clone(),color])
  }
  function flush(group) {
    for (const {geo,mat,shadow,parts} of buckets.values()) {
      const mesh = new T.InstancedMesh(geo,mat,parts.length)
      parts.forEach(([m,c],i) => {mesh.setMatrixAt(i,m); mesh.setColorAt(i,c)})
      mesh.castShadow = shadow
      mesh.receiveShadow = mat !== lamps
      mesh.computeBoundingSphere()
      group.add(mesh)
    }
    buckets.clear()
  }
  function box(x,y,z,a,b,c,col,mat=steel,geo=unit) {
    obj.position.set(x,y,z)
    obj.scale.set(a,b,c)
    obj.quaternion.identity()
    part(geo,mat,col,mat!==lamps && Math.min(a,b,c)>.13)
  }
  function line(a,b,width,col,depth=width,mat=steel,geo=unit) {
    const v = vec(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    obj.position.set(a[0]+v.x*.5,a[1]+v.y*.5,a[2]+v.z*.5)
    obj.scale.set(width,v.length(),depth)
    obj.quaternion.setFromUnitVectors(yAxis,v.normalize())
    part(geo,mat,col,width>.16)
  }
  const pipe = (a,b,d,c,m=steel) => line(a,b,d,c,d,m,rod)
  const motor = (x,y,z,d,length,c,m=steel) => box(x,y,z,d,length,d,c,m,rod)
  const C = 26, R = 6.9, sides = [-1,1]
  const frame=0x636a6d, skin=0xb2b6b2, web=0x555e64, dark=0x353d43
  const rail=0xaeb2af, silver=0xdce0d9, black=0x21282c, yellow=0xc7964d
  const light=(x,y,z,r=.14,c=0xff4120) => motor(x,y,z,r,r*1.35,c,lamps)
  function fence(a,b,c=rail,ht=1) {
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/2.35)
    const p=(u,y)=>[a[0]+(b[0]-a[0])*u,a[1]+y,a[2]+(b[2]-a[2])*u]
    for(let i=0;i<=n;i++) line(p(i/n,0),p(i/n,ht),.058,c)
    for(let f of [.48,1]) line(p(0,f*ht),p(1,f*ht),.054,c)
  }

  // Shielded service bunker under the steel structure.
  box(C,4.1,0,23,8.3,22,0x99958a,cast)
  box(C,11.2,0,23.2,6,22.2,0xb3aea0,cast,bunker)
  for (let i=0;i<4;i++) {
    const p = (u,y,v) => [[C+u,y,v],[C-v,y,u],[C-u,y,-v],[C+v,y,-u]][i]
    const span=i%2 ? 22:23, depth=i%2 ? 11.5:11
    for(let j=-3;j<=3;j++) {
      const u=j*span/7
      line(p(u,8.24,depth+.13), p(u*.68,14.18,depth*.68+.10),.10,web)
      for (let y of [1.1,3.3,5.5,7.5]) {
        const a = span/7-.05
        box(...p(u,y,depth+.04),i%2 ? .1:a,2.11,i%2 ? a:.1,0xa6a196,cast)
      }
    }
  }
  box(C,4.3,11.2,15,3.3,.32,black)
  for(let j=-3;j<=3;j++) box(C+j*2.35,4.3,11.41,.19,3.3,.22,frame)
  box(C,2.6,11.6,17,.22,1.25,frame)
  fence([C-8,2.73,12.2],[C+8,2.73,12.2])

  // Four clad column stacks, guide track and their bolted splice plates.
  for (let s of sides) for (let t of sides) {
    const x = C+s*R, z=t*R
    box(x,79,z,1.98,131,1.98,web)
    for (let i=0;i<8;i++) {
      const y = 14+i*16
      box(x,y+8,z,2.04,15.89,2.04,skin)
      box(x,y+15.91,z,2.12,.15,2.12,web)
      for (let f of sides) {
        box(x+.86*f,y+8,z+t*1.04,.085,15.97,.065,rail)
        box(x+s*1.04,y+8,z+.86*f,.065,15.97,.085,rail)
        box(x+f*.8,y+.25,z+t*1.05,.26,.44,.07,frame)
      }
    }
    if(s===-1) {
      box(x-1.13,79,z,.28,129,.62,dark)
      box(x-1.29,79,z,.1,129,.35,silver,satin)
    }
    box(x,143.25,z,2.08,2.48,2.08,skin)
    box(x,144.6,z,2.3,.24,2.3,dark)
    light(x,144.96,z,.26)
  }
  for (let f=0;f<4;f++) {
    const p=(u,y,v=R)=>[[C+u,y,v],[C-v,y,u],[C-u,y,-v],[C+v,y,-u]][f]
    const col = f===2 || f===3 ? 0x444b4f:frame
    for(let n=0;n<16;n++) {
      const y=14+n*8
      line(p(-R,y),p(R,y),.65,web,.84)
      for(let s of sides) {
        line(p(-R,y+.34*s),p(R,y+.34*s),.095,col,.96)
        line(p(0,y+.13),p(s*R,y+8),.57,col,.64)
        line(p(s*R,y+.2),p(s*R*.81,y+1.31),.37,dark)
        line(p(s*R,y+7.9),p(s*R*.77,y+7.9),.9,col)
      }
      line(p(-1.0,y+.49),p(1.0,y+.49),.5,web,.77)
      if (f===1 && (n%3===0||n<4)) {
        line(p(-6,y+.49,R+.04),p(6,y+.49,R+.04),.17,dark,1.46)
        fence(p(-5.8,y+.60,R+.71),p(5.8,y+.60,R+.71),web)
      }
      if (f===0 && n%4===2) light(...p(-5.68,y+.64,R+.18),.19,0xffd497)
    }
  }
  // Lift, stairs, cable trays, and the deep, shadowed service core.
  box(29.65,79,-3.15,2.75,129,3.2,0x30393d)
  for(let j=0;j<12;j++) {
    const front=j<6
    const x=front ? 21+j*.79:24+(j-6)*.54
    const z=front ? -4.95:4.56
    const d=[.18,.32,.38,.52,.19,.24][j%6]
    pipe([x,13,z],[x,142,z],d,j%3===0 ? 0x93988e:dark,j%3===0?satin:steel)
    for(let y=21;y<141;y+=16) motor(x,y,z,d+.12,.24,web)
  }
  for(let i=0;i<16;i++){
    const y=14+i*8
    box(C,y+.14,0,11.9,.18,11.9,dark)
    box(C,y-.15,0,12,.37,.4,black)
    box(C,y+.29,4.56,5.9,.24,1,frame)
    box(30.25,y+4,2,2.42,.22,5.1,dark)
    for(let k=0;k<2;k++) {
      const x=29.05+k*1.34, a=k ? 4.3:-.42, b=k ? -.42:4.3
      line([x,y+4*k,a],[x,y+4*k+4,b],.9,web,.18)
      line([x-.56,y+4*k+.92,a],[x-.56,y+4*k+4.92,b],.064,rail)
    }
  }
  // Stainless thermal shields on the pad-facing sides.
  for(let face=0;face<2;face++) {
    const W=11.7
    for(let i=0;i<(face===0 ? 7:3);i++) {
      const y=14+4.8*i
      for(let j=0;j<6;j++) {
        const u=(j-2.5)*W/6
        if(i===6&&j<3)continue
        if(face===0) box(17.81,y+2.4,u,.26,4.72,W/6-.04,0x999b95,satin)
        else box(C+u,y+2.4,7.38,W/6-.04,4.72,.26,0x949893,satin)
      }
      for(let j=0;j<13;j++){
        const u=(j-6)*W/12
        if(i===6 && j<6)continue
        if(face===0) box(17.63,y+.32,u,.14,.26,.135,dark)
        else box(C+u,y+.32,7.55,.135,.26,.14,dark)
      }
    }
  }

  // Headframe, reeving sheaves, gantry crane and lightning protection.
  box(C,142.02,0,16.4,.82,16.5,dark)
  box(C,144.47,0,16.7,.31,16.5,frame)
  for(let s of sides){
    fence([17.8,144.67,8.1*s],[34.2,144.67,8.1*s])
    fence([C+8.1*s,144.67,-8.1],[C+8.1*s,144.67,8.1])
    box(C,143.25,6.63*s,20.1,.68,.62,web)
    for(let j=0;j<9;j++){
      const x=18.2+j*1.77
      line([x,142.1,s*6.69],[x+1.79,144.5,s*6.69],.16,rail)
      line([x,144.5,s*6.69],[x+1.79,142.1,s*6.69],.16,rail)
    }
    box(17.52,134.5,s*6.58,2.3,1,4.5,dark)
    for(let i=0;i<4;i++) {
      const z=s*(4.29+i*.36)
      pipe([16.27,97,z],[16.27,139.07,z],.114,black)
      pipe([18.14,139.05,z-.18],[18.14,139.05,z+.18],3.94,0x444849)
      pipe([18.03,139.05,z],[30.45,139.05,z],.095,black)
    }
  }
  for(let j=-5;j<=5;j++) box(16.03,139.54,j*.99,.28,9.2,.97,0x94999a,satin)
  for(let s of sides) box(15.81,139.54,s*5.46,.5,9.72,.34,dark)
  box(15.78,134.7,0,.62,.63,11.56,web)
  for(let z of [-4.59,4.59]) box(24,145.16,z,15.8,.91,.66,web)
  box(29.6,146.08,0,1.65,1.23,11.5,skin)
  motor(25.1,145.4,.6,1.58,1.9,frame)
  pipe([25.1,146,.6],[25.1,156,.6],.24,skin)
  pipe([25.1,156,.6],[25.1,159.6,.6],.105,frame)
  for(let y of [149,154,156]) {
    pipe([24.1,y,.6],[26.1,y,.6],.089,frame)
    motor(25.1,y,.6,.4,.36,dark)
  }
  light(25.1,159.75,.6,.21)
  for(let x of [20,30]) for(let z of [-4,4]) pipe([x,144.72,z],[25.1,151,.6],.035,web)

  // Lower quick-disconnect arm, stowed clear of the descent corridor.
  for(let y of [58,62.6]){
    for(let x of [15.2,19.55]) {
      box(x,y,-11.3,.42,.41,25.8,web)
      line([x,y,-24.14],[x,y+1.7,-28.6],.48,web)
    }
    for(let i=0;i<7;i++) box(17.31,y,1.4-i*4.22,4.6,.36,.43,frame)
  }
  for(let x of [15.2,19.55]){
    for(let i=0;i<6;i++) line([x,58+4.6*(i%2),1.4-i*4.22],[x,62.6-4.6*(i%2),1.4-(i+1)*4.22],.45,web)
    line([x,52,-.6],[x,58,-16],.47,web)
    fence([x,62.92,1.4],[x,62.92,-24.14])
    line([x,58,-23.93],[x,64.3,-28.6],.38,frame)
  }
  motor(16.21,59.4,-.03,1.64,15.3,web)
  box(17.36,64.1,-28.41,4.91,2.65,2.1,frame)
  for(let j=0;j<4;j++) pipe([15.64+j*.86,62.91,1.41],[15.64+j*.86,62.91,-26],.31,skin,satin)

  flush(rig)
  const carriage=new T.Group()
  carriage.name='Lift carriage'
  rig.add(carriage)
  // Lift carriage around the main vertical guides.
  for(let y of [79,83,94,98.3]) {
    box(15.96,y,0,3.01,1,15.72,dark)
    for(let s of sides){
      box(17.91,y,7.3*s,4.5,1.43,2.61,web)
      box(17.87,y+.82,7.3*s,4.63,.25,2.77,rail)
      box(14.37,y,6.49*s,1.64,2.02,2.08,black)
    }
  }
  for(let s of sides) {
    const z=s*6.72
    box(15.85,88.89,z,1.29,22.59,1.27,dark)
    box(14.72,88.85,z,.83,22.63,1.46,web)
    for(let y of [79,86.5,94]) {
      line([15.71,y,z],[15.71,y+7.4,0],.57,dark)
      box(15.71,y,0,1.6,.54,14.1,web)
    }
    for(let j=0;j<3;j++) {
      const a=2.3+j*.67
      pipe([14.05,80.1,s*a],[14.05,99.1,s*a],.35,black)
      pipe([14.05,91.2,s*a],[13.1,95,s*a],.24,rail,satin)
    }
    for(let y of [79,83,94,98.3]) {
      pipe([16.94,y,z+s*1.5],[16.94,y,z+s*2.09],1.67,black)
      pipe([16.94,y,z+s*1.8],[16.94,y,z+s*2.14],.65,skin,satin)
    }
    box(15.48,99.28,z,5.1,.34,4.63,frame)
    fence([13.06,99.49,z+2.13*s],[17.86,99.49,z+2.13*s],yellow)
    motor(14,89.05,4.75*s,1.13,21.92,web)
  }
  flush(carriage)

  for(let s of sides) {
    const arm = new T.Group()
    arm.name = s>0 ? 'Near stabilizer' : 'Far stabilizer'
    arm.position.set(14,100,s*4.75)
    rig.add(arm)
    arms.push(arm)
    // Catch rails on the inside, deep truss and piping outside the swept volume.
    const pos=(x,y,z)=>[x,y,s*z]
    const bar=(x,y,z,a,b,c,col,mat=steel)=>box(x,y,s*z,a,b,c,col,mat)
    const top=-1.62, L=25.5
    const lower=x=>-8.2-x*.093
    for(let z of [.58,3.67]) {
      line(pos(0,top,z),pos(-L,top,z),.73,dark,.58)
      line(pos(0,lower(0),z),pos(-L,lower(-L),z),.59,0x414a50,.55)
      for(let i=0;i<8;i++){
        const a=-L*i/8, b=a-L/8
        const v=i%2 ? pos(a,top,z) : pos(a,lower(a),z)
        const w=i%2 ? pos(b,lower(b),z) : pos(b,top,z)
        line(v,w,.48,web,.5)
        const d=i%2 ? top : lower(a)
        bar(a,d,z,.87,1.15,.69,dark)
        if(i%2===0) {
          bar(a,(top+lower(a))*.5,z,.27,top-lower(a),.3,web)
          for(let j of [-.34,.34]) bar(a,d+j,z,.94,.085,.79,web)
        }
      }
      bar(-L, (lower(-L)+top)/2,z,.47,top-lower(-L)+.36,.63,dark)
      line(pos(-13,lower(-13),z),pos(-.15,-21,z),.68,web,.64)
      line(pos(-5.28,-13.59,z),pos(-.5,lower(0),z),.46,dark)
      line(pos(-3,top,z),pos(-.15,-19.67,z),.64,dark)
    }
    for(let i=0;i<=8;i++) {
      const a=-L*i/8
      bar(a,top,2.07,.52,.62,3.51,web)
      bar(a,lower(a),2.07,.37,.32,3.44,dark)
      if(i<8) {
        line(pos(a,top,.63),pos(a-L/8,top,3.61),.19,web)
        line(pos(a,lower(a),.63),pos(a-L/8,lower(a)-.31,3.61),.19,web)
      }
    }
    for(let y of [-20.9,-8.1,-1.43]) {
      bar(0,y,2.14,2.21,1.17,5.58,dark)
      motor(0,y,0,1.99,1.27,web)
      motor(0,y+.65,0,1.73,.14,skin,satin)
    }
    bar(-13.24,-1.11,2.07,25.62,.28,4.36,web)
    bar(-13.24,-.93,4.24,25.62,.16,.22,0x797c76)
    for(let i=0;i<32;i++) bar(-i*.81,-.952,3.41,.066,.085,1.76,dark)
    for(let z of [.74,1.11,1.57]) pipe(pos(-23.23,-.73,z),pos(-.3,-.73,z),.29,0x858c8a,satin)
    for(let i=0;i<12;i++) {
      const a=-22.25+i*1.53
      bar(a,-.58,.53,.21,.61,1.31,dark)
      bar(a,-.65,.99,.4,.34,1.03,web)
    }
    bar(-14.12,-.343,.19,17.75,.4,.65,dark)
    bar(-14.12,-.082,0,17.73,.164,.31,silver,satin)
    // Visible anti-skid edge markers at the ends of the travel.
    for(let x of [-22.91,-5.42]) {
      bar(x,-.93,1.42,.53,.52,3.58,yellow)
      bar(x,-1.57,4.1,.47,.71,.17,yellow)
    }
    fence(pos(-7.33,-.9,4.24),pos(-.12,-.9,4.24),rail,.87)
    fence(pos(-25.72,-.9,4.24),pos(-23.52,-.9,4.24),rail,.87)
    bar(-25.39,-2.18,2.08,.73,1.19,4.67,frame)
    pipe(pos(-26.31,-1.41,.48),pos(-26.31,-1.41,4.18),.21,silver,satin)
    for(let z of [.68,3.67]) {
      bar(-25.67,-1.06,z,.6,.69,.6,dark)
      light(-25.69,-.54,z*s,.23,0xff641d)
      pipe(pos(-25.29,-2.34,z),pos(-26.2,-2.34,z),.48,dark)
      pipe(pos(-26.21,-2.34,z),pos(-26.29,-2.34,z),.25,0xffda91,lamps)
    }
    for(let x of [-4.7,-13,-21.3]) {
      bar(x,-2.02,4.08,.69,.33,.27,black)
      bar(x,-2.02,4.234,.43,.19,.05,0xffd583,lamps)
    }
    flush(arm)
  }
  // Stow arms below the grid fins on display. Recover at the 100 m datum.
  rig.userData.park=parked=>{
    carriage.position.y=parked?-54:0
    for(const a of arms)a.position.y=100+carriage.position.y
  }
  rig.userData.close=k=>{
    const angle = Math.atan((9 - 4.75) * (1 - T.MathUtils.clamp(k,0,1)) / 14)
    arms[0].rotation.y=-angle
    arms[1].rotation.y=angle
  }
  rig.userData.close(0)
  return rig
}

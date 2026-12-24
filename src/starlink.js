import * as T from 'three'

// Starship Flight 16. Distances in metres, times in game seconds.
// The actual sequence is accelerated after the first two passes. All craft
// continue on one common clock, including those already clear of the vehicle.
export const total=24, duration=12.6
const {PI,sqrt,sin,cos,min,max}=Math
const clamp=x=>min(1,max(0,x))
function smooth(a,b,x){const q=clamp((x-a)/(b-a));return q*q*(3-2*q)}
export const spacing=8.83,clearAt=6.62
export function distanceAt(t){
  const x=max(0,t-.58), u=clamp((t-3.3)/1.7)
  return spacing*(.55*x+(2.97-.55)*(1.7*(u*u*u-.5*u*u*u*u)+max(0,t-5)))
}
// Short accelerator stroke with constant speed from the throat onward.
function travel(x){return x<0?0:x<1.7?x*x/3.4:x-.85}
export function countAt(t){return max(0,min(total,1+Math.floor((distanceAt(t)-.85-clearAt)/spacing)))}

const vector=(...args)=>new T.Vector3(...args)
const bay=new WeakMap()

// Merge static parts by finish. Five draws up close, three in the distance.
// All copies share the same indexed buffers. Hardware sizes, hinge topology
// and stowage detail are illustrative, based on supplied concept images.
const B=new T.BoxGeometry(),C=new T.CylinderGeometry(1,1,1,12)
const up=vector(0,1,0),identity=new T.Quaternion()
const metal=0xb7bcc1, bright=0xe1e4e6, graph=0x1a2027, orange=0xb07a39
function kit(){
  const batches=new Map(),pos=vector(),nor=vector(),col=new T.Color(),v=vector()
  const frame=new T.Matrix4(),rot=new T.Matrix3(),turn=new T.Quaternion()
  function put(g,c,x,y,z,w,h,d,q=identity,finish=0){
    if(!batches.has(finish))batches.set(finish,{p:[],n:[],c:[],i:[],u:[]})
    const a=batches.get(finish),start=a.p.length/3
    frame.compose(v.set(x,y,z),q,pos.set(w,h,d))
    rot.getNormalMatrix(frame)
    col.setHex(c)
    const {position,normal}=g.attributes
    for(let j=0;j<position.count;j++){
      pos.fromBufferAttribute(position,j).applyMatrix4(frame)
      nor.fromBufferAttribute(normal,j).applyMatrix3(rot).normalize()
      a.p.push(pos.x,pos.y,pos.z)
      a.n.push(nor.x,nor.y,nor.z)
      a.c.push(col.r,col.g,col.b)
      if(finish===4)a.u.push(g.attributes.uv.getX(j),g.attributes.uv.getY(j))
    }
    if(g.index){for(const i of g.index.array)a.i.push(start+i)}
    else for(let j=0;j<position.count;j++)a.i.push(start+j)
  }
  function box(x,y,z,w,h,d,c=metal,f=0,angle=0){
    put(B,c,x,y,z,w,h,d,angle?turn.setFromAxisAngle(up,angle):identity,f)
  }
  function rod(a,b,r,c=metal,f=0){
    const axis=vector(...b).sub(vector(...a)),length=axis.length()
    put(C,c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,length,r,turn.setFromUnitVectors(up,axis.normalize()),f)
  }
  function bake(name){
    const group=new T.Group()
    group.name=name
    for(const [finish,a] of batches){
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(a.p,3))
      geo.setAttribute('normal',new T.Float32BufferAttribute(a.n,3))
      geo.setAttribute('color',new T.Float32BufferAttribute(a.c,3))
      if(a.u.length)geo.setAttribute('uv',new T.Float32BufferAttribute(a.u,2))
      geo.setIndex(a.i)
      const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
        metalness:[.69,.23,.45,.91,.48][finish],roughness:[.34,.57,.32,.19,.34][finish],envMapIntensity:[1.42,.58,.91,1.72,1.31][finish]})
      if(finish===4)m.map=solarCells()
      const body=new T.Mesh(geo,m)
      body.name=name+' / '+['machined alloy','insulation','apertures','backhaul dishes','photovoltaic blanket'][finish]
      body.castShadow=body.receiveShadow=true
      group.add(body)
    }
    return group
  }
  return {put,box,rod,bake}
}

const alpha=Math.asin(3.73/4.5)
function hullStrip(y0,y1,r,arc=alpha){
  const band=new T.CylinderGeometry(r,r,y1-y0,88,1,true,PI-arc,arc*2)
  band.translate(0,(y0+y1)*.5,0)
  return band
}
function strip(k,y,z,x,dx,dy,dz,c,f=0){
  const a=x/4.5
  k.box(z*sin(a),y,-z*cos(a),dx,dy,dz,c,f,-a)
}
export function buildDoor(ship){
  if(bay.has(ship))return bay.get(ship)
  const hatch=new T.Group(),k=kit()
  hatch.name='Starship · Starlink side dispenser'
  hatch.position.y=35.75
  ship.add(hatch)
  const band=(a,b,r,c,arc=alpha+.015,f=0)=>k.put(hullStrip(a,b,r,arc),c,0,0,0,1,1,1,identity,f)
  // Curved lips, latch shoes and guide rollers on the leeward side.
  for(const s of [-1,1]){
    const y=s*.455
    band(y-.079,y+.079,4.514,0x383d40)
    band(y-.036,y+.036,4.536,0xbbbfbf)
    for(let i=-22;i<=22;i++)strip(k,y,4.542,i*.194,.023,.024,.016,graph)
    strip(k,0,4.532,s*4.395,.182,.962,.056,0x52575c)
    strip(k,0,4.566,s*4.435,.075,.953,.041,metal)
    // The stack sits noseward of the PEZ tray. Each successive unit is
    // lowered onto the base; leave the top of the tray clear for the feed.
    if(s>0)k.box(0,-.322,-.05,7.27,.116,4.72,0x121619,1)
    k.box(s*3.586,.49,-.11,.073,1.74,4.78,0x373939,1)
    for(const end of [-1,1]){
      k.box(s*3.535,.55,1.778*end,.04,1.42,.132,0x8d949a)
      k.rod([s*3.511,.019,1.778*end],[s*3.511,1.202,1.778*end],.01,0x565c66)
    }
    k.box(s*3.488,-.234,-2.338,.12,.07,.628,0x7e8181)
    for(let j=0;j<4;j++){
      const z=-2.59+j*.174
      k.rod([3.38*s,-.268,z],[3.54*s,-.268,z],.058,metal)
    }
    // Rounded pressure-frame horns remain outside the launch corridor.
    for(let j=0;j<22;j++){
      const angle=-PI*.5+j*PI/21
      strip(k,.419*sin(angle),4.523,s*(4.047+.339*cos(angle)),.108,.074,.057,0x757c82)
    }
    for(let j=0;j<32;j++){
      const angle=(j-15.5)*alpha/16
      const x=3.717*sin(angle)/sin(alpha),z=-sqrt(4.49*4.49-x*x)
      k.box(x,s*.326,(z-2.31)/2,.31,.071,max(.1,-z-2.18),0x16191c,1)
    }
  }
  k.box(0,.49,2.345,7.22,1.74,.146,0x040506,1)
  k.box(0,1.36,.04,7.22,.055,4.61,0x040506,1)
  hatch.add(k.bake('Starlink · throat & launch rails'))
  const folds=[]
  for(let i=0;i<2;i++){
    const p=kit()
    p.put(hullStrip(-.449,0,4.498),i?0xaaaead:0xbabebb,0,0,0,1,1,1)
    p.put(hullStrip(-.45,-.428,4.507),0x494b4b,0,0,0,1,1,1)
    for(let j=-10;j<=10;j++)strip(p,-.392,4.511,j*.392,.031,.031,.019,0x72757a)
    for(const side of [-1,1])strip(p,-.221,4.508,side*4.242,.084,.424,.055,0x666a68)
    const leaf=p.bake('Starlink · folding door '+i)
    const {position,normal}=leaf.children[0].geometry.attributes
    folds.push({leaf,position,normal,rest:position.array.slice(),normals:normal.array.slice()})
    hatch.add(leaf)
  }
  // Upper and lower leaves move inboard on a virtual bifold linkage.
  function pose(open){
    const a=1.458*open,c=cos(a),s=sin(a)
    for(let i=0;i<2;i++){
      const {leaf,position,normal,rest,normals}=folds[i],dz=i?s:-s
      leaf.position.y=.45-i*.451*c
      leaf.position.z=i*.451*s
      // Keep the curvature conformal while each strip folds around its
      // local tangent. A rigid rotation about X would sweep through the ship.
      for(let j=0;j<position.count;j++){
        const k=3*j,y=rest[k+1]
        position.setY(j,y*c)
        position.setZ(j,rest[k+2]+dz*y)
        // Inverse transpose of this shear keeps the highlights on the rim.
        const nx=normals[k],nz=normals[k+2],ny=(normals[k+1]-dz*nz)/c
        const length=sqrt(nx*nx+ny*ny+nz*nz)
        normal.setXYZ(j,nx/length,ny/length,nz/length)
      }
      position.needsUpdate=normal.needsUpdate=true
      leaf.children[0].geometry.computeBoundingSphere()
    }
  }
  pose(0)
  const set={hatch,pose}
  bay.set(ship,set)
  return set
}


// An antialiased pattern on the top blanket. Separate cells as mesh decals
// would shimmer in motion. This atlas is also packed by the Blender exporter.
function solarCells(){
  const pitch=32,w=pitch*32,h=pitch*10
  const px=new Uint8Array(w*h*4)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const p=(i+j*w)*4,u=i%pitch,v=j%pitch
    const x=min(u,pitch-1-u),z=min(v,pitch-1-v)
    const m=sin(452.7*Math.floor(i/pitch)+7.3*Math.floor(j/pitch))
    const n=6*m+(u%4===1?7:0)+1.9*sin(.17*i+.91*j)
    const border=x+z<4||u===0||v===0
    const bus=(u===16||u===7||u===25)
    px[p]=border?164:bus?79:31+n
    px[p+1]=border?172:bus?95:51+n
    px[p+2]=border?179:bus?109:75+n
    px[p+3]=255
  }
  const map=new T.DataTexture(px,w,h)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true;map.anisotropy=4
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

let model,farModel
function buildV3(lod){
  const k=kit(),{box,rod,put}=k,pair=[-1,1]
  const dark=0x141b23,rail=0x788692,carbon=0x242935,glint=0xdee3ea
  const disc=new T.CylinderGeometry(1,1,1,lod?12:32)
  const plate=(x,y,z,r,t,c,f=0)=>put(disc,c,x,y,z,r,t,r,identity,f)
  const bar=(x0,y0,x1,y1,z,r,c)=>{
    const q=new T.Quaternion().setFromAxisAngle(vector(0,0,1),Math.atan2(y1-y0,x1-x0))
    put(B,c,(x0+x1)/2,(y0+y1)/2,z,Math.hypot(x1-x0,y1-y0),r,r,q)
  }
  // Disks are held down on azimuth tables until clear of the dispenser.
  // Revolve a thin paraboloid with a rolled edge and a darker underside.
  const profile=[[.001,.018],[.099,.022],[.186,.035],[.278,.056],
    [.359,.083],[.417,.11],[.452,.134],[.462,.153],[.458,.159],
    [.45,.157],[.443,.147],[.398,.125],[.33,.095],[.244,.066],
    [.146,.044],[.075,.035],[.001,.032]]
  const bowl=new T.LatheGeometry((lod?[profile[0],profile[5],profile[7],profile[10],profile[16]]:profile).map(p=>new T.Vector2(...p)),lod?12:40)
  const grid=new T.PlaneGeometry(1,1).rotateX(-PI/2)
  // Low profile main bus, with the RF apertures on the nadir side (-Y).
  // The +Y side faces both the orbital inspection and deployment cameras.
  box(0,-.119,0,6.26,.09,3.62,0x343940,1)
  box(0,-.072,0,6.18,.021,3.57,0xb4b6b5)
  box(0,-.056,0,5.94,.015,.478,0x707680)
  for(const s of pair){
    box(0,-.101,1.825*s,6.32,.129,.064,metal)
    box(0,-.052,1.85*s,6.31,.029,.116,bright)
    box(0,-.122,1.866*s,6.29,.046,.032,graph,1)
    box(3.153*s,-.107,0,.08,.135,3.673,metal)
    box(3.187*s,-.051,0,.03,.045,3.638,bright)
    for(const x of [-2.047,0,2.047]){
      const z=.796*s
      box(x,-.164,z,2.001,.009,1.46,0x757c82)
      box(x,-.177,z,1.983,.021,1.448,Math.abs(x)<1?0x303a46:0x2a343f,2)
      if(lod)continue
      for(let i=-1;i<=1;i++)for(let j of pair){
        const px=x+i*.651,pz=z+j*.354
        box(px,-.189,pz,.641,.007,.698,[0x303946,0x2c3440,0x2d3642][(i+1+(j>0))%3],2)
      }
      for(const j of pair){
        box(x,-.193,z+j*.71,1.966,.009,.012,0x66717e)
        for(let i=0;i<5;i++)
          box(x+.985*j,-.195,z+(i-2)*.298,.024,.012,.032,i===2?orange:0x7a878f)
      }
    }
    box(1.026*s,-.177,0,.027,.032,3.14,0x91999d)
    box(0,-.172,.019*s,6.195,.031,.012,rail)

    // Two folded blankets. Each has its own base tray, compressed layers,
    // edge metallisation and exposed crossed links on the four side locks.
    const z=.963*s
    box(0,-.049,z,3.717,.025,1.225,0x545b63)
    box(0,-.027,z,3.59,.024,1.14,dark,1)
    box(0,.121,z,3.51,.253,1.084,0x04070b,1)
    if(lod){
      box(0,.126,z,3.56,.271,1.134,0x515966)
      box(0,.261,z,3.499,.006,1.104,0x385069,2)
    }else{
      for(let i=0;i<11;i++){
        const h=-.009+.02565*i
        box(0,h,z,3.57,.014,1.134,0x0d1017,1)
        box(0,h+.003,z,3.577,.009,1.143,i%2?0x768291:0x9ca9b7)
      }
      box(0,.254,z,3.596,.008,1.159,bright)
      put(grid,0xffffff,0,.263,z,3.537,1,1.124,identity,4)
    }
    for(const x of [-1.21,1.21])for(const d of pair){
      const edge=z+d*.587
      box(x,.106,edge,.119,.286,.035,dark,1)
      if(lod)continue
      box(x,-.024,edge+d*.035,.208,.032,.12,rail)
      box(x,.252,edge,.155,.026,.066,metal)
      for(let i=0;i<5;i++){
        const a=-.035+i*.057,b=a+.057
        for(const j of pair)bar(x+j*.047,a,x-j*.047,b,edge+d*(j<0?.031:.046),.016,j<0?0x989ea3:0x444b54)
        box(x+(i%2?.047:-.047),b,edge+d*.052,.019,.018,.016,bright)
      }
    }
    // Longitudinal trays, centre bus, harness keepers and blanket pivots.
    if(!lod){
      for(let j=-12;j<=12;j++){
        const x=j*.222
        box(x,-.046,.121*s,.217,.013,.183,j%2?0xa1a6ac:0xa8aeb3)
        box(x,-.036,.21*s,.214,.012,.013,glint)
      }
      for(let r=0;r<3;r++){
        const u=(.254+.024*r)*s
        rod([-2.84,-.032,u],[2.84,-.032,u],.011,r===1?0x8d5a34:carbon)
      }
      for(const x of [-1.61,-.922,-.13,.13,.922,1.61]){
        box(x,-.021,s*.283,.048,.021,.104,metal)
        box(x,-.004,s*1.677,.05,.093,.157,0x333c45)
      }
      rod([-1.908,-.008,s*1.676],[1.908,-.008,s*1.676],.036,rail)
      for(const j of pair){
        rod([j*1.66,-.008,s*1.676],[j*1.845,-.008,s*1.676],.067,bright)
        box(j*1.888,-.019,s*1.676,.131,.099,.164,carbon)
      }
    }

    for(const side of pair){
      const x=side*2.392
      box(x,-.046,z,1.042,.028,1.153,dark,1)
      plate(x,-.023,z,.515,.026,0x525960)
      box(x,.009,z,.727,.041,.752,0xa3a8a9)
      box(x,.035,z,.453,.04,.478,0x303841,1)
      put(bowl,0xd6dce5,x,.049,z,1.034,1.285,1.034,identity,lod?0:3)
      if(lod)continue
      plate(x,.047,z,.242,.044,graph)
      // Trunnions and fine drives recessed under the reflector.
      for(const d of pair){
        const u=z+d*.321
        box(x,.04,u,.242,.049,.076,graph,1)
        rod([x-.173,.076,u],[x+.173,.076,u],.035,rail)
        for(const j of pair){
          box(x+j*.144,.053,u,.026,.101,.077,bright)
          box(x+j*.425,-.022,z+d*.459,.111,.034,.119,0x8f9396)
          box(x+j*.425,-.001,z+d*.459,.041,.014,.046,graph)
        }
      }
      rod([x+side*.321,.04,z],[x+side*.535,.04,z],.05,metal)
      box(x+side*.518,.006,z,.113,.097,.168,graph,1)
      for(let j=-3;j<=3;j++){
        const angle=j*.23
        box(x+.49*sin(angle),-.005,z+s*.49*cos(angle),.069,.017,.016,metal,0,s*angle)
      }
      box(x+side*.605,-.032,z,.116,.057,.979,0x444a53)
      for(let j=-3;j<=3;j++)box(x+side*.608,.003,z+j*.133,.087,.027,.086,j===1?orange:0xc8cdcd)
      box(x,-.042,z-s*.62,.982,.033,.135,0x474d50)
      rod([x-side*.59,-.027,z-s*.606],[x+side*.51,-.027,z-s*.606],.015,0x80532f)
    }
    // Recessed electric propulsion hardware, suggested by the reference
    // illustrations. No ion plume in the dispenser or at separation.
    const arm=.535*s
    box(3.246*s,.024,arm,.365,.179,.344,0x4a525e)
    rod([s*3.167,.026,arm],[s*3.416,.026,arm],.143,rail)
    rod([s*3.403,.026,arm],[s*3.438,.026,arm],.146,glint)
    rod([s*3.438,.026,arm],[s*3.447,.026,arm],.128,0x141923,1)
    if(!lod){
      rod([s*3.447,.026,arm],[s*3.45,.026,arm],.097,0x7b8695)
      rod([s*3.45,.026,arm],[s*3.456,.026,arm],.068,0x090e15,1)
      for(const j of pair)box(3.26*s,.136,arm+j*.111,.284,.035,.076,0xacaeb2)
    }
    // Three terminal housings at each end. No thruster firing during exit.
    for(let i=-1;i<=1;i++){
      const u=i*1.083
      box(3.132*s,-.044,u,.337,.153,.345,graph,1)
      rod([s*3.115,-.037,u],[s*3.447,-.037,u],.118,0x899096)
      rod([s*3.441,-.037,u],[s*3.467,-.037,u],.101,graph,1)
      if(lod)continue
      rod([s*3.466,-.037,u],[s*3.477,-.037,u],.08,0x334665,2)
      rod([s*3.476,-.037,u],[s*3.485,-.037,u],.053,0x060e1d,2)
      for(const j of pair){
        box(3.305*s,-.049,u+j*.14,.284,.047,.026,rail)
        box(3.276*s,.023,u+j*.138,.191,.034,.044,bright)
      }
    }
    if(lod)continue
    for(let i=0;i<17;i++){
      const x=(i-8)*.372
      box(x,-.105,1.906*s,.187,.109,.046,i%4?0x898f94:0xb8ab8e)
      box(x,-.097,1.931*s,.105,.062,.012,graph)
      for(const j of pair)box(x+j*.068,-.077,1.939*s,.022,.018,.014,bright)
      if(i%3===2)box(x+.108,-.133,1.916*s,.026,.058,.044,orange)
    }
    for(const j of pair){
      for(const u of [.389,.711,1.445,1.642]){
        box(3.227*s,-.117,u*j,.129,.123,.151,rail)
        box(3.213*s,-.043,u*j,.125,.036,.127,glint)
        box(3.23*s,-.018,u*j,.054,.017,.064,u<.5?orange:graph)
      }
      const left=[3.375*s,-.088,.224*j],right=[3.375*s,-.088,.842*j]
      rod(left,right,.046,bright)
      rod(left,[3.375*s,-.088,.325*j],.056,carbon)
      rod([3.375*s,-.088,.775*j],right,.056,carbon)
      rod([3.119*s,-.093,.396*j],[3.384*s,-.093,.396*j],.028,0x868c92)
      rod([3.119*s,-.093,.692*j],[3.384*s,-.093,.692*j],.028,0x868c92)
      const u=s*1.767
      rod([j*3.084,-.044,u],[j*.096,-.044,u],.013,0x90603b)
      box(j*.403,-.054,u,.467,.073,.083,metal)
      box(j*.403,-.008,u,.422,.029,.064,graph)
      for(let i=-5;i<=5;i++)box(j*.403+i*.036,.012,u,.016,.023,.043,glint)
    }
  }
  return k.bake(lod?'Starlink V3 · bus, distant':'Starlink V3 · flat-pack bus')
}
export function makeSatellite(){
  if(!model)model=buildV3(false)
  return model.clone()
}
export function payload(ship){
  const {hatch,pose}=buildDoor(ship)
  const track={first:vector(0,35.75,0),last:vector(0,35.75,0),count:0,total}
  const fleet=new T.Group()
  fleet.name='Starlink V3 · 24 flight units'
  hatch.add(fleet)
  const sats=Array.from({length:total},(_,i)=>{
    const body=new T.Group()
    body.name='Starlink V3 · '+String(i+1).padStart(2,'0')
    body.add(makeSatellite())
    if(!farModel)farModel=buildV3(true)
    body.add(farModel.clone());fleet.add(body)
    return body
  })
  fleet.visible=false
  let previous=0
  return (visible,t)=>{
    const time=visible?t:-1,d=distanceAt(time)
    const open=smooth(0,.56,time)-smooth(11.62,12.25,time)
    if(previous!==open){pose(open);previous=open}
    track.count=countAt(time)
    fleet.visible=time>=0
    if(!fleet.visible){
      track.first.copy(hatch.position)
      track.last.copy(hatch.position)
      return track
    }
    for(let i=0;i<total;i++){
      const body=sats[i],slot=d-spacing*i,z=travel(slot)
      // Draw the next pack while the one below it is being dispensed.
      // The untouched part of the stack is hidden behind the bay lip.
      body.visible=slot>-spacing-3.03
      if(!body.visible)continue
      const coast=max(0,z-clearAt),phase=i*2.39996
      // Do not slew until the trailing corners have cleared the hatch.
      // All rotations are functions of elapsed time, including in replay.
      const v=smooth(0,12,coast),rise=i?.003*sin(phase):.005
      const feed=i===0?0:.49*(1-smooth(-2.87,-.19,slot))
      const stack=i<2?0:.49*(1-smooth(-2.87,-.19,slot+spacing))
      body.position.set(.007*coast*cos(phase),feed+stack+coast*rise,-z)
      body.rotation.set(v*(.095+.045*cos(phase)+.00024*coast),v*(.13*sin(phase)+.0018*coast*cos(phase)),v*(.095*sin(phase)+.0014*coast))
      body.children[0].visible=z<45||i===0
      body.children[1].visible=!body.children[0].visible
      if(i===0)track.first.copy(body.position).add(hatch.position)
      if(i===max(0,track.count-1))track.last.copy(body.position).add(hatch.position)
    }
    return track
  }
}


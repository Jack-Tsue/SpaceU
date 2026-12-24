import {powerpacks} from './block3.js'
import * as T from 'three'
import {shield} from './tiles.js'
import {buildDoor} from './starlink.js'

// The ship is authored skirt-up in metres. Windward is +Z, nose is +Y.
// Section positions are rounded visual estimates, not flight hardware drawings.
const {cos,sin,sqrt,PI,abs,min,max,floor,hypot,exp}=Math,TAU=PI*2
const v=(...a)=>new T.Vector3(...a), local=(a,r,y,w=0)=>v(r*sin(a)+w*cos(a),y,r*cos(a)-w*sin(a))
const mix=(a,b,k)=>a+(b-a)*k
const clamp=x=>max(0,min(1,x))
export const PIN=39, HEIGHT=52.1
function radius(y){
 if(y<=38.4)return 4.5
 if(y>51.61)return .535*sqrt(max(0,1-((y-51.61)/.49)**2))
 const q=(y-38.4)/13.21
 return 4.5-3.965*q*q*(.923+.077*q*q)
}
function randomStream(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
const metalTex=(a,w,h,srgb=false)=>{
 const t=new T.DataTexture(a,w,h)
 t.generateMipmaps=t.needsUpdate=true
 if(srgb)t.colorSpace=T.SRGBColorSpace
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 return t
}
// Steel banding, local forming distortion and heat staining in three PBR channels.
function alloy(){
 const W=768,H=1536,n=W*H*4,colour=new Uint8Array(n),normals=new Uint8Array(n),rma=new Uint8Array(n)
 const rnd=randomStream(430016),bands=Array.from({length:32},()=>[rnd(),rnd(),rnd()])
 const col=Array.from({length:W},(_,i)=>{
   const a=TAU*i/W
   return [sin(a*13)+.43*sin(a*27)+.21*cos(a*51),rnd()-.5,cos(a*11),sin(a*5),sin(a)]
 })
 function px(b,i,r,g,z){b[i]=min(255,max(0,r));b[i+1]=min(255,max(0,g));b[i+2]=min(255,max(0,z));b[i+3]=255}
 for(let j=0;j<H;j++){
   const y=j/H*HEIGHT,f=y/1.829,k=floor(f),m=f-k,o=min(m,1-m),[h,p,e]=bands[k]
   const weld=exp(-o*70),heat=exp(-o*15),soot=exp(-y*.48)
   const grain=rnd()-.5,step=(m<.5?1:-1)*exp(-o*35)
   for(let i=0;i<W;i++){
     const [fold,line,w,s,t]=col[i],id=(i+W*j)*4,d=rnd()-.5
     const seam=abs(i/W-p)<.0017?1:0
     const drip=sin(y*.43+3*t)+.36*sin(i*.34+y*.2)+line
     const ice=clamp(.34+.1*s+.24*drip+.3*(e-.5)+.32*d-.83*abs(y-18.)/15.)
     // Faint vertical stringer welds and the denser running stitch on
     // either side of each load-bearing ring. Both fade in mipmaps.
     const rib=i%32
     const stud=(rib===0||rib===3)&&j%4===1
     const row=o<.082&&o>.018&&((i+floor(e*5))%3===0)&&j%2===0
     const bays=y>29&&y<47||y<6.4
     const weldMark=((stud?42:0)+(row?29:0)+(rib===0?12:0))*(bays?1:.37)
     const L=185+29*(h-.5)+10*d+7*grain+6*line+5*drip-44*weld-22*seam-13*heat-37*soot+48*ice-weldMark
     px(colour,id,L*(.96+.055*heat),L*.985,L*(1.-.116*heat-.08*soot))
     const dx=.0012*weldMark+.044*fold+.026*line+.026*seam+.018*d+.025*sin(f*3.2+w+e)
     const dy=.035*cos(m*6.28+w)+.025*sin(y*19+w)+.022*grain+.17*step+.012*d
     px(normals,id,128+127*dx,128+127*dy,254-63*(dx*dx+dy*dy))
     px(rma,id,255,50+.47*weldMark+19*heat+25*e+13*line+10*d+102*ice+40*soot,221-128*ice-37*soot+11*d)
   }
 }
 const mr=metalTex(rma,W,H)
 return new T.MeshStandardMaterial({name:'S43 / stainless skins',map:metalTex(colour,W,H,true),normalMap:metalTex(normals,W,H),
   roughnessMap:mr,metalnessMap:mr,metalness:1,roughness:1,envMapIntensity:1.24,side:T.DoubleSide})
}
export function makeStarship(){
 const ship=new T.Group();ship.name='Starship · S43'
 const rand=randomStream(162643),flaps=[],parts=new Map(),axis=v(0,1,0),orient=new T.Quaternion()
 const mesh=(parent,g,m,name)=>{
   const o=new T.Mesh(g,m);o.name=name;o.castShadow=o.receiveShadow=true;parent.add(o);return o
 }
 const steel=alloy()
 const silvers=new T.MeshStandardMaterial({roughness:.33,metalness:.81,envMapIntensity:1.29,side:T.DoubleSide})
 const matte=new T.MeshStandardMaterial({roughness:.64,metalness:.24,side:T.DoubleSide})
 const seal=new T.MeshStandardMaterial({color:0x37393d,metalness:.23,roughness:.68,side:T.DoubleSide})
 const edge=new T.MeshStandardMaterial({roughness:.51,metalness:.56,side:T.DoubleSide})
 const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,10,1,false)
 function part(g,m,color,pos,scale,q=orient.identity()){
   const key=g.id+'-'+m.id
   if(!parts.has(key))parts.set(key,{g,m,items:[]})
   parts.get(key).items.push([new T.Matrix4().compose(pos,q,scale),new T.Color(color)])
 }
 function block(a,r,y,x,w,h,d,c=0xb4b8b9,mat=silvers){
   part(cube,mat,c,local(a,r,y,x),v(w,h,d),orient.setFromAxisAngle(axis,a))
 }
 function rod(p,q,r,c=0xa4a6a7,mat=silvers){
   const d=q.clone().sub(p),len=d.length()
   if(len<.0001)return
   part(tube,mat,c,p.clone().lerp(q,.5),v(r,len,r),orient.setFromUnitVectors(axis,d.normalize()))
 }
 function shape(path,N=48){
    return new T.LatheGeometry(path.map(([x,y])=>new T.Vector2(x,y)),N)
 }
 const profile=[[4.43,0],[4.5,.012],[4.5,1]]
 for(let i=1;i<=21;i++)profile.push([4.5,i*38.4/21])
 for(let i=1;i<=60;i++){const y=mix(38.4,51.61,i/60);profile.push([radius(y),y])}
 for(let i=1;i<=10;i++){const y=51.61+.49*sin(i*PI/20);profile.push([max(.001,radius(y)),y])}
 // Remove the side of the cylinder behind the moving Starlink cassette.
 // Its width is measured across the chord, not along the rolled steel.
 const bottom=35.75-.455,top=35.75+.455,halfWidth=3.73
 profile.push([4.5,bottom],[4.5,top]);profile.sort((a,b)=>a[1]-b[1])
 const skin=shape(profile,160),P=skin.attributes.position,N=skin.attributes.normal
 const threshold=Math.asin(halfWidth/4.5)
 for(let i=0;i<P.count;i++){
   const y=P.getY(i),r=hypot(P.getX(i),P.getZ(i))
   skin.attributes.uv.setY(i,y/HEIGHT)
   if(P.getZ(i)<0&&abs(abs(P.getX(i))/r-halfWidth/4.5)<.006){
     const a=PI-Math.sign(P.getX(i))*threshold
     const d=hypot(N.getX(i),N.getZ(i))
     P.setXYZ(i,r*sin(a),y,r*cos(a))
     N.setXYZ(i,d*sin(a),N.getY(i),d*cos(a))
     skin.attributes.uv.setX(i,a/TAU)
   }
 }
 const kept=[]
 for(let i=0;i<skin.index.count;i+=3){
   const a=skin.index.getX(i),b=skin.index.getX(i+1),c=skin.index.getX(i+2)
   const y=(P.getY(a)+P.getY(b)+P.getY(c))/3
   if(y>bottom&&y<top&&P.getZ(a)<0&&abs(P.getX(a)+P.getX(b)+P.getX(c))<3*halfWidth)continue
   kept.push(a,b,c)
 }
 skin.setIndex(kept)
 mesh(ship,skin,steel,'S43 · ogive & barrel')
 const seam=shape([[4.493,-.013],[4.508,-.011],[4.512,0],[4.508,.011],[4.493,.014]],132)
 for(let i=1;i<21;i++)part(seam,edge,i%3===0?0x878889:0xa3a4a1,v(0,i*38.4/21,0),v(1,1,1))
 // Stencilled hull ID. Build the strokes on a cylindrical surface so the
 // number stays legible at close range and exports to Blender without a font.
 const marks=[],ink=0x20232a
 const glyphs=[
   [[.55,.79],[.41,.79],[.41,.85],[.15,.85],[.15,.59],[.46,.59],[.55,.5],[.55,.095],[.456,0],[.09,0],[0,.09],[0,.228],[.144,.228],[.144,.15],[.405,.15],[.405,.438],[.09,.438],[0,.53],[0,.903],[.09,1],[.455,1],[.55,.9]],
   [[.388,1],[.168,.37],[.359,.37],[.359,.64],[.51,.64],[.51,.37],[.582,.37],[.582,.23],[.51,.23],[.51,0],[.359,0],[.359,.23],[0,.23],[0,.36],[.221,1]],
   [[0,1],[.45,1],[.55,.90],[.55,.57],[.47,.5],[.55,.43],[.55,.096],[.455,0],[.092,0],[0,.097],[0,.21],[.148,.21],[.148,.146],[.398,.146],[.398,.423],[.151,.423],[.151,.568],[.398,.568],[.398,.854],[0,.854]]
 ]
 for(const side of [-1,1])glyphs.forEach((points,j)=>{
   const stroke=points.map(([x,y])=>new T.Vector2(x,y))
   for(const tri of T.ShapeUtils.triangulateShape(stroke,[]))for(const k of tri){
     const a=side*2.113+(points[k][0]+j*.652-.935)*.758/4.5
     marks.push(...local(a,4.509,31.38+.758*points[k][1]).toArray())
   }
 })
 const serial=new T.BufferGeometry()
 serial.setAttribute('position',new T.Float32BufferAttribute(marks,3))
 serial.computeVertexNormals()
 mesh(ship,serial,new T.MeshStandardMaterial({color:ink,roughness:.73,metalness:.06,side:T.DoubleSide}),'S43 · stencil')
 const tileSurface=shield(ship,mesh,radius,HEIGHT)
 // Refractory bedding is visible through the small expansion joints.
 for(const [lo,hi,arc] of [[.034,39.51,1.839],[39.51,51.45,2.228],[51.45,HEIGHT,PI]]){
   const p=Array.from({length:61},(_,i)=>{const y=mix(lo,hi,i/60);return new T.Vector2(radius(y)+.041,y)})
   mesh(ship,new T.LatheGeometry(p,126,-arc,2*arc),new T.MeshStandardMaterial({color:0x37383a,metalness:.13,roughness:.8,side:T.DoubleSide}),'Ceramic bedding')
 }
 for(const side of [-1,1]){
   for(const [lo,hi,arc] of [[.1,39.5,1.845],[39.5,51.45,2.234]]){
     for(let j=0;j<26;j++){
       const a=mix(lo,hi,j/26),b=mix(lo,hi,(j+1)/26)
       rod(local(arc*side,radius(a)+.039,a),local(arc*side,radius(b)+.039,b),.044,0x868b89,edge)
     }
   }
   // The imported raceways include the paired housings for the side ports.
   // Local ±X align with the two rails after the 90 degree vehicle roll.
   const b=side*PI*.5
   // The lift / catch shoulder is visible both during ascent and on orbit.
   // A ceramic ramp covers the load path. There is no exposed landing strut.
   // The envelope is estimated from V3 photographs, not an OEM drawing.
   const verts=[],normals=[],tex=[]
   const rim=(r,y,w)=>[-1,1].map(k=>local(b,r,PIN+y,k*w))
   const base=rim(4.415,.064,.362),nose=rim(4.422,1.04,.342)
   const heel=rim(4.953,.065,.263),tip=rim(4.955,.174,.265)
   const shoulder=rim(4.903,.263,.283)
   function face(p,q,r,z){
     const normal=q.clone().sub(p).cross(z.clone().sub(p)).normalize()
     const uv=(a,b)=>[a/(.249*8),b/(.249*8*.866)]
     const w=p.distanceTo(q),h=p.distanceTo(z)
     for(const point of (r===z?[p,q,r]:[p,q,r,p,r,z])){
       verts.push(...point.toArray());normals.push(...normal.toArray())
       tex.push(...uv(point===p||point===z?0:w,point===p||point===q?0:h))
     }
   }
   face(nose[0],nose[1],shoulder[1],shoulder[0])
   face(shoulder[0],shoulder[1],tip[1],tip[0])
   face(tip[0],tip[1],heel[1],heel[0])
   face(heel[0],heel[1],base[1],base[0])
   for(const j of [0,1]){
     face(base[j],heel[j],shoulder[j],nose[j])
     face(heel[j],tip[j],shoulder[j],shoulder[j])
   }
   const geometry=new T.BufferGeometry()
   for(const [key,arr,width] of [['position',verts,3],['normal',normals,3],['uv',tex,2]])geometry.setAttribute(key,new T.Float32BufferAttribute(arr,width))
   mesh(ship,geometry,tileSurface,'Catch fairing '+side)
   block(b,4.761,PIN+.045,0,.435,.064,.326,0x282d33,seal)
   block(b,4.773,PIN+.011,0,.341,.022,.285,0x858887,edge)
   for(const j of [-1,1])rod(local(b,4.79,PIN+.014,j*.136),local(b,4.79,PIN+.001,j*.136),.017,0x424345)
 }
 for(let j=-19;j<=19;j++){
   const a=PI+j*.049,h=32.8
   block(a,4.518,h,0,.228,.85,.063,0x343538,matte)
   block(a,4.557,h,0,.223,.67,.056,0x737675)
   for(const s of [-1,1])block(a,4.588,h+.404*s,0,.225,.057,.102,0xc4c4c0)
 }
 // Hinge frames use their true slanted axis, keeping each leading edge seated.
 function flap(sign,forward){
   const foot=forward?v(sign*3.936,43.17,-.56):v(sign*4.51,.33,0)
   const head=forward?v(sign*2.199,48.47,-.29):v(sign*4.51,14.18,0)
   const n=head.clone().sub(foot),L=n.length();n.normalize()
   const base=new T.Group();base.position.copy(foot);base.quaternion.setFromUnitVectors(axis,n);ship.add(base)
   const pivot=new T.Group();pivot.name=(forward?'Fore':'Aft')+(sign>0?' R':' L')
   base.add(pivot);flaps.push({pivot,sign,forward})
   const H=forward?.187:.262
   const outline=forward?[[.05,-.04],[3.62,.32],[3.79,.5],[3.76,2.16],[3.53,2.37],[.25,L-.06],[.045,L-.04]]:
     [[.04,.11],[3.83,-.08],[4.04,.09],[4.04,7.85],[3.98,8.3],[.37,L-.16],[.06,L]]
   const s=new T.Shape(outline.map(([x,y])=>new T.Vector2(sign*x,y)))
   const g=new T.ExtrudeGeometry(s,{depth:H*2,bevelEnabled:true,bevelSegments:3,bevelThickness:.068,bevelSize:.073,steps:1})
   g.translate(0,0,-H)
   const p=g.attributes.position,uv=g.attributes.uv
   for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      p.setZ(i,z*(1-.154*abs(x)))
      uv.setXY(i,x/1.99,y/1.725)
   }
   g.computeVertexNormals()
   if(forward){
     const faceCount=g.groups[0].count,sideCount=g.groups[1].count
     g.clearGroups()
     g.addGroup(0,faceCount/2,0);g.addGroup(faceCount/2,faceCount/2,1);g.addGroup(faceCount,sideCount,2)
   }
   mesh(pivot,g,forward?[new T.MeshStandardMaterial({color:0xa4a5a3,roughness:.37,metalness:.74,side:T.DoubleSide}),tileSurface,seal]:[tileSurface,seal],pivot.name+' · panel')
   const hinge=mesh(base,new T.CylinderGeometry(forward?.25:.325,forward?.275:.368,L,24),new T.MeshStandardMaterial({color:0x313236,metalness:.27,roughness:.62}),'Hinge shield')
   hinge.position.y=L/2
   for(let j=0;j<4;j++){
     const pt=foot.clone().lerp(head,(j+.5)/4)
     rod(pt.clone().addScaledVector(n,-.133),pt.clone().addScaledVector(n,.133),forward?.303:.388,0x5e5e5e,edge)
   }
   const cap=mesh(base,new T.ConeGeometry(forward?.26:.346,forward?.68:1.22,24),new T.MeshStandardMaterial({color:0x323336,roughness:.66}),'Leading edge cuff')
   cap.position.y=L+(forward?.32:.594)
   const rail=mesh(pivot,new T.BoxGeometry(.104,L-.55,.214),new T.MeshStandardMaterial({color:0x6a6863,metalness:.65,roughness:.45}),'Actuator seam')
   rail.position.set(.35*sign,L*.49,-H)
   // The edges and long expansion seals move with the panel. The root
   // cylinders stay on the hinge, while short push rods bridge the joint.
   const detail=[]
   function bar(a,b,r,col){
     const delta=b.clone().sub(a)
     detail.push([new T.Matrix4().compose(
       a.clone().lerp(b,.5),orient.setFromUnitVectors(axis,delta.clone().normalize()),v(r,delta.length(),r)
     ),new T.Color(col)])
   }
   const panelPoint=(x,y,offset=0,face=1)=>v(x*sign,y,face*((H+.068)*(1-.154*x)+offset))
   const at=(x,y,z=0)=>panelPoint(x,y,z,-1)
   for(let j=1;j<outline.length;j++){
     const [x1,y1]=outline[j-1],[x2,y2]=outline[j]
     const A=panelPoint(x1,y1,-.013),B=panelPoint(x2,y2,-.013)
     const n=max(1,Math.round(A.distanceTo(B)/.232))
     for(let i=0;i<n;i++){
        bar(A.clone().lerp(B,i/n),A.clone().lerp(B,(i+.985)/n),.036,i%5===0?0x414143:0x2b2c30)
     }
     bar(at(x1,y1,-.019),at(x2,y2,-.019),.042,0x303137)
   }
   bar(panelPoint(.408,.22,.012),panelPoint(.408,L-.35,.012),forward?.051:.064,0x28272b)
   bar(panelPoint(.563,.19,.003),panelPoint(.563,L-.665,.003),.021,0x575455)
   if(forward){
     // Spot-welded diagonal seams on the exposed stainless back face.
     for(let j=0;j<7;j++){
       const y=.44+j*.52
       const x=Math.min(3.67,(5.3-y)/1.29)
       bar(at(.483,y,.002),at(x,y+.32*(x-.483),.002),.012,0x89898a)
     }
     for(let j=0;j<5;j++){
        const h=1.03+j*.68
        bar(at(.58,h,.002),at(3.63, .71+j*.328,.002),.009,0x7a766f)
     }
     for(let j=0;j<3;j++){
       const p=at(3.49,.65+j*.69,.007)
       bar(p,p.clone().add(v(sign*.009,0,-.042)),.064,0x443d3c)
     }
   }
   const ids=forward?[.117,.468,.77]:[.116,.391,.658,.84]
   const tie=[]
   for(const id of ids){
     const h=id*L,eye=at(.59,h,.144)
     bar(at(.36,h,.091),eye,.124,0x393a3d)
     bar(eye.clone().add(v(0,-.15,0)),eye.clone().add(v(0,.15,0)),.059,0xa09e98)
     const y=foot.y+h*n.y
     const b=sign*(forward?2.057:1.839)
     const pin=local(b,radius(y)+.199,y)
     rod(local(b,radius(y)-.053,y),pin,.14,0x514f4b)
     rod(pin.clone().addScaledVector(n,-.137),pin.clone().addScaledVector(n,.137),.082,0xb3aa9a)
     tie.push([pin,eye])
   }
   const plates=new T.InstancedMesh(tube,edge,detail.length)
   plates.name=pivot.name+' · bonded edges and root fittings'
   detail.forEach(([matrix,colour],i)=>{plates.setMatrixAt(i,matrix);plates.setColorAt(i,colour)})
   plates.receiveShadow=plates.castShadow=true
   pivot.add(plates)
   const joints=new T.InstancedMesh(tube,silvers,tie.length*2)
   joints.name=pivot.name+' · control links'
   joints.receiveShadow=joints.castShadow=true
   joints.frustumCulled=false
   joints.instanceMatrix.setUsage(T.DynamicDrawUsage)
   const mat=new T.Matrix4(),dir=v(),tmp=v(),end=v(),mid=v()
   for(let i=0;i<tie.length;i++){
     joints.setColorAt(2*i,new T.Color(0x68635e))
     joints.setColorAt(2*i+1,new T.Color(0xbeb8a7))
   }
   ship.add(joints)
   const arm=(index,a,b,r)=>{
     const d=dir.subVectors(b,a).length()
     orient.setFromUnitVectors(axis,dir.normalize())
     mat.compose(mid.lerpVectors(a,b,.5),orient,dir.set(r,d,r))
     joints.setMatrixAt(index,mat)
   }
   flaps[flaps.length-1].drive=()=>{
     for(let i=0;i<tie.length;i++){
       const [pin,eye]=tie[i]
       end.copy(eye).applyQuaternion(pivot.quaternion).applyQuaternion(base.quaternion).add(foot)
       tmp.lerpVectors(pin,end,.54)
       arm(2*i,pin,tmp,.051)
       arm(2*i+1,tmp,end,.032)
     }
     joints.instanceMatrix.needsUpdate=true
   }

 }
 for(const side of [-1,1]){flap(side,true);flap(side,false)}
 ship.userData.setFlaps=(pitch=0,roll=0,stow=0)=>{
   for(const f of flaps){
     const a=(f.forward?.27:.104)+stow*(f.forward?.36:.77)+pitch*(f.forward?-1:1)+f.sign*roll
     const angle=f.sign*min(1.42,max(.026,a))
     if(f.pivot.rotation.y!==angle){f.pivot.rotation.y=angle;f.drive()}
   }
 }
 ship.userData.setFlaps()
 // Open engine compartment with three large vacuum bells and three small bells.
 const rim=shape([[4.396,.02],[4.498,0],[4.519,.061],[4.519,.227],[4.48,.251]],116)
 part(rim,edge,0x797872,v(),v(1,1,1))
 const ceiling=shape([[.001,3.53],[3.9,3.53],[4.42,2.6],[4.447,.02]],84)
 part(ceiling,matte,0x353637,v(),v(1,1,1))
 for(let j=0;j<48;j++){
    const a=j*TAU/48
    block(a,4.401,1.6,0,.077,3.13,.12,0x66635d)
    block(a,4.499,.4,0,.244,.28,.126,0x555653,edge)
 }
 // Lines between the centre powerpacks and the aft dome.
 for(let i=0;i<3;i++){
   const a=TAU*i/3
   rod(local(a,.86,2.58),local(a,.86,3.57),.178,0x636363)
   for(const k of [-1,1])rod(local(a,.86,2.53,.13*k),local(a,1.11,3.48,.35*k),.074)
 }
 powerpacks(ship,true)
 for(const {g,m,items} of parts.values()){
    const batch=new T.InstancedMesh(g,m,items.length)
    items.forEach(([matrix,c],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,c)})
    batch.castShadow=batch.receiveShadow=true;ship.add(batch)
 }
 ship.userData.engines=6
 buildDoor(ship)
 return ship
}


// Individual windswept bushes cluster on the ridges. Reject paved lots,
// swash, low survey confidence and non-vegetation first returns. These are
// small instanced volumes with fixed roots, not camera-facing alpha cards.
export function scrubCells(survey,at,padRange,roadRange){
 let seed=9141
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const groups=Array.from({length:9},()=>[])
 for(let z=-1120;z<590;z+=Math.abs(z)<440?1.98:3.3){
   for(let x=-1120;x<650;x+=x< -470?3.2:1.96){
     const u=x+(rnd()-.5)*1.71,v=z+(rnd()-.5)*1.71
     const h=survey.canopy(u,v)
     if(h<.36||roadRange(u,v)<13||padRange(u,v)<10)continue
     const growth=survey.growth(u,v)
     if(growth<.125||rnd()>.27+.61*growth)continue
     const ground=at(u,v)
     if(ground< -2.19)continue
     const color=.13+.68*growth+.19*rnd()
     const height=Math.min(2.97,h)*(.79+.26*rnd())
     const slot=Math.floor((x+1120)/590)+3*Math.floor((z+1120)/570)
     groups[slot].push(u,ground,v,height,.56+.59*rnd(),6.28*rnd(),color,rnd())
   }
 }
 return groups
}

// Shape coordinates are in a local frame: apex, five leaf shoulders and
// five points just under the terrain. Unequal radii break a regular outline.
function crown(){
 const points=[.07,1.14,-.09],triangles=[]
 for(let i=0;i<5;i++){
   const a=i*(Math.PI*2/5),r=.71+.14*Math.cos(3*i)
   const x=r*Math.sin(a),z=r*Math.cos(a)
   points.push(x,.52+.27*Math.sin(4*i+1.14),z,x*.90,-.23,z*.90)
   const j=1+2*i,k=1+2*((i+1)%5)
   triangles.push(0,j,k,j,j+1,k,k,j+1,k+1)
 }
 return {points,triangles}
}

const vertexShader=`
 attribute vec4 root,traits;
 uniform vec3 localEye;
 uniform float uSeconds;
 varying vec3 field,pointW,face;
 void main(){
   float a=traits.y,h=root.w;
   mat2 yaw=mat2(cos(a),sin(a),-sin(a),cos(a));
   float q=position.y;
   float fade=1.-smoothstep(1450.,2620.,length(root.xyz-localEye));
   vec2 lean=vec2(-.17,.063)+vec2(.037,.018)*sin(uSeconds*1.73+a+root.z*.31);
   vec2 p=yaw*position.xz*(.42+.65*h)*traits.x+lean*q*h;
   pointW=root.xyz+vec3(p.x,q*h*fade-.21*(1.-fade),p.y);
   face=vec3(p.x,(q-.21)*h,p.y);
   field=vec3(q,traits.z,traits.w);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(pointW,1.);
 }`

export function addScrub(T,parent,groups,uniforms,air){
 const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:air+`
   uniform float uSeconds;
   varying vec3 face;
   void main(){
     vec3 ray=pointW-localEye;
     float d=length(ray);
     vec2 p=pointW.xz+.38*pointW.y;
     vec3 clusters=rough(p*3.15);
     vec3 tips=rough(p*8.9+clusters.rg);
     float leaves=.54*clusters.b+.66*tips.r+.26*tips.g;
     float fringe=field.x+.61*leaves;
     if(fringe<.03)discard;
     vec3 n=normalize(normalize(face)+vec3(clusters.g,.36+leaves,clusters.r)*.94);
     float side=clamp(dot(n,sunlight)*.84+.16,0.,1.);
     float shafts=illumination(pointW.xz,uSeconds);
     float dry=clamp((1.-field.y)*1.02+.31*field.z+.28*leaves,0.,1.);
     vec3 stems=mix(vec3(.039,.061,.025),vec3(.175,.155,.079),dry);
     vec3 sky=vec3(.33,.41,.49)*(.47+.64*smoothstep(0.,1.,fringe));
     vec3 light=sky+vec3(1.30,1.17,.96)*side*shafts;
     float scatter=pow(max(0.,dot(ray/d,sunlight)),3.);
     vec3 lit=stems*light*(.89+.44*leaves+.18*field.z)+vec3(.043,.038,.016)*scatter*max(0.,fringe);
     gl_FragColor=vec4(haze(lit,ray/d,d),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`})
 const {points,triangles}=crown()
 for(const cells of groups){
   if(!cells.length)continue
   const geom=new T.InstancedBufferGeometry()
   geom.setAttribute('position',new T.Float32BufferAttribute(points,3))
   geom.setIndex(triangles)
   const data=new T.InstancedInterleavedBuffer(new Float32Array(cells),8)
   geom.setAttribute('root',new T.InterleavedBufferAttribute(data,4,0))
   geom.setAttribute('traits',new T.InterleavedBufferAttribute(data,4,4))
   geom.instanceCount=cells.length/8
   const box=new T.Box3(),p=new T.Vector3()
   for(let k=0;k<cells.length;k+=8)box.expandByPoint(p.fromArray(cells,k))
   geom.boundingSphere=box.expandByScalar(4.5).getBoundingSphere(new T.Sphere())
   const mesh=new T.Mesh(geom,material)
   mesh.name='Salt scrub / first returns'
   parent.add(mesh)
 }
}

// Short salt grass is usually below the height threshold of the first-return
// canopy. Distribute clusters only on dry vegetated patches near the pad.
// Positions are stable on replay. The inferred stems are not a plant census.
export function tuftCells(survey,at,padRange,roadRange,field){
 let seed=470291
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const out=[]
 for(let i=-312;i<=312;i++){
   for(let j=-312;j<=312;j++){
     const x=.79*(i+random()-.5),z=.79*(j+random()-.5),r2=x*x+z*z
     if(r2>243*243||roadRange(x,z)<13)continue
     const g=survey.growth(x,z)
     if(g<.19||survey.canopy(x,z)>.71)continue
     // Broad drainage lines carry seed. Denser pockets are taller and
     // overlap, with patches of exposed silt between them.
     const row=field(x*.107-z*.038,z*.232+x*.128)
     const patch=.63*row+.37*field(.48*x,.61*z)
     const mass=Math.min(1,Math.max(0,(patch+.31*g-.38)*2.65))
     const chance=Math.min(1,(243*243-r2)/23600)*mass*Math.min(1,(g-.13)*1.54)
     if(random()>chance||padRange(x,z)<11)continue
     const y=at(x,z)
     if(y< -2.30)continue
     const h=(.12+.41*g)*(.37+.58*mass+.34*random())*Math.min(1,(y+2.32)*3.9)
     const radius=(.29+.50*g)*(.38+.68*mass+.31*random())
     out.push(x,y,z,h,radius,6.283*random(),g,.58*row+.42*random())
   }
 }
 return out
}

// Each fan is a small volume of blades bent out from one root. The static
// blade geometry also enters the actual pad shadow map, including from above.
export function addTufts(T,parent,cells,uniforms,air){
 if(!cells.length)return
 const pos=[],edge=[]
 for(let i=0;i<7;i++){
   const yaw=i*2.4,u=Math.cos(yaw),v=Math.sin(yaw)
   const h=.72+.27*Math.cos(4.2*i),reach=1.43-.79*h
   const width=.18+.091*Math.sin(i*7.51)
   pos.push(.14*u+width*v,-.12,.14*v-width*u,
            .14*u-width*v,-.12,.14*v+width*u,reach*u,h,reach*v)
   edge.push(0,1,.57)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('margin',new T.Float32BufferAttribute(edge,1))
 const material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:`
   uniform vec3 localEye,sunlight;
   uniform float uSeconds;
   attribute float margin;
   varying vec3 pointW,field;
   void main(){
     vec3 root=instanceMatrix[3].xyz;
     vec3 d=mat3(instanceMatrix)*position;
     float fade=1.-smoothstep(322.,605.,length(root-localEye));
     float tip=max(position.y,0.);
     float wind=sin(dot(root.xz,vec2(.46,.21))+2.27*uSeconds);
     vec2 bend=vec2(-.061+.039*wind,.023)*tip;
     pointW=root+vec3(d.x+bend.x,d.y,d.z+bend.y)*fade;
     vec3 n=normalize(vec3(d.x,.162+tip*.06,d.z));
     float sun=max(0.,dot(n,sunlight));
     field=vec3(instanceColor.r,tip,.18+.75*sun+.13*margin);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(pointW,1.);
   }`,fragmentShader:air+`
   uniform float uSeconds;
   void main(){
     vec3 ray=pointW-localEye;
     float dist=length(ray);
     float sun=illumination(pointW.xz,uSeconds);
     vec3 base=mix(vec3(.052,.076,.035),vec3(.224,.191,.088),field.x);
     vec3 beam=vec3(1.24,1.11,.91)*field.z*sun;
     vec3 leaf=base*(vec3(.402,.452,.462)+beam)*(.67+.74*field.y);
     gl_FragColor=vec4(haze(leaf,ray/dist,dist),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`})
 const tuft=new T.InstancedMesh(geo,material,cells.length/8)
 const m=new T.Matrix4(),dir=new T.Vector3(),color=new T.Color()
 for(let i=0;i<cells.length;i+=8){
   const r=cells[i+4]
   m.makeRotationY(cells[i+5]).scale(dir.set(r,cells[i+3],r))
   tuft.setMatrixAt(i/8,m.setPosition(cells[i],cells[i+1],cells[i+2]))
   tuft.setColorAt(i/8,color.setRGB(Math.min(1,.69-.64*cells[i+6]+.39*cells[i+7]),0,0))
 }
 tuft.name='Salt grass / short cover'
 tuft.castShadow=true
 tuft.computeBoundingSphere()
 tuft.boundingSphere.radius+=.2
 parent.add(tuft)
 return eye=>{
   tuft.visible=globalThis.spaceuVisuals?.profile!=='low'&&eye.lengthSq()<860*860
 }
}

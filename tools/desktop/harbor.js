// The buildings are simplified roof tiers from South Texas first returns,
// not a list of addresses. Heights here are NAVD88 metres, before curvature.
import {sunlight} from './geography.js'
const c=Math.cos(.078),s=Math.sin(.078)
const datum=(x,z)=>-2.45-(x*x+z*z)/12742000
export function structures(bytes){
 const a=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2)
 const n=a[0],m=a[1]
 if(n<2||m<1||2+3*n+6*m!==a.length)throw Error('Invalid coastal skyline')
 let i=2
 const bridge=Array.from({length:n},()=>[a[i++],a[i++],a[i++]*.1])
 const roofs=Array.from({length:m},()=>[a[i++],a[i++],a[i++]*.1,a[i++]*.1,a[i++]*.001,a[i++]*.1])
 return {bridge,roofs}
}

// The pad shadow camera covers a few hundred metres. Project the more
// distant skyline separately at the two local solar epochs. Each colour
// channel stores a visibility mask, not a light baked into the albedo.
export function castHarbor(T,{roofs,bridge}){
 const canvas=document.createElement('canvas')
 canvas.width=2304;canvas.height=1536
 const ctx=canvas.getContext('2d',{alpha:false})
 ctx.setTransform(.25,0,0,.25,1920,3200)
 ctx.globalCompositeOperation='lighter'
 for(const epoch of [0,80947]){
   const [x,y,z]=sunlight(epoch)
   const dx=-(c*x+s*z)/y,dz=-(c*z-s*x)/y
   ctx.fillStyle=ctx.strokeStyle=epoch?'#00ff00':'#ff0000'
   ctx.lineWidth=23
   ctx.beginPath()
   for(const [e,q,h] of bridge)ctx.lineTo(e+dx*h,q+dz*h)
   ctx.stroke()
   for(const [e,q,w,d,angle,top] of roofs){
     const a=Math.cos(angle),b=Math.sin(angle)
     const height=Math.max(1,top-1.7)
     const across=(dx*a+dz*b)*height,along=(-dx*b+dz*a)*height
     // Six corners of the swept rectangle in the roof frame.
     const xx=Math.sign(across)*w*.5,zz=Math.sign(along)*d*.5
     ctx.beginPath()
     for(const [u,v] of [[-xx,-zz],[xx,-zz],[xx+across,-zz+along],[xx+across,zz+along],[-xx+across,zz+along],[-xx,zz]])
       ctx.lineTo(e+u*a-v*b,q+u*b+v*a)
     ctx.closePath();ctx.fill()
   }
 }
 const map=new T.CanvasTexture(canvas)
 map.flipY=false
 return map
}

const vertexShader=`
 varying vec3 field,pointW,face;
 varying vec2 windowGrid;
 varying float tower;
 void main(){
   vec4 p=instanceMatrix*vec4(position,1.);
   pointW=p.xyz;
   face=normalize(mat3(instanceMatrix)*normal);
   vec3 extent=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   windowGrid=vec2(dot(position.xz,extent.xz),position.y*extent.y);
   tower=smoothstep(9.,25.,extent.y);
   field=instanceColor;
   gl_Position=projectionMatrix*modelViewMatrix*p;
 }`

export function addHarbor(T,parent,harbor,uniforms,air){
 const {roofs,bridge}=harbor
 const blocks=[],dummy=new T.Object3D()
 function box(e,q,h,w,d,base,yaw,color,tilt=0){
   dummy.position.set(c*e-s*q,datum(e,q)+.5*(h+base),s*e+c*q)
   dummy.rotation.set(0,-yaw-.078,tilt,'YXZ')
   dummy.scale.set(w,h-base,d);dummy.updateMatrix()
   blocks.push([dummy.matrix.clone(),new T.Color(color)])
 }
 const palette=[0x909391,0xc1bdb2,0x807872,0x90827a,0xa5a399,0xafa393,0x898787]
 for(const [e,q,w,d,yaw,top] of roofs){
   const col=top>19?0xdedbd0:palette[Math.abs(e+q*3)%palette.length]
   box(e,q,top,w,d,-1.4,yaw,col)
   if(top>23)box(e,q,top+1.65,.43*w,.56*d,top-.15,yaw,0x989697)
 }
 for(let k=1;k<bridge.length;k++){
   const [e0,q0,h0]=bridge[k-1],[e1,q1,h1]=bridge[k]
   const yaw=Math.atan2(q1-q0,e1-e0)
   const len=Math.hypot(q1-q0,e1-e0),h=.5*(h1+h0)
   box(.5*(e0+e1),.5*(q0+q1),h,len+1.25,22.8,h-1.65,yaw,0xaeadac,Math.atan2(h1-h0,len))
   if(h1>4.7){
     for(const sign of [-1,1])
       box(e1-sign*6*Math.sin(yaw),q1+sign*6*Math.cos(yaw),h1-.8,1.9,2.25,-2,yaw,0x888986)
   }
 }
 // Rock arms bounding the pass. Centre lines traced from the NAIP survey.
 for(const [e0,q0,e1,q1] of [[252,-7825,1219,-7863],[400,-7437,1241,-7494]]){
   const yaw=Math.atan2(q1-q0,e1-e0)
   for(let i=0;i<54;i++){
     const f=(i+.5)/54,drift=Math.sin(331.71*i)
     box(e0+(e1-e0)*f,q0+(q1-q0)*f+drift,1.75+.53*drift,20,12.8+2*drift,-3,yaw,0x565958)
   }
 }
 const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:air+`
   varying vec3 face;
   varying vec2 windowGrid;
   varying float tower;
   uniform float uSeconds;
   void main(){
     vec3 ray=pointW-localEye;
     float dist=length(ray);
     vec3 n=normalize(face);
     float exposure=illumination(pointW.xz,uSeconds);
     vec3 paint=field;
     vec2 grid=windowGrid/vec2(3.2,3.14);
     float band=smoothstep(.27,.36,abs(fract(grid.y)-.5));
     band=mix(band,.36,smoothstep(.24,.87,fwidth(grid.y)));
     paint*=mix(1.,.42+.58*band,tower*(1.-n.y*n.y));
     vec3 value=paint*(vec3(.31,.36,.41)+vec3(1.12,1.08,1.)*max(0.,dot(n,sunlight))*exposure);
     gl_FragColor=vec4(haze(value,ray/dist,dist),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`})
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,blocks.length)
 blocks.forEach(([m,col],k)=>{mesh.setMatrixAt(k,m);mesh.setColorAt(k,col)})
 mesh.name='Brazos Santiago Pass / Port Isabel / South Padre Island'
 mesh.renderOrder=2
 parent.add(mesh)
}

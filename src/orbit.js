import * as T from 'three'
import {payload,distanceAt} from './starlink.js'
import {clip} from './flight.js'
const pi=Math.PI,tau=2*pi
const V=(...a)=>new T.Vector3(...a)
const ease=x=>clip(x)**2*(3-2*clip(x))
const mix=(a,b,x)=>a+(b-a)*x
function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
function texture(){
  // Seamless, mip-filtered fractal noise. R and G are independent paths.
  // B tracks small scale erosion; A stores unfiltered values for stars.
  const N=512,arr=new Uint8Array(4*N*N),rand=rng(41222)
  const add=(freq,amp,channel)=>{
    const basis=Float32Array.from({length:freq*freq},()=>rand())
    const a=Float32Array.from({length:N},(_,i)=>ease((i*freq/N)%1))
    for(let y=0,j=0;y<N;y++){
      const v=Math.floor(y*freq/N),lo=v*freq,hi=((v+1)%freq)*freq
      for(let x=0;x<N;x++,j++){
        const u=Math.floor(x*freq/N),r=(u+1)%freq
        arr[4*j+channel]+=amp*mix(mix(basis[lo+u],basis[lo+r],a[x]),mix(basis[hi+u],basis[hi+r],a[x]),a[y])
      }
    }
  }
  for(let j=0;j<2;j++)[118,65,38,20,11].forEach((amp,i)=>add(16<<i,amp,j))
  add(64,142,2);add(128,67,2);add(256,46,2);add(512,255,3)
  const map=new T.DataTexture(arr,N,N)
  map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=map.needsUpdate=true
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter;map.anisotropy=4
  return map
}

const lib=`
uniform sampler2D turbulence;
uniform float clockT;
vec4 noise4(vec2 p){return texture2D(turbulence,p);}
float sq(float v){return v*v;}
float limit(float v){return clamp(v,0.,1.);}
mat2 skew=mat2(.809,.588,-.588,.809);
// Common cloud erosion at low and high altitude. Partial derivatives
// supply a directional slope without marching a second sun ray.
vec3 bank(vec2 p,float coverage){
   vec4 wind=noise4(p*.155);
   vec2 q=p+.24*wind.rg;
   vec4 a=noise4(q);
   vec4 b=noise4(skew*(p*3.71+a.rg*.18));
   vec4 c=noise4(p*12.63+.14*b.rg);
   float v=.43*wind.g+.28*a.r+.17*b.r+.086*c.b+.034*c.a;
   float cover=smoothstep(.42,.57,v+coverage);
   float lit=.78+.39*(a.b+b.b-1.)+.27*(c.g-.5)+.15*wind.x;
   return vec3(cover,lit,smoothstep(.38,.56,v+coverage));
}
`

const orbitalSky=lib+`
uniform float alt,drift,daylight;/*@desktop*/${globalThis.spaceuVisuals?`
uniform sampler2D earthAlbedo;
uniform mat3 earthFrame;`:''}/*@end*/
varying vec3 ray;
const float R=6371.;
float star(vec2 p){
  vec2 id=floor(p),g=fract(p);
  vec4 n=textureLod(turbulence,(id+.5)/512.,0.);
  vec2 delta=g-(.12+.76*n.rg);
  return smoothstep(.986,.999,n.a)*exp(-dot(delta,delta)*mix(229.,30.,n.b))*(.17+pow(n.b,4.)*4.);
}
void main(){
   vec3 dir=normalize(ray);
   vec3 sun=normalize(vec3(mix(-.28,.405,daylight),-.104,-.922));
   float mu=max(0.,dot(dir,sun));
   float root=alt*(2.*R+alt);
   float rim=-sqrt(root)/(R+alt),offset=dir.y-rim;
   // Distances are kilometres, relative to a moving subvehicle point.
   float H=max((R+alt)*sqrt(max(0.,1.-sq(min(0.,dir.y))))-R,0.);
   float outside=smoothstep(-.0013,.0013,offset);
   vec3 blue=vec3(.044,.305,.885);
   vec3 col=vec3(.00036,.00063,.0023);
   vec2 stars=dir.xy/max(.07,abs(dir.z));
   col+=(star(stars*114.)+.34*star(skew*stars*183.))*vec3(.72,.822,1.)*smoothstep(.038,.152,offset)*smoothstep(38.,100.,alt);
   vec3 edge=vec3(.53,.72,1.);
   float horizon=exp(-abs(offset)*mix(21.,55.,smoothstep(20.,150.,alt)));
   col+=blue*exp(-H*.093)*.83+vec3(.157,.461,.77)*exp(-H*.256);
   float dawn=pow(mu,42.)*(1.-daylight);
   col+=vec3(.91,.392,.156)*pow(mu,29.)*exp(-H*.091);
   col+=vec3(1.,.718,.422)*pow(mu,171.)*pow(horizon,.55);
   col+=vec3(.066,.177,.385)*exp(-alt*.065)*(.65+.7*mu);
   if(offset<.002){
     float dv=-(R+alt)*dir.y;
     float dist=root/(dv+sqrt(max(0.,dv*dv-root)));
     vec2 km=dir.xz*dist+vec2(drift,-drift*.157)+vec2(3920.,-1094.);
     vec2 q=km/1136.;
     vec4 mainWind=noise4(q*.15);
     q+=.117*mainWind.rg;
     vec4 channel=noise4(q*.455);
     vec4 hill=noise4(q*2.13+channel.rg*.16);
     vec4 tiny=noise4(skew*q*9.26+hill.rg*.29);
     // Broad ridges, shallow shelves, sediment and intermittent sea ice.
     float terrain=.46*mainWind.r+.31*channel.g+.141*hill.g+.062*tiny.r+.027*tiny.b;
     float water=1.-smoothstep(.517,.526,terrain);
     vec3 sea=mix(vec3(.007,.038,.108),vec3(.027,.194,.201),smoothstep(.473,.526,terrain));
     sea*=.812+.328*channel.x+.183*(hill.g-.5);
     vec3 land=mix(vec3(.044,.095,.051),vec3(.246,.177,.102),smoothstep(.394,.65,hill.x+.58*channel.b-.259));
     land*=.79+.56*hill.b+.65*(tiny.b-.5);
     land+=vec3(.23,.18,.077)*exp(-abs(.526-terrain)*382.);
     vec2 pp=km/626.;
     float weather=mainWind.g*.052-.035-.055*smoothstep(105.,188.,alt);
     weather-=.08*(1.-daylight)+.056*daylight*(1.-smoothstep(66.,112.,alt));
/*@desktop*/${globalThis.spaceuVisuals?`
     weather-=.115*(1.-smoothstep(4.,32.,alt));
     `:''}/*@end*/     vec3 sky=bank(pp,.004+weather);
     vec3 shade=bank(pp+vec2(-.004,.005),.011+weather);
     vec3 ground=mix(land,sea,water);
     vec3 surfaceNormal=normalize(vec3(dist*dir.x,R+alt+dist*dir.y,dist*dir.z));
/*@desktop*/${globalThis.spaceuVisuals?`
     // Project the Earth intersection onto NASA's geographic grid. The
     // moving cloud field stays separate from the underlying shoreline.
     vec3 ecef=normalize(earthFrame*surfaceNormal);
     vec2 geo=vec2(.5+atan(ecef.y,ecef.x)/6.28318530718,.5+asin(clamp(ecef.z,-1.,1.))/3.14159265359);
     vec3 atlas=textureLod(earthAlbedo,geo,0.).rgb;
     water=smoothstep(.001,.012,atlas.b-atlas.r);
     vec3 coastColor=mix(atlas*1.46,vec3(.004,.027,.059)+atlas*vec3(.21,.31,.29),water);
     ground=coastColor*(.73+.47*hill.g+.34*(tiny.b-.5));
     `:''}/*@end*/     float glint=max(0.,dot(reflect(dir,surfaceNormal),sun));
     ground+=vec3(.892,.676,.432)*water*(.32*pow(glint,68.)+1.7*pow(glint,405.))*(.63+.76*tiny.r);
     ground*=1.-.68*shade.z;
     float ridge=clamp((sky.x-shade.x)*3.7,-.57,.63);
     vec3 cloud=mix(vec3(.282,.409,.61),vec3(1.04,1.05,1.09),limit(.53+ridge+.85*(sky.y-.72)));
/*@desktop*/${globalThis.spaceuVisuals?`
     // Resolve high cirrus above the main deck, with a separate sunward rim.
     vec3 lee=bank(pp+vec2(.012,-.009),weather-.005);
     float breakup=noise4(pp*37.+vec2(.083,.37)).g-.46;
     float facingCloud=smoothstep(.08,.74,sky.x-lee.x+.21*breakup);
     cloud=mix(cloud*vec3(.65,.76,1.03),vec3(2.26,2.04,1.82),facingCloud);
     ground*=mix(vec3(.52,.71,.95),vec3(.98,1.15,1.08),smoothstep(.13,.9,hill.r));
     ground+=vec3(.72,.87,1.12)*pow(glint,187.)*water*(.63+breakup);
     cloud+=vec3(.29,.42,.51)*breakup;
     `:''}/*@end*/     vec3 sphere=mix(ground,cloud*sky.y,sky.x*.94);
     float depth=min(1.,pow(1.-limit(-offset*1.26),4.));
     vec3 tint=mix(vec3(.073,.203,.362),vec3(.291,.564,.913),depth);
     sphere=mix(sphere,tint,.118+.72*depth);
     sphere=mix(sphere,edge,horizon*.78);
     sphere+=vec3(1.,.592,.271)*(.32*dawn+.92*pow(mu,152.))*horizon;
     col=mix(sphere,col,outside);
   }
/*@desktop*/${globalThis.spaceuVisuals?`
   col+=vec3(.075,.422,1.18)*exp(-abs(offset)*136.)*smoothstep(50.,165.,alt);
   col+=vec3(1.8,.572,.168)*pow(mu,16.)*exp(-abs(offset)*315.);
   `:''}/*@end*/   vec3 sunset=vec3(.49,.087,.029)*exp(-abs(offset)*17.);
   col=mix(col*vec3(.638,.438,.468)+sunset,col,daylight);
   float ds=length(dir-sun);
   col+=vec3(1.,.818,.571)*(.27*exp(-11.*ds)+2.9*exp(-71.*ds)+35.*(1.-smoothstep(.006,.007,ds)))*outside;
   col+=vec3(1.,.467,.271)*exp(-1120.*abs(offset))*pow(mu,21.);
   gl_FragColor=vec4(max(vec3(0.),col),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
}
`
function clouds(map,clock){
   // Render cloud banks below or around a climbing / descending vehicle.
   const root=new T.Group()
   for(let j=0;j<3;j++){
     const h=[941,1258,2151][j]
     const cloud=new T.Mesh(new T.PlaneGeometry(18200,18200,1,1).rotateX(-pi/2),new T.ShaderMaterial({
       transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
       uniforms:{turbulence:{value:map},clockT:clock,h:{value:h}},
       vertexShader:`varying vec3 p;void main(){p=position+vec3(modelMatrix[3]);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
       fragmentShader:lib+`
         varying vec3 p;
         uniform float h;
         void main(){
           vec2 uv=(p.xz-vec2(8.,-2.)*clockT+vec2(h*.42,-h*.3))/8300.;
           vec3 air=bank(uv,.003+(h>1800.?-.04:-.028));
           vec3 shade=bank(uv+vec2(-.002,.003),-.013);
           float luminous=clamp((air.x-shade.x)*1.9+.54,.0,1.);
           vec3 top=mix(vec3(.382,.496,.651),vec3(1.257,1.24,1.21),luminous)*air.y;
           float below=smoothstep(h-32.,h+37.,cameraPosition.y);
           top*=mix(.57,1.,below);
           float dist=length(cameraPosition-p);
           float fade=mix(.12,1.,below)*smoothstep(22.,136.,dist)*(1.-smoothstep(5450.,8900.,length(p.xz)));
           // Resolve the foreground veil smoothly when crossing a layer.
           fade*=mix(.55,1.,smoothstep(54.,250.,abs(h-cameraPosition.y)));
           fade*=mix(.56,1.,smoothstep(59.,231.,dist));
           gl_FragColor=vec4(top,fade*air.x*.74);
           #include <tonemapping_fragment>
           #include <colorspace_fragment>
         }`
     }))
     cloud.position.y=h;cloud.renderOrder=-3+j;root.add(cloud)
   }
   return root
}


// The ceramic belly faces local +Z. An asymmetric bow shock rises off that
// surface, expands around the flank and separates into turbulent streamers.
function reentry(ship,map,clock){
  const heat={value:0}
  const cloak=new T.Group()
  const grid=new T.PlaneGeometry(1,1,68,103)
  for(let j=0;j<2;j++){
    const uniforms={clockT:clock,heat,turbulence:{value:map},outer:{value:j}}
    const layer=new T.Mesh(grid,new T.ShaderMaterial({uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,
       blending:T.AdditiveBlending,forceSinglePass:true,
       vertexShader:lib+`
       uniform float outer,heat;
       varying vec2 coord;
       varying float edgeGlow;
       void main(){
          float a=(uv.x-.5)*4.82;
          float k=uv.y;
          float z=k*109.;
          float turbulenceA=textureLod(turbulence,vec2(.043*a+.12,.461*k-clockT*.435),0.).r;
          float body=sqrt(smoothstep(-.81,14.9,z));
          float lift=smoothstep(9.,103.,z);
          float r=body*(5.69+1.23*outer)+.015*z+lift*(10.+10.*outer);
          r+=.63*(turbulenceA-.48)*(1.+lift*17.);
          r*=1.+.061*sin(a*5.+z*.13-clockT*4.)*lift;
          vec3 v=vec3(r*sin(a),54.15+1.25*outer-z,r*cos(a)+body*(.58-5.*lift));
          vec4 pos=modelViewMatrix*vec4(v,1.);
          vec3 N=normalMatrix*normalize(vec3(sin(a),.53*(1.-body),cos(a)));
          edgeGlow=1.-abs(dot(normalize(N),normalize(-pos.xyz)));
          coord=vec2(a,k);
          gl_Position=projectionMatrix*pos;
       }`,
       fragmentShader:lib+`
       varying vec2 coord;
       varying float edgeGlow;
       uniform float heat,outer;
       void main(){
         float a=coord.x,k=coord.y;
         vec2 flame=vec2(a*.088,k*.157-clockT*.093);
         vec4 gas=noise4(flame);
         vec4 fil=noise4(vec2(a*.455,k*.58-clockT*.489)+.043*gas.gb);
         float n=gas.g*.47+fil.b*.22+fil.r*.31;
         float escape=1.-smoothstep(.26,.97,k);
         float hot=pow(limit(edgeGlow),3.)+.586*exp(-9.75*k)+.13;
         hot*=limit(.78+2.24*(n-.49))*escape;
         float cover=(1.-smoothstep(1.33,2.36,abs(a)-n*.14))*heat;
         vec3 color=mix(vec3(1.,.066,.009),vec3(1.,.409,.021),smoothstep(.19,.756,hot+.236*n));
         color+=vec3(.74,.936,.69)*smoothstep(.61,1.08,hot)*heat;
         color=mix(color,vec3(.55,.058,.153),outer*.58);
         gl_FragColor=vec4(color*(1.9-.84*outer),hot*cover);
       }`}))
    layer.name='Wake / ionised flow '+j
    layer.frustumCulled=false;layer.renderOrder=13+j
    cloak.add(layer)
  }
  const light=new T.PointLight(0xff4c0a,0,67)
  light.position.set(2,49,10);cloak.add(light)
  // Bright ablative fragments follow the local flow, not the camera.
  const rnd=rng(1708),pos=new Float32Array(394*6),colors=new Float32Array(pos.length)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('color',new T.BufferAttribute(colors,3))
  const trails=new T.LineSegments(geo,new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
  const seeds=Array.from({length:394},()=>[rnd(),rnd()*3.92-1.96,rnd(),rnd(),rnd()])
  trails.frustumCulled=false;trails.renderOrder=15
  cloak.add(trails);ship.add(cloak)
  return v=>{
    cloak.visible=v>.01
    light.intensity=314*v
    heat.value=v
    if(!cloak.visible)return
    const t=clock.value
    for(let i=0;i<seeds.length;i++){
      const [p,a,s,q,d]=seeds[i],k=i*6
      const u=(p+t*(3.16+1.08*q))%1
      const spread=6.32+(3.+d*11.)*u
      pos[k]=spread*Math.sin(a);pos[k+1]=46.-97.*u-23*s;pos[k+2]=spread*Math.cos(a)-6*u*u
      pos[k+3]=pos[k]*1.069;pos[k+4]=pos[k+1]-1.4-q*8.;pos[k+5]=pos[k+2]-.64*u
      const w=v*Math.sin(pi*u)*(q>.64?.88:.23)
      colors[k]=w;colors[k+1]=w*(.24+.69*d);colors[k+2]=w*.27
    }
    geo.attributes.position.needsUpdate=geo.attributes.color.needsUpdate=true
  }
}

// Frost and condensate leave the interstage as a short pulse. Derive all
// positions from time since separation so that a replay follows the same path.
function makeFrost(root){
 const rand=rng(276),n=3440,xyz=new Float32Array(3*n),v=new Float32Array(4*n)
 for(let i=0;i<n;i++){
   const a=tau*rand(),x=Math.cos(a),z=Math.sin(a),speed=1.4+rand()**2*21
   xyz.set([4.64*x,4.8+rand()*1.2,4.64*z],3*i)
   v.set([x*speed+(rand()-.5)*2,rand()*45-14,z*speed+(rand()-.5)*2,rand()],4*i)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(xyz,3))
 geo.setAttribute('emission',new T.BufferAttribute(v,4))
 const age={value:0},scale={value:1}
 const cloud=new T.Points(geo,new T.ShaderMaterial({
  transparent:true,depthWrite:false,toneMapped:false,uniforms:{age,scale},
  vertexShader:`attribute vec4 emission;
    uniform float age,scale; varying float alpha;
    void main(){
     float t=age-.22*emission.w;
     vec3 p=position+emission.xyz*max(0.,t);
     vec4 eye=modelViewMatrix*vec4(p,1.);
     float glint=pow(abs(sin(5.*t+831.*emission.w)),6.);
     float k=scale*(.027+.063*emission.w)/max(1.,-eye.z);
     gl_PointSize=clamp(k,1.,4.);
     alpha=(.42+.56*glint)*clamp(k,0.,1.)*smoothstep(.0,.18,t)*(1.-smoothstep(2.65,4.85,t));
     gl_Position=projectionMatrix*eye;
    }`,
  fragmentShader:`varying float alpha;
    void main(){
     float f=1.-smoothstep(.23,.51,length(gl_PointCoord-.5));
     gl_FragColor=vec4(.84,.93,1.,alpha*f);
    }`
 }))
 cloud.name='Ice shed at hot staging';cloud.frustumCulled=false;cloud.renderOrder=8;root.add(cloud)
 return t=>{cloud.visible=t>0&&t<4.98;age.value=t;scale.value=Math.min(1700,innerHeight*(devicePixelRatio||1))}
}

// Keep the coordinate origin on the flight vehicle at high altitude, so
// 4 cm hardware remains stable even when the planet is thousands of km away.
export function makeOrbit(scene,rocket,booster,ship,sun,fill,sunDir,terrain/*@desktop*/,planet/*@end*/){
  const map=texture(),clock={value:0}
  const nearClouds=clouds(map,clock)
  nearClouds.visible=false;scene.add(nearClouds)
  const atmosphere=scene.getObjectByName('Aerial perspective')
  const fog=scene.fog
  const warm=atmosphere.material.uniforms.horizonAir.value.clone()
  const cold=new T.Color(.169,.364,.617)

  const alt={value:75},drift={value:0},daylight={value:0}
  const globe=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    uniforms:{turbulence:{value:map},clockT:clock,alt,drift,daylight/*@desktop*/,
      earthAlbedo:{value:planet},earthFrame:{value:new T.Matrix3()}/*@end*/},
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
        gl_Position=p.xyww;
      }`, fragmentShader:orbitalSky
  }))
  globe.name='Orbital earth and limb';globe.renderOrder=9999
  globe.frustumCulled=false;globe.visible=false;scene.add(globe)
  const shield=reentry(ship,map,clock),deploy=payload(ship),shed=makeFrost(rocket)
  const body=V(),travel=V(),up=V(0,1,0)
  const orbitalSun=V(.565,.395,-.708).normalize()
  function tune(stage,s,time,post){
     const remote=stage===2||stage===3||stage===5||stage===6
     clock.value=time+post
     alt.value=Math.max(.6,s.h*.001)
     drift.value=stage===5?time*7.717+296:stage===6?691+time*5.86:stage===2?time*1.86:26+time*1.72
     daylight.value=stage===6?0:1
     for(const site of terrain)site.visible=!remote
     atmosphere.visible=!remote;globe.visible=remote
     fog.density=remote?0:stage===7?.000164:.000276
     const haze=stage===7?ease((s.h-725)/4850):stage===1?.47*ease((s.h-480)/921):0
     atmosphere.material.uniforms.horizonAir.value.copy(warm).lerp(cold,haze)
     scene.environmentIntensity=remote?.457:.86
     nearClouds.visible=stage===7||stage===1
     sun.intensity=remote?6.432:4.86;fill.intensity=remote?1.07:.79
     sun.castShadow=!remote
     sun.target.position.set(0,remote?0:73,0)
     sun.position.copy(sun.target.position).addScaledVector(remote?orbitalSun:sunDir,450)
     sun.color.setHex(stage===2?0xe1ecff:remote?0xfff4d7:0xffd7a4)
/*@desktop*/     if(globalThis.spaceuVisuals){
       if(remote)globe.material.uniforms.earthFrame.value.fromArray(globalThis.spaceuVisuals.track(stage,drift.value))
       sun.intensity=remote?6.69:4.92
       if(!remote)sun.color.setHex(0xfff0d9)
       fill.intensity=remote?.82:.76
       scene.environmentIntensity=remote?.42:.96
       fog.density=remote?0:stage===7?.00012:.0002
     }
/*@end*/     const dt=s.eventT>=0&&s.eventT!=null?Math.max(0,s.t+post-s.eventT):-1
     const heat=stage===6?clip((s.heat||0)*1.32+.32*ease((85-alt.value)/17))*(.125+.875*ease((alt.value-11.6)/9.7)):0
     shield(heat)
     shed(stage===2?dt:-1)
     deploy(stage===5,dt)
     booster.position.set(0,0,0);booster.rotation.set(0,stage===2?pi:0,0)
     // The ascent camera reverses the local frame. Keep both stages
     // clocked together until separation (no relative half-turn).
     ship.rotation.y=stage>=2?pi/2:-pi/2
     ship.position.set(0,0,0)
     return remote
  }
  function flight(stage,s,view,time,post,cam,aim,pos,ar){
    const close=stage===1,fall=stage===7,flip=stage===3
    const solo=stage>=5
    const roll=s.az||0
    const upset=s.done==='spin'?s.omega*post:s.done==='heat'?.476*post*post:s.done==='tower'?.25*post*post:0
    const angle=(s.rot||0)+(close?s.ax||0:0)+upset
    const t=s.t+post
    const detail=view===1,overhead=view===2
    const dt=s.eventT>=0&&s.eventT!=null?Math.max(0,t-s.eventT):-1
    const e=Math.max(0,dt)
    const offset=stage===2?Math.min(32,e*(e+1.36)*4.68)+Math.max(0,e-2)*8.5:0
    const shake=close&&s.lit?.14*Math.exp(-s.h*.024):0
    if(stage===6)rocket.rotation.set(0,roll,-angle,'ZXY')
    else rocket.rotation.set(roll,0,-angle,'ZXY')
    if(s.done==='heat'&&post>.43)rocket.visible=false
    booster.visible=!solo
    ship.visible=!flip
    ship.position.y=solo?-25.51:5.5+offset
    booster.position.y=-offset*.4
    booster.rotation.z=-.097*offset/27
    rocket.position.set(close||fall?s.x:0,close?80.6+s.h:fall?s.h+89.:0,close||fall?s.z:0)
    if(flip)booster.rotation.y=.641
    if(flip)rocket.position.copy(up).applyQuaternion(rocket.quaternion).multiplyScalar(30)
    ship.userData.setFlaps(fall?1.25*s.ax:stage===6?.125*Math.sin(t*1.32)+.38*(angle-pi*.5):0,roll*.64,stage===5?.71:0)
    // The grid fins stay extended. Ascent and vacuum attitude changes
    // use engine control and RCS, so do not animate a spurious folding cycle.
    booster.userData.setFins(0,0)
    body.copy(rocket.position)
    if(flip)body.set(0,0,0)
    if(close){
      body.y-=5
      if(s.done==='tower')rocket.position.y-=post*post*7.1
    }
    if(close||fall){
      // Allow visible tracking lag rather than pinning the vehicle to the guide.
      const lag=fall?(ar<.94?.03:.075):.58
      body.x*=1-lag
      body.z*=1-lag
    }
    aim.copy(body)
    if(stage===5&&dt>=0){
      // Tracking shots are expressed in the ship's frame, so a player who
      // releases at a slightly different pitch still sees the dispenser.
      const track=(x,y,z)=>V(x,y,z).applyQuaternion(ship.quaternion).add(ship.position).applyQuaternion(rocket.quaternion).add(rocket.position)
      const travel=distanceAt(e)
      const framing=Math.max(1,.98/ar)
      const macro=detail||!overhead&&e<4.35
      const stream=overhead||!detail&&e>=8.1
      cam.fov=39
      if(macro){
        const pull=ease(e/4.6)
        aim.copy(track(0,35.75,-5.52-3.5*pull))
        pos.copy(track(10.85+7*pull,43.95+5*pull,-13.7-5*pull))
        cam.up.set(0,1,0).applyQuaternion(rocket.quaternion)
      }else if(!stream){
        const q=ease((e-4.35)/3.75)
        aim.copy(track(0,33,-10-7*q))
        pos.copy(track(33+18*q,56+13*q,-31-23*q))
        cam.up.set(0,1,0).applyQuaternion(rocket.quaternion)
      }else{
        // Keep the dispenser and the leading spacecraft in frame. Shooting
        // down onto the array faces makes the stowed packs readable edge to edge.
        const lead=Math.max(35,travel)
        const lens=.62+.38*lead/230,portrait=ar<1.14
        // The inspection loop coasts for a moment after the door closes.
        // Pan with the cleared train so its leading edge stays on screen.
        const pan=portrait?0:Math.max(0,lead-245)*.29
        aim.copy(track(0,portrait?43:35,-lead*(portrait?.51:.61)-pan))
        pos.copy(track(64*lens,145*lens,-lead-22*lens))
        cam.up.set(0,1,0).applyQuaternion(rocket.quaternion)
        cam.fov=34
        pos.sub(aim).multiplyScalar(portrait?Math.max(1.9,.98/ar):Math.max(1.09,1.93/ar)).add(aim)
        return portrait?.38:-1.11
      }
      pos.sub(aim).multiplyScalar(framing).add(aim)
      return macro?-.13:-.17
    }
    if(stage===2)aim.addScaledVector(travel.copy(up).applyQuaternion(rocket.quaternion),offset*.33)
    let dist=close?279:stage===2?253:flip?143:stage===6?99:97
    let yaw=close?.43:stage===2?-.266:flip?.198:stage===5?-.382:stage===6?.321:-.368
    let pitch=close?.21+.489*ease(s.h/1140):stage===2?.199:flip?.314:stage===5?.337:stage===6?.235:1.3
    cam.fov=stage===6?48:close?38:43
    if(detail){
      yaw=close?-.57:fall?-.637:solo?-.827:.99
      pitch=close?.017:fall?.839:stage===6?-.095:.18
      if(stage===5){yaw=.01;pitch=.562}
      dist*=.923
      cam.fov+=4
    }else if(overhead){
      yaw=-.21
      pitch=close?1.173:stage===5?.91:1.239
      if(stage===5)yaw=-.556
      dist*=1.125
      cam.fov+=1
    }
    if(fall){
      // Look for the catch tower as the final cloud deck clears.
      if(detail)pitch+=.213*ease((s.h-4000)/5920)
      pitch=mix(pitch,1.398,ease((2550-s.h)/1870))
    }
/*@desktop*/    if(globalThis.spaceuVisuals&&close&&!detail&&!overhead){
      // Hold the horizon through tower clearance, then arc into the ascent.
      pitch=.117+.571*ease((s.h-45)/1190.)
      dist*=.962+.038*ease(s.h/800.)
    }
/*@end*/    if(close){yaw-=.13*ease(s.h/1331.)}
    yaw+=Math.sin(t*.147)*.039
    dist*=Math.max(!close&&ar<1.09?1.22:1,(close?.43:stage===2?1.01:fall?.968:.916)/ar)
    if(close)dist*=1+.26*ease((1.14-ar)/.49)
    pos.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(dist).add(aim)
    pos.x+=shake*Math.sin(t*81.473);pos.y+=shake*Math.cos(t*77.452)
    if(close&&pos.y<8)pos.y=8
    return overhead?0:stage===2?-.074:flip?.061:stage===5?-.134:stage===6?.107:fall?.048:0
  }
  return {tune,flight}
}


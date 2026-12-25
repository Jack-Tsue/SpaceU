import * as T from 'three'

// Periodic density, its two spatial derivatives and a finer distortion field.
// All three effects use the same mip chain. Keep the sim's random stream intact.
function turbulence(seed){
  const n=256, data=new Uint8Array(n*n*4)
  function sample(x,y,size){
    const mask=size-1, i=Math.floor(x), j=Math.floor(y)
    const a=i&mask,b=(i+1)&mask,c=(j&mask)*256,d=((j+1)&mask)*256
    let u=x-i,v=y-j
    u*=u*(3-2*u);v*=v*(3-2*v)
    return (seed[c+a]*(1-u)+seed[c+b]*u)*(1-v)+(seed[d+a]*(1-u)+seed[d+b]*u)*v
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=4*(i+j*n)
    let f=0
    for(let m=0;m<6;m++){
      const size=4<<m
      f+=(sample(i*size/n,j*size/n,size)-.5)*(.56**m)
    }
    data[k]=T.MathUtils.clamp(128+f*153,0,255)
    data[k+3]=sample(i/16+6.1,j/16+3.2,16)*255
  }
  for(let i=0;i<n*n;i++){
    const k=i*4
    const dx=data[4*((i&65280)|((i+1)&255))]-data[4*((i&65280)|((i-1)&255))]
    const dy=data[4*((i+256)&65535)]-data[4*((i-256)&65535)]
    data[k+1]=T.MathUtils.clamp(128+dx*4,0,255)
    data[k+2]=T.MathUtils.clamp(128+dy*4,0,255)
  }
  const tex=new T.DataTexture(data,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

const ribbon=`
  uniform float reach;
  varying vec2 st;
  #ifdef BUNDLE
    attribute vec4 outlet;
    varying float phase,weight;
  #endif
  void main(){
    float t=1.-uv.y;
    vec3 axis=normalize(modelViewMatrix[1].xyz);
    #ifdef BUNDLE
      vec3 source=outlet.xyz;
      phase=dot(source.xz,vec2(.528,1.481));
      float width=.93+t*.93;
      float len=reach*(.235+.038*sin(phase*43.));
      source.xz*=1.+.275*t;
    #else
      vec3 source=vec3(0.,-65.97,0.);
      float width=7.4+t*20.;
      float len=reach;
    #endif
    vec3 origin=(modelViewMatrix*vec4(source,1.)).xyz;
    vec3 side=cross(origin,axis);
    side=dot(side,side)>.0001?normalize(side):normalize(modelViewMatrix[0].xyz);
    #ifdef BUNDLE
      // Foreshorten the back row, so the projected ring does not clip to white.
      float facing=dot(-normalize(origin),mat3(modelViewMatrix)*vec3(source.x,0.,source.z));
      weight=.095+.865*smoothstep(1.5,3.6,facing);
    #endif
    st=vec2(position.x*2.*width,t);
    gl_Position=projectionMatrix*vec4(origin-axis*t*len+side*st.x,1.);
  }`

const fuel=`
  uniform sampler2D curls;
  uniform float clock,thrust;
  varying vec2 st;
  varying float phase,weight;
  void main(){
    float t=st.y, x=st.x;
    float eddy=texture2D(curls,vec2(x*.21+phase,t*.84-clock*1.56)).r-.5;
    float cell=cos(40.*t-6.*t*t+phase*.32);
    float radius=.35+.068*cell+.42*t;
    float d=(x+eddy*(.08+.63*t))/radius;
    float shock=exp(-d*d*2.2)*(.89-.34*cell);
    vec3 core=mix(vec3(.88,1.08,1.94),vec3(2.04,1.74,1.32),smoothstep(.01,.24,t));
    vec3 color=core*shock+vec3(.37,.26,.22)*exp(-d*d*.76);
    gl_FragColor=vec4(color,weight*thrust*(1.-smoothstep(.19,.98,t))*(1.+eddy*.52));
  }`

const plume=`
  uniform sampler2D curls;
  uniform float clock,thrust;
  varying vec2 st;
  void main(){
    float t=st.y, x=st.x;
    vec2 q=vec2(x*.052,t*2.8-clock*1.05);
    vec4 shear=texture2D(curls,q);
    vec4 detail=texture2D(curls,vec2(q.x*2.74+.086*shear.a,t*5.1-clock*2.1));
    float f=(shear.r-.5)*1.46+(detail.r-.5)*.64+(detail.a-.5)*.19;
    float wave=cos(t*(116.-59.*t)+f*1.36);
    float radius=3.87+t*9.4+(.19+.27*t)*wave;
    float d=abs(x+f*(.2+4.5*t))/radius;
    float r=d-f*(.038+.64*t);
    float bright=exp(-r*r*2.);
    float lobe=.53+.47*cos(x*3.7+f*3.1);
    float mixGas=smoothstep(.003,.063,t+.014*f);
    vec3 inner=mix(vec3(.44,.59,1.42),vec3(3.32,1.88,.79),mixGas);
    inner+=vec3(1.32,1.37,1.29)*bright*(1.23+.38*wave+.81*f+.65*lobe);
    vec3 edge=mix(vec3(.42,.37,.84),vec3(2.92,.63,.075),mixGas);
    vec3 color=mix(inner,edge,smoothstep(.49,1.05,r))*(.91+.61*f+.14*lobe);
    float body=(1.-smoothstep(.73,1.38,r))*(1.-smoothstep(.23,1.,t-f*.39));
    float halo=exp(-r*r*.94)*(.15+.34*t);
    float alpha=min(.99,body+halo)*smoothstep(0.,.038,t)*(1.-smoothstep(.76,1.,t));
    gl_FragColor=vec4(color,thrust*alpha);
  }`

// Vent flow hugs the cold tank wall before shearing away. The envelope
// follows the stack through pitch; vapour travels down it in local metres.
const chillVertex=`
  attribute vec4 vent;
  uniform float clock,speed;
  varying vec3 stream;
  void main(){
    float side=uv.x*2.-1.;
    float t=1.-uv.y;
    float flow=clock*(1.9+speed*.6)+vent.x*21.;
    float separation=pow(t,1.61);
    float r=4.56+separation*(1.1+.72*vent.w+.47*sin(flow-13.*t));
    float spread=.097+.36*t+.07*vent.w;
    float a=vent.x+side*spread+.087*t*sin(7.*t-flow);
    vec3 p=vec3(sin(a)*r,vent.y-t*vent.z,cos(a)*r);
    p.x+=separation*(1.05+.52*sin(flow-6.*t));
    stream=vec3(side,t,vent.w);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`

const chillFragment=`
  uniform sampler2D curls;
  uniform float clock,speed,humidity;
  varying vec3 stream;
  void main(){
    float x=stream.x,t=stream.y,id=stream.z;
    float drift=clock*(.21+.08*id+.292*speed);
    vec2 st=vec2(id*4.3+x*.24,t*.97-drift);
    vec4 a=texture2D(curls,st);
    vec4 b=texture2D(curls,st*2.69+.192*a.gb-vec2(.016*clock,drift*.32));
    vec4 c=texture2D(curls,st*7.1+.32*b.ar);
    float noise=(a.r-.5)+.49*(b.r-.5)+.26*(c.r-.5);
    float y=t+.41*noise;
    float edge=abs(x+.44*noise);
    float skin=1.-smoothstep(.09,.97,edge);
    float falloff=smoothstep(.0,.063,t)*(1.-smoothstep(.26,1.,t));
    float alpha=humidity*skin*falloff*smoothstep(-.42,.13,noise-.33*t);
    float lit=.92+.66*noise-.21*abs(x)+.26*b.a;
    gl_FragColor=vec4(vec3(1.04,1.129,1.25)*lit,.883*alpha);
  }`

const steamVertex=`
  attribute vec4 particle;
  attribute vec4 life;
  varying vec2 uvp;
  varying vec4 state;
  varying vec2 elevation;
  void main(){
    uvp=uv*2.-1.;
    state=life;
    vec4 center=modelViewMatrix*vec4(particle.xyz,1.);
    vec2 offset=position.xy*particle.w*vec2(1.,.82);
    center.xy+=offset;
    // Project world up onto the billboard. The ground plane clips the
    // turbulent skirt, including on the steep overhead camera.
    elevation=vec2(particle.y+dot(offset,viewMatrix[1].xy),particle.w*.45*viewMatrix[1].z);
    gl_Position=projectionMatrix*center;
  }`

const steamFragment=`
  uniform sampler2D curls;
  uniform float clock,groundHeat,landing;
  uniform vec3 viewSun;
  varying vec2 uvp;
  varying vec4 state;
  varying vec2 elevation;
  void main(){
    vec2 p=uvp;
    float rr=dot(p,p);
    if(rr>1.)discard;
    float age=state.x, id=state.y;
    float a=(.13+1.17*age+.14*rr)*sign(id-.5);
    float c=cos(a),s=sin(a);
    mat2 spin=mat2(c,-s,s,c);
    vec2 q=spin*p*.51+vec2(id*13.,id*7.-age*.22);
    vec4 base=texture2D(curls,q);
    vec4 eddy=texture2D(curls,q*2.43+vec2(.09*base.a,clock*.036));
    vec4 curl=texture2D(curls,q*5.7+eddy.ar*.09);
    float cloud=(base.r-.5)*.94+(eddy.r-.5)*.49+(eddy.a-.5)*.092+(curl.r-.5)*.17;
    float thickness=.66-rr+cloud;
    // Dense steam saturates optically. Only the turbulent skin transmits the
    // terrain, with finer wisps surviving as the deluge disperses.
    float extinction=mix(22.,6.,smoothstep(.68,1.,age));
    float alpha=(1.-exp(-extinction*max(.0,thickness+.06)))*(1.-smoothstep(.74,1.,rr));
    vec2 sunDir=viewSun.xy;
    float blocker=texture2D(curls,q+spin*sunDir*.072).r;
    float shadow=smoothstep(.02,.39,blocker-base.r-.21*dot(p,sunDir));
    vec2 slope=(base.gb-.5)+(eddy.gb-.5)*.34;
    vec3 normal=normalize(vec3(p-slope*spin*.98,sqrt(max(0.,1.-rr))));
    float sun=clamp(dot(normal,viewSun)*.53+.39,.0,1.);
    float rim=1.-smoothstep(.05,.32,thickness);
    float light=clamp(.16+.59*sun+.21*p.y+.52*cloud+.24*rim-.46*shadow,0.,1.);
    vec3 shade=mix(vec3(.105,.137,.185),vec3(1.26,1.23,1.16),light*light);
    if(landing>.5){
      // A low sheet of spray fans out before the edge of the wall jet
      // rolls up. Sunlight only reaches the exposed crests of that roll.
      float edge=smoothstep(.0,.22,thickness);
      float top=elevation.x+elevation.y*sqrt(max(.0,1.-rr));
      float height=smoothstep(3.,33.,top+cloud*10.);
      // A crest can shade the body even when a front-lit droplet faces
      // the observer. Sample along the incoming light in the flow field.
      float column=texture2D(curls,q+spin*(sunDir*vec2(.18,.095))).r;
      float shelter=smoothstep(-.14,.31,column-base.r-.14*dot(p,sunDir));
      float front=clamp(.68*sun+.32*light,0.,1.);
      float sky=.21+.54*height+.27*rim+.19*front;
      float cover=.5*shadow+.31*shelter+.66*(1.-height)+.17*edge;
      float lit=clamp(front+.08+.15*rim-cover,0.,1.);
      shade=vec3(.122,.143,.168)*sky+vec3(.91,.85,.757)*lit*lit;
      alpha*=smoothstep(-1.2,1.8,top+1.07*cloud);
    }
    float heat=groundHeat*exp(-5.3*age)*(.47+.96*state.w)*(1.1-.35*p.y+.53*cloud);
    shade+=vec3(2.21,.66,.13)*heat;
    gl_FragColor=vec4(shade,alpha*state.z);
  }`

export function makeLaunchPlume(scene,booster,geometry,seed,ship){
  const uniforms={
    curls:{value:turbulence(seed)},clock:{value:0},thrust:{value:0},
    humidity:{value:0},speed:{value:0},
    reach:{value:0},landing:{value:0},groundHeat:{value:0},viewSun:{value:new T.Vector3(-.6,.5,.6)}
  }
  function layer(parent,name,geo,vertexShader,fragmentShader,order,add=false){
    const mat=new T.ShaderMaterial({
      uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,
      side:T.DoubleSide,forceSinglePass:true,
      blending:add?T.AdditiveBlending:T.NormalBlending,
      defines:add?{BUNDLE:1}:{}
    })
    const mesh=new T.Mesh(geo,mat)
    mesh.name=name;mesh.frustumCulled=false;mesh.renderOrder=order
    parent.add(mesh)
    return mesh
  }
  const jet=layer(booster,'Raptor supersonic cores',geometry,ribbon,fuel,6,true)
  const veil=layer(booster,'Mixed exhaust shear layer',new T.PlaneGeometry(1,1,1,8),ribbon,plume,5)
  const wrap=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1,7,18))
  const vents=[
    .88,2.34,64,.23, 2.59,-.42,55,.84, 3.99,2.16,73,.57, 5.81,-1.6,42,.42,
    1.32,-21.29,39,.96, 3.18,-27.5,43,.43, 5.3,-31.2,44,.26, .13,-4.4,76,.64,
    2.14,-7.93,21,.35, 4.18,-23.5,55,.15, 5.87,-29.63,61,.78
  ]
  wrap.setAttribute('vent',new T.InstancedBufferAttribute(new Float32Array(vents),4))
  wrap.instanceCount=vents.length/4
  const chill=layer(booster,'Cryogenic condensation',wrap,chillVertex,chillFragment,5)
  const cap=72
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
  for(const name of ['particle','life']){
    geo.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(cap*4),4).setUsage(T.DynamicDrawUsage))
  }
  const dust=layer(scene,'Deluge steam and ejecta',geo,steamVertex,steamFragment,4)
  const cells=Array.from({length:cap},(_,i)=>{
    // Two opposing streams along the flame trench, spreading into the yard.
    const angle=2.06+(i%2)*Math.PI+Math.sin(i*2.39996323)*(i%4<2?.48:1.24)
    return {dx:Math.sin(angle),dz:Math.cos(angle),id:seed[130+i],gust:seed[315+i],depth:0}
  })
  const active=[]
  // A projected thermal wake for refraction. Anchor both ends to the moving
  // nozzle bank, including the booster tilt and tracking camera.
  const wake={from:new T.Vector3(),to:new T.Vector3(),radius:0,time:0}
  globalThis.spaceuVisuals.wake=wake
  function hide(){jet.visible=veil.visible=dust.visible=chill.visible=false;wake.radius=0}
  hide()
  function update(s,time,power,flicker,cam,post){
    const landing=s.stage===4||s.stage===8,upper=s.stage===8
    const origin=upper?ship:booster
    const end=upper?0:-66
    jet.visible=veil.visible=!landing&&power>0
    uniforms.landing.value=landing?1:0
    chill.visible=s.stage===1&&s.h<1380
    uniforms.humidity.value=1-Math.min(1,Math.max(0,(s.h-180)/1200))
    uniforms.speed.value=Math.min(1,(s.v||0)*.011)
    uniforms.clock.value=time
    uniforms.thrust.value=power
    uniforms.reach.value=(32+power*79)*(.59+.41*flicker)
    wake.radius=0
    if(power>0){
      origin.updateWorldMatrix(true,false)
      const reach=landing?45*power:uniforms.reach.value
      wake.from.set(0,end,0).applyMatrix4(origin.matrixWorld).applyMatrix4(cam.matrixWorldInverse)
      wake.to.set(0,end-reach,0).applyMatrix4(origin.matrixWorld).applyMatrix4(cam.matrixWorldInverse)
      if(wake.from.z<-1&&wake.to.z<-1){
        wake.radius=-(landing?1.24:3.8)*cam.projectionMatrix.elements[5]/wake.from.z
        wake.from.applyMatrix4(cam.projectionMatrix)
        wake.to.applyMatrix4(cam.projectionMatrix)
        wake.time=time
      }
    }
    const elapsed=s.t-s.wait+post
    const ceiling=landing?(upper?42:89):490
    dust.visible=s.lit&&elapsed>0&&s.h<ceiling&&post<4
    if(!dust.visible)return
    const solar=globalThis.spaceuVisuals.sunDir
    if(solar)uniforms.viewSun.value.copy(solar).transformDirection(cam.matrixWorldInverse)
    uniforms.groundHeat.value=landing?.035*power:power*Math.max(0,1-s.h/133)
    const {profile,scale}=globalThis.spaceuVisuals
    const count=profile==='low'||scale<.7?32:profile==='high'?cap:52
    const fade=Math.min(1,(ceiling-s.h)/(ceiling*.58),1-post/4)*(landing?(upper?.042:.79):1)
    const eye=cam.position
    active.length=0
    for(let i=0;i<count;i++){
      const b=cells[i]
      const start=elapsed-(i/count)*4.3
      if(start<=0)continue
      const age=(start%4.3)/4.3
      const speed=.78+.44*b.gust
      const radius=4+speed*(193*age-57*age*age)
      b.x=radius*b.dx+age*age*31
      b.z=radius*b.dz
      b.size=(23+age*117)*(.79+.44*b.id)
      b.y=6+age*(23+35*b.id)+age*age*28
      if(landing){
        // Radial wall jet at the pad. The ship stops much higher, so very
        // little of its already attenuated exhaust reaches the apron.
        const a=i*2.39996323, r=speed*(7+105*age-23*age*age)
        const curl=Math.sin(age*2.6)*age*(.19+.81*b.id*b.id)
        b.x=(s.x||0)+Math.cos(a)*r+age*age*22
        b.z=(s.z||0)+Math.sin(a)*r
        b.size=(14+age*38+14*curl)*(.8+.47*b.id)
        b.y=2+age*(5+6*b.gust)+curl*24
      }
      b.depth=(b.x-eye.x)**2+(b.y-eye.y)**2+(b.z-eye.z)**2
      b.age=age
      b.alpha=fade*Math.min(1,age*20,(1-age)*5.2)
      active.push(b)
    }
    active.sort((a,b)=>b.depth-a.depth)
    geo.instanceCount=active.length
    const {particle,life}=geo.attributes
    for(let i=0;i<active.length;i++){
      const b=active[i]
      particle.setXYZW(i,b.x,b.y,b.z,b.size)
      life.setXYZW(i,b.age,b.id,b.alpha,b.gust)
    }
    particle.needsUpdate=life.needsUpdate=true
  }
  return {hide,update,curls:uniforms.curls.value}
}

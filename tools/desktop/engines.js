import * as T from 'three'

const clamp=x=>Math.min(1,Math.max(0,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))

// A truncated cone per active nozzle. The cone carries the projected radius
// in engine coordinates; the fragment integrates across each gas column.
// Preserve the physical bell centres and the shared bank/shutdown order.
const jetVS=`
  attribute vec4 outlet;
  uniform float reach,rarefied;
  varying vec4 samplePos;
  varying float phase;
  void main(){
    float t=1.-uv.y;
    float bell=outlet.w*.056;
    float axial=reach*t;
    float spread=mix(.037,.263,rarefied);
    float limit=bell*2.23+axial*spread;
    vec3 axis=normalize(modelViewMatrix[1].xyz);
    vec3 centre=(modelViewMatrix*vec4(outlet.xyz,1.)).xyz;
    vec3 lateral=cross(centre,axis);
    lateral*=inversesqrt(max(.00001,dot(lateral,lateral)));
    vec3 wall=mat3(modelViewMatrix)*vec3(position.x,0.,position.z);
    phase=dot(outlet.xz,vec2(3.161,2.873));
    samplePos=vec4(dot(wall,lateral)*limit,t,axial,bell);
    gl_Position=projectionMatrix*vec4(centre-axis*axial+wall*limit,1.);
  }`

const jetFS=`
  uniform sampler2D curls;
  uniform float time,rarefied,strength,gain,cluster,shutdown;
  varying vec4 samplePos;
  varying float phase;
  void main(){
    float x=samplePos.x,t=samplePos.y,m=samplePos.z,r=samplePos.w;
    vec2 uv=vec2(.17*x+phase,m*.037-2.11*time);
    vec4 a=texture2D(curls,uv);
    vec4 b=texture2D(curls,uv*2.36+.068*a.ar);
    float noise=(a.r-.5)+.58*(b.r-.5);
    float air=1.-rarefied;
    // Compress/expand about the nozzle axis. The shock spacing stretches
    // downstream and the visible periodic structure fades with pressure.
    float dist=m/r;
    float cycles=dist/(6.8+.074*dist)+phase*.029+.016*sin(time*18.+phase);
    float diamond=abs(fract(cycles)-.5)*2.;
    float swirl=noise*t*(.09+.013*m);
    float radius=r*(1.+.33*air*(diamond-.5))+.018*m+rarefied*.127*m;
    float u=abs(x+swirl)/radius;
    float radial=exp(-u*u*1.83);
    float line=abs(u-1.16*diamond);
    float waves=exp(-line*line*33.)*exp(-t*2.6);
    float shock=air*(waves*.96+2.46*exp(-diamond*diamond*18.)*radial)*(1.-t);
    float pressure=max(.01,1.-smoothstep(.0,.97,t+noise*.19));
    float feather=exp(-u*u*.61)*smoothstep(.42,1.,u);
    float thrust=pressure*(1.-smoothstep(.63,1.,t))*(.92+noise*(.17+.69*t));
    vec3 violet=mix(vec3(.29,.28,.93),vec3(.65,.31,.68),smoothstep(.07,.72,t));
    vec3 glow=violet*radial*(.93-.49*t)+vec3(.57,.74,1.41)*shock;
    glow+=vec3(1.64,1.54,1.27)*exp(-dist*.46)*radial;
    glow+=vec3(.88,.31,.19)*feather*(.22+.45*t)*air;
    // Low pressure widens the fan but quickly dilutes the visible emission.
    vec3 vacuum=(vec3(.44,.51,.94)*radial+vec3(.16,.12,.205)*feather)*exp(-t*3.7);
    vacuum+=vec3(1.78,1.68,1.57)*exp(-.412*dist)*radial;
    glow=mix(glow,vacuum,rarefied);
    glow+=vec3(1.45,.529,.134)*radial*cluster*(1.-rarefied);
    glow=mix(glow,vec3(2.46,.82,.18)*(radial+.46*feather)*(.73+noise),shutdown);
    float rim=1.-smoothstep(1.67,2.12,u);
    gl_FragColor=vec4(glow,gain*strength*thrust*rim);
  }`

const ventVS=`
  varying vec2 st;
  uniform float age;
  void main(){
    float a=uv.x*6.2831853;
    float t=uv.y;
    float r=4.42+(.82+min(1.,age*3.2)*12.)*t;
    vec3 p=vec3(r*sin(a),4.19-1.36*t*t+t*.43*sin(a*13.),r*cos(a));
    st=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`
const ventFS=`
  varying vec2 st;
  uniform sampler2D curls;
  uniform float age;
  void main(){
    float v=texture2D(curls,vec2(st.x*5.,st.y*.43-age*1.39)).r;
    float n=texture2D(curls,vec2(st.x*13.,st.y+v*.14-age*3.68)).r;
    float ray=.42+.58*smoothstep(-.91,.92,cos(st.x*125.6637+.36*n));
    float scatter=st.y+.32*(v-.5)+.16*(n-.5);
    float alpha=(1.-smoothstep(.04,.98,scatter))*smoothstep(.0,.065,age)*(1.-smoothstep(.086,.83,age));
    vec3 ash=mix(vec3(2.9,1.74,.78),vec3(.47,.63,.89),smoothstep(.03,.68,scatter+age*.64));
    gl_FragColor=vec4(ash,alpha*ray*(.39+.81*n));
  }`

export function plumeState(s,count,upper,power){
  const land=s.stage===4||s.stage===8
  const cluster=count===33
  const rarefied=land?0:1-Math.exp(-Math.max(0,s.h-2000)/9230)
  const gain=land?(upper?.72:.51):s.stage===2?(upper?.62:cluster?.52:.45):s.stage===3?(s.lit?.201:.16):.56
  const attenuation=1/Math.sqrt(Math.max(1,count/2))
  const length=land?(upper?57:48):cluster?94:upper?42:52
  const density=cluster?1+.53*(1-rarefied):1
  return {gain:gain*attenuation*density,rarefied,length:length*(.46+.54*power),cluster:cluster?1:0}
}

export function makeFlightPlumes(booster,lower,upper,curls){
  const launchGeometry=lower.jet.geometry
  const renew=bank=>{
    const {jet}=bank
    const source=jet.geometry
    // selectBank writes to source, shared with the launch cores.
    const mesh=new T.InstancedBufferGeometry().copy(new T.CylinderGeometry(1,1,1,14,12,true))
    mesh.setAttribute('outlet',source.attributes.outlet)
    jet.geometry=mesh
    const u=jet.material.uniforms
    Object.assign(u,{curls:{value:curls},rarefied:{value:0},gain:{value:0},cluster:{value:0},shutdown:{value:0}})
    Object.assign(jet.material,{vertexShader:jetVS,fragmentShader:jetFS,side:T.FrontSide})
    return (s,ship,count,power,flicker,post)=>{
      const returning=ship?s.stage===8:s.stage===4
      const cutoff=returning&&(s.done==='win'||s.done==='caught')&&post<.48
      if(cutoff){
        count=ship?1:3
        power=.64*(1-ease(post/.48))
        jet.visible=true
        u.strength.value=power
        u.time.value=s.t+post
      }
      u.shutdown.value=cutoff?1:0
      if(!jet.visible){mesh.instanceCount=0;return}
      const channel=plumeState(s,count,ship,power)
      if(mesh.attributes.outlet!==source.attributes.outlet)mesh.setAttribute('outlet',source.attributes.outlet)
      mesh.instanceCount=count
      u.reach.value=channel.length*(.7+.3*flicker)*(cutoff?.41*power:1)
      u.rarefied.value=channel.rarefied
      u.gain.value=channel.gain
      u.cluster.value=channel.cluster
      bank.glow.material.color.setHex(s.stage===4||s.stage===8?0xa4b6fc:0x90b7f7)
      bank.glow.material.opacity=.142*power*(1.-.72*channel.rarefied)
      if(bank.glow.visible)bank.glow.scale.multiplyScalar(.48)
    }
  }
  const low=renew(lower),high=renew(upper)
  const age={value:0}
  const vent=new T.Mesh(new T.PlaneGeometry(1,1,148,13),new T.ShaderMaterial({
    uniforms:{age,curls:{value:curls}},transparent:true,side:T.DoubleSide,depthWrite:false,
    forceSinglePass:true,blending:T.AdditiveBlending,vertexShader:ventVS,fragmentShader:ventFS
  }))
  vent.name='Interstage lateral exhaust';vent.visible=false;vent.renderOrder=7;vent.frustumCulled=false
  booster.add(vent)
  return (s,post,light,counts,boost,ship,flicker)=>{
    vent.visible=false
    if(!s)return
    const n=s.stage
    if(n===1){
      // The launch core draw references the original nozzle geometry.
      launchGeometry.instanceCount=counts.booster
      return
    }
    if(n===2&&s.eventT>=0){
      age.value=s.t+post-s.eventT
      vent.visible=age.value<.833&&counts.ship>0
      light.color.setHex(age.value<.39?0xffc490:0xa2bdff)
      light.intensity*=1+5*(1.-ease(age.value/.75))
    }
    if(n===4||n===8){
      light.color.setHex(0xe4d9ff)
      light.intensity*=.67
    }
    if(n===3)light.intensity*=.35
    low(s,false,counts.booster,boost,flicker,post)
    high(s,true,counts.ship,ship,flicker,post)
  }
}

// Interleave the expensive cloud rays, never the rocket, terrain or HUD.
// The history contains four optical integrals, before sky colour and exposure.
// Adjacent rows have opposite parity, giving four fresh neighbours per hole.
const vertexShader=`
  void main(){gl_Position=vec4(position.xy,0.,1.);}`
const sampleRays=`
  uniform vec2 dims;
  uniform mat4 rays;
  uniform int parity;
  void main(){
    ivec2 ij=ivec2(gl_FragCoord.xy);
    ij.x=ij.x*2+((ij.y+parity)&1);
    vec2 uv=(vec2(ij)+.5)/dims;
    vec3 ray=(rays*vec4(uv*2.-1.,1.,1.)).xyz;
    gl_FragColor=clouds(normalize(ray));
  }`
const combine=`
  uniform sampler2D sparse,historyAir;
  uniform int parity;
  uniform mat4 rays,lastView;
  uniform vec3 travel;
  uniform vec2 dims;
  uniform float bank;
  vec4 sampleAt(ivec2 p){
    ivec2 ij=clamp(p,ivec2(0),ivec2(dims)-1);
    return texelFetch(sparse,ivec2(ij.x/2,ij.y),0);
  }
  void main(){
    ivec2 ij=ivec2(gl_FragCoord.xy);
    vec2 uv=gl_FragCoord.xy/dims;
    vec3 dir=normalize((rays*vec4(uv*2.-1.,1.,1.)).xyz);
    if(dir.y<.009){gl_FragColor=vec4(0.);return;}
    bool fresh=((ij.x+ij.y+parity)&1)==0;
    ivec2 ax=fresh?ivec2(1,1):ivec2(1,0);
    ivec2 ay=fresh?ivec2(-1,1):ivec2(0,1);
    vec4 a=sampleAt(ij-ax),b=sampleAt(ij+ax);
    vec4 c=sampleAt(ij-ay),d=sampleAt(ij+ay);
    vec4 lo=min(min(a,b),min(c,d)),hi=max(max(a,b),max(c,d));
    vec4 mean=(a+b+c+d)*.25;
    vec4 local=fresh?mix(sampleAt(ij),mean,.61):mean;
    // Reproject a point inside the cloud bank in its wind-relative frame.
    // Bound the contribution against the current samples at evolving edges.
    vec3 prior=dir+travel*(dir.y/bank);
    vec4 clip=lastView*vec4(prior,0.);
    vec2 q=.5+.5*clip.xy/max(.001,clip.w);
    vec2 border=min(q,1.-q)*dims;
    float valid=step(.001,clip.w)*smoothstep(.5,2.,min(border.x,border.y));
    vec4 old=texture2D(historyAir,clamp(q,vec2(.0),vec2(1.)));
    vec4 safe=clamp(old,min(lo,local)-.017,max(hi,local)+.017);
    // Over thin, distant clouds, adjacent rays see different gaps in the
    // bank. Weight the wind-corrected history more strongly when stable.
    float confidence=1.-smoothstep(.08,.52,max(abs(local.z-old.z),abs(local.a-old.a)));
    float weight=mix(.53,fresh?.86:.92,confidence)*valid;
    gl_FragColor=mix(local,safe,weight);
  }`

// Use full sampling on the very first frame, camera cuts, discontinuities,
// fast forward, resize, very low cloud clearance or a change of quality.
export function canReproject(prev,stage,time,camera,width,height){
  const dt=time-prev.time
  return stage===prev.stage&&dt>0&&dt<.075&&width===prev.width&&height===prev.height&&
    camera.position.distanceToSquared(prev.eye)<100&&
    Math.abs(prev.rotation.dot(camera.quaternion))>.9985&&Math.abs(prev.fov-camera.fov)<1.5
}

export function makeCloudHistory(T,renderer,volume,shared,full){
  const half=full.clone(),other=full.clone()
  half.texture.name='Interleaved cloud rays'
  other.texture.name='Cloud history'
  const prev={eye:new T.Vector3(),rotation:new T.Quaternion()}
  const grid={dims:{value:new T.Vector2()},rays:{value:new T.Matrix4()},parity:{value:0}}
  const params={...grid,lastView:{value:new T.Matrix4()},bank:{value:0},travel:{value:new T.Vector3()},
    sparse:{value:half.texture},historyAir:{value:null}}
  const quad=new T.PlaneGeometry(2,2)
  function pass(name,fragmentShader,uniforms){
    const scene=new T.Scene()
    const mesh=new T.Mesh(quad,new T.ShaderMaterial({name,vertexShader,fragmentShader,defines:{STEPS:64},
      uniforms,toneMapped:false,depthTest:false,depthWrite:false,blending:T.NoBlending}))
    mesh.frustumCulled=false
    scene.add(mesh)
    return scene
  }
  const march=pass('Staggered cumulus','#define STAGGERED_CLOUDS\n'+volume+sampleRays,{...shared,...grid})
  const blend=pass('Wind-relative cloud resolve',combine,params)
  let last=full
  return (camera,stage,time,layer,enabled)=>{
    const w=full.width,h=full.height
    const active=enabled&&w>=128&&h>=96&&camera.position.y<690&&(stage===1||stage===4||stage===8)
    if(active&&canReproject(prev,stage,time,camera,w,h)){
      const target=last===full?other:full
      half.setSize(Math.ceil(w*.5),h)
      target.setSize(w,h)
      grid.dims.value.set(w,h)
      grid.parity.value^=1
      grid.rays.value.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
      const dt=time-prev.time
      params.travel.value.subVectors(camera.position,prev.eye)
      params.travel.value.x-=12*dt
      params.travel.value.z+=3.5*dt
      params.bank.value=1410-camera.position.y
      params.historyAir.value=last.texture
      renderer.setRenderTarget(half)
      renderer.render(march,camera)
      renderer.setRenderTarget(target)
      renderer.render(blend,camera)
      last=target
    }else{
      renderer.setRenderTarget(full)
      renderer.render(layer,camera)
      last=full
    }
    prev.stage=active?stage:null
    if(active){
      prev.eye.copy(camera.position)
      prev.rotation.copy(camera.quaternion)
      prev.fov=camera.fov
      prev.width=w;prev.height=h;prev.time=time
      params.lastView.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    }
    return last.texture
  }
}

// Linear-light camera pipeline. Display conversion is performed exactly once,
// before the instrument glass and the separate native-density HUD.
const vertex=`
varying vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`
const reduce=`
uniform sampler2D source;
uniform vec2 footprint;
uniform bool threshold;
varying vec2 coord;
vec3 sampleLight(vec2 d){
  vec3 light=clamp(texture2D(source,coord+d*footprint).rgb,0.,24.);
  float m=max(light.r,max(light.g,light.b));
  return threshold?light*smoothstep(.42,1.72,m)*.91:light;
}
void main(){
  vec2 a=vec2(.92,.92),b=vec2(.92,-.92);
  vec3 c=(sampleLight(a)+sampleLight(-a)+sampleLight(b)+sampleLight(-b))*.2;
  gl_FragColor=vec4(c+sampleLight(vec2(0.))*.2,1.);
}`
const final=`
uniform sampler2D radiance,viewDepth,soft,wide,halo;
uniform vec2 invSize,zPlanes;
uniform vec3 sunScreen;
uniform vec4 trail;
uniform vec2 thermal;
uniform float detail,isSpace,aperture;
varying vec2 coord;
float axial(vec2 pos){
  float depth=texture2D(viewDepth,pos).r;
  return zPlanes.x*zPlanes.y/mix(zPlanes.y,zPlanes.x,depth);
}
// Symmetric samples cancel smooth depth gradients on the terrain. A foreground
// edge cannot shadow the horizon or the exhaust several kilometres behind it.
float cavity(vec2 axis,float z,float diameter){
  vec2 d=axis*invSize;
  vec2 dz=z-vec2(axial(coord-d),axial(coord+d));
  vec2 bounded=dz*(1.-smoothstep(vec2(diameter*2.),vec2(diameter*7.),abs(dz)));
  return smoothstep(.05,.94,(bounded.x+bounded.y)/diameter);
}
vec3 contact(vec3 c,float z){
  float radius=clamp(2.75/(z*invSize.y),2.1,12.);
  float d=max(.008,radius*z*invSize.y*.83);
  float a=cavity(vec2(1.,0.)*radius,z,d)+cavity(vec2(0.,1.)*radius,z,d);
  if(detail>.5){
    a+=cavity(vec2(1.,1.)*radius*.49,z,.69*d)+cavity(vec2(-1.,1.)*radius*.49,z,.69*d);
    a*=.62;
  }
  float occlusion=.18*a*(1.-smoothstep(320.,1750.,z))*(1.-smoothstep(.14,.46,dot(c,vec3(.21,.72,.07))));
  return c*(1.-occlusion*vec3(.98,.89,.77));
}
vec3 glow(sampler2D tex,vec2 r){
  vec2 p=r*vec2(1.,-1.);
  return (texture2D(tex,coord+r).rgb+texture2D(tex,coord-r).rgb+
    texture2D(tex,coord+p).rgb+texture2D(tex,coord-p).rgb)*.25;
}
vec2 refraction(){
  if(thermal.x<=0.)return vec2(0.);
  vec2 metric=vec2(invSize.y/invSize.x,1.);
  vec2 segment=(trail.zw-trail.xy)*metric;
  vec2 p=(coord-trail.xy)*metric;
  float f=dot(p,segment)/max(.00001,dot(segment,segment));
  if(f<0.||f>1.4)return vec2(0.);
  float radius=thermal.x*(1.+3.95*f);
  float r=length(p-segment*f)/radius;
  if(r>=1.)return vec2(0.);
  float envelope=smoothstep(.03,.25,f)*(1.-smoothstep(.69,1.4,f))*(1.-smoothstep(.36,1.,r));
  float t=thermal.y;
  vec2 vortices=sin(p.yx*vec2(411.,587.)+vec2(51.,-25.)*t+sin(p*219.+t*13.));
  return envelope*(vortices+.48*sin(p*1052.+vortices*2.+t*62.))*.00137/metric;
}
void main(){
  float z=axial(coord);
  vec2 at=coord+refraction();
  vec3 scene=max(texture2D(radiance,at).rgb,vec3(0.));
  vec2 x=vec2(invSize.x,0.),y=vec2(0.,invSize.y);
  // Local contrast preserves rivets and terrain edges without sharpening a
  // silhouette through the sky. Keep the response bounded on specular pixels.
  if(detail>.1){
    vec3 avg=(texture2D(radiance,at+x).rgb+texture2D(radiance,at-x).rgb+
      texture2D(radiance,at+y).rgb+texture2D(radiance,at-y).rgb)*.25;
    scene+=clamp((scene-avg)*.36,-scene*.16,scene*.16);
    if(z<1750.)scene=contact(scene,z);
  }
  vec3 glint=glow(soft,3.1*invSize);
  vec3 haze=glow(wide,10.*invSize);
  vec3 veil=glow(halo,24.*invSize);
  vec3 bloom=(.055*glint+.046*haze+.042*veil);
  // Low-angle crepuscular scattering follows the projected light and actual
  // obscurers. Bright pixels behind a foreground object are attenuated.
  vec2 sun=sunScreen.xy-coord;
  float radial=dot(sun*vec2(invSize.y/invSize.x,1.),sun*vec2(invSize.y/invSize.x,1.));
  if(sunScreen.z>0.&&radial<1.6){
    float transmission=0.;
    for(int i=1;i<=8;i++){
      vec3 c=texture2D(soft,coord+sun*float(i)*.088).rgb;
      transmission+=min(1.2,c.r*.62+c.g*.29);
    }
    vec3 scatter=vec3(.019,.009,.003)*transmission*exp(-radial*4.6);
    scene+=scatter*sunScreen.z*mix(.15,1.,smoothstep(120.,3100.,z));
  }
  vec2 p=coord*2.-1.;
  float vignette=1.-.083*dot(p,p);
  vec3 c=(scene+bloom)*aperture*vignette;
  float l=dot(c,vec3(.2126,.7152,.0722));
  vec3 lift=mix(vec3(.946,.981,1.043),vec3(1.025,1.,.972),smoothstep(.023,.88,l));
  c*=mix(lift,vec3(.97,1.,1.035),isSpace);
  c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.967);
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 film=gl_FragColor.rgb;
  film+=.126*film*(1.-film)*(2.*film-1.);
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor.rgb=clamp(film+(noise-.5)*.0037,0.,1.);
}`

export function makeCinema(T,renderer,visuals){
  const gl=renderer.getContext()
  const info=document.documentElement.dataset
  const hdr=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
  if(!hdr){info.spaceuCamera='direct';return null}
  const opts={type:T.HalfFloatType,depthBuffer:false,stencilBuffer:false,generateMipmaps:false}
  const soft=new T.WebGLRenderTarget(1,1,opts),wide=new T.WebGLRenderTarget(1,1,opts),halo=new T.WebGLRenderTarget(1,1,opts)
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const screen=new T.Scene(),size=new T.Vector2(),solar=new T.Vector3()
  const filter=(fragmentShader,values,toneMapped)=>new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader,depthWrite:false,depthTest:false,toneMapped,blending:T.NoBlending,
    uniforms:Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value}]))
  })
  const down=filter(reduce,{source:null,threshold:false,footprint:new T.Vector2()},false)
  const output=filter(final,{radiance:null,viewDepth:null,soft:soft.texture,wide:wide.texture,halo:halo.texture,
    trail:new T.Vector4(),thermal:new T.Vector2(),invSize:new T.Vector2(),zPlanes:new T.Vector2(),
    sunScreen:new T.Vector3(),detail:1,isSpace:0,aperture:1},true)
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),down)
  quad.frustumCulled=false;screen.add(quad)
  let target,disabled=false
  const multisample=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)
  const samples=Array.from(multisample||[]).filter(n=>n>1&&n<=4).sort()[0]||0
  function prepare(w,h,level){
    const aa=level===2&&w*h<=7000000?samples:0
    if(!target||target.samples!==aa){
      target?.dispose()
      target=new T.WebGLRenderTarget(w,h,{...opts,depthBuffer:true,depthTexture:new T.DepthTexture(w,h),samples:aa})
      target.texture.name='SpaceU linear radiance'
    }
    const resized=target.width!==w||target.height!==h
    target.setSize(w,h)
    renderer.setRenderTarget(target)
    if(resized||!target.userData?.verified){
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
        renderer.setRenderTarget(null);target.dispose();disabled=true;info.spaceuCamera='direct'
        return false
      }
      target.userData={verified:true}
    }
    info.spaceuCamera='hdr'
    return true
  }
  function shrink(from,to,factor){
    to.setSize(Math.max(1,Math.ceil(from.width/factor)),Math.max(1,Math.ceil(from.height/factor)))
    down.uniforms.source.value=from.texture
    down.uniforms.threshold.value=from===target
    down.uniforms.footprint.value.set(factor*.27/from.width,factor*.27/from.height)
    renderer.setRenderTarget(to);renderer.render(screen,camera)
  }
  return (scene,cam,sun,remote)=>{
    const level=visuals.profile==='low'?0:visuals.profile==='high'?2:1
    const {x:w,y:h}=renderer.getDrawingBufferSize(size)
    if(disabled||!prepare(w,h,level)){renderer.render(scene,cam);return}
    try{
      renderer.render(scene,cam)
      quad.material=down
      shrink(target,soft,4);shrink(soft,wide,3);shrink(wide,halo,3)
      const u=output.uniforms
      u.radiance.value=target.texture;u.viewDepth.value=target.depthTexture
      u.invSize.value.set(1/w,1/h);u.zPlanes.value.set(cam.near,cam.far)
      u.detail.value=level*.5;u.isSpace.value=remote?1:0;u.aperture.value=remote?1.04:.92
      const wake=visuals.wake
      u.thermal.value.set(wake?.radius||0,wake?.time||0)
      if(wake?.radius)u.trail.value.set(wake.from.x,wake.from.y,wake.to.x,wake.to.y).multiplyScalar(.5).addScalar(.5)
      solar.copy(sun.position).sub(sun.target.position).transformDirection(cam.matrixWorldInverse)
      const inFront=solar.z<-.01&&!remote
      if(inFront)solar.applyMatrix4(cam.projectionMatrix)
      u.sunScreen.value.set(.5*solar.x+.5,.5*solar.y+.5,inFront?Math.max(0,Math.min(1,(1.24-Math.max(Math.abs(solar.x),Math.abs(solar.y)))*4)):0)
      quad.material=output
    }finally{renderer.setRenderTarget(null)}
    renderer.render(screen,camera)
  }
}

// Integrate the windward pocket in ship coordinates. Stop at the actual
// per-pixel depth of the heat shield, hinges or flap. The coarse pass stores
// emission and transmittance; display exposure is applied later in cinema.
const march=`
  varying vec2 coord;
  uniform sampler2D depthMap,eddies;
  uniform mat4 invProjection,eyeToShip;
  uniform vec2 depthRange;
  uniform float emission,time;
  uniform int samples;
  void main(){
    vec4 ray=invProjection*vec4(coord*2.-1.,-1.,1.);
    vec3 view=normalize(ray.xyz);
    vec3 d=mat3(eyeToShip)*view;
    vec3 origin=eyeToShip[3].xyz;
    vec3 inv=sign(d)/max(abs(d),vec3(.000001));
    vec3 p0=(vec3(-18.,-54.,-2.)-origin)*inv;
    vec3 p1=(vec3(18.,54.,22.)-origin)*inv;
    vec3 lo=min(p0,p1),hi=max(p0,p1);
    float nearT=max(.0,max(lo.x,max(lo.y,lo.z)));
    float farT=min(hi.x,min(hi.y,hi.z));
    if(nearT>=farT){gl_FragColor=vec4(0.);return;}
    float z=texture2D(depthMap,coord).r;
    float sceneT=depthRange.x*depthRange.y/mix(depthRange.y,depthRange.x,z)/(-view.z);
    farT=min(farT,sceneT);
    if(nearT>=farT){gl_FragColor=vec4(0.);return;}
    // A rotated interleaved offset breaks up quantisation along grazing rays.
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float stepLen=(farT-nearT)/float(samples);
    vec3 p=origin+d*(nearT+stepLen*(.25+.5*jitter));
    vec3 energy=vec3(0.);
    float trans=1.;
    for(int i=0;i<48;i++,p+=d*stepLen){
      if(i>=samples||trans<.012)break;
      float down=52.2-p.y;
      float tail=smoothstep(42.,100.,down);
      float q=clamp((p.y-38.4)/13.5,0.,1.);
      float rBody=4.5-3.99*q*q*(.923+.077*q*q);
      vec2 radial=p.xz-vec2(0.,tail*(2.4-6.6*tail));
      float r=length(radial);
      float belly=smoothstep(.11,.89,radial.y/max(.01,r));
      if(belly<.001)continue;
      float nose=max(p.y-51.9,0.);
      float width=.48+.017*down+tail*5.6;
      float distortion=smoothstep(6.,86.,down);
      float off=length(vec2(r,nose*1.29))-rBody-.17-.0036*down-tail*3.7;
      if(off>width*4.5||off< -1.-3.8*tail)continue;
      vec2 uv=vec2(p.x*.0095+p.z*.0022,down*.0037-time*.128);
      vec4 flow=textureLod(eddies,uv,0.);
      vec4 wisps=textureLod(eddies,uv*5.4+.096*flow.bg,0.);
      float f=(flow.r-.5)*1.42+(wisps.g-.5)*.67;
      float noise=f*(.075+distortion*(.195+tail*2.54));
      float gap=(off+noise)/width;
      float fade=(1.-smoothstep(28.,94.,down-9.*noise))*(1.-.61*smoothstep(47.,68.,down))*smoothstep(-1.77,-.26,down);
      float w=fade*belly*clamp(.8+.6*f,0.,1.35);
      // Hot compressed gas against the tiles, a cooler red mixing layer
      // outside it and a diffuse violet wake. All distances are metres.
      float shock=exp(-gap*gap*9.)*(1.-.85*tail);
      float layer=exp(-gap*gap*1.13);
      float fringe=exp(-gap*gap*.213);
      float column=w*stepLen*emission/(.77+width*.65);
      float hot=shock*(.59+.95*q+.49*belly);
      vec3 core=mix(vec3(2.52,.36,.04),vec3(4.74,3.19,1.77),emission);
      vec3 colour=hot*core+layer*vec3(.751,.034,.016)+fringe*vec3(.135,.0048,.033);
      energy+=trans*column*colour;
      trans*=exp(-column*(hot*.596+layer*.198+fringe*.053));
    }
    gl_FragColor=vec4(energy,1.-trans);
  }`

export function makePlasma(T,renderer,vertex,opts){
  const buffer=new T.WebGLRenderTarget(1,1,opts)
  const u={
    depthMap:{value:null},eddies:{value:null},time:{value:0},emission:{value:0},samples:{value:32},
    invProjection:{value:new T.Matrix4()},eyeToShip:{value:new T.Matrix4()},depthRange:{value:new T.Vector2()}
  }
  const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:march,uniforms:u,
    depthTest:false,depthWrite:false,toneMapped:false,blending:T.NoBlending})
  const screen=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  quad.frustumCulled=false;screen.add(quad)
  return (target,cam,state,level)=>{
    const {width,height}=target
    const pixels=[224000,479232,960000][level]
    const scale=Math.min(1,Math.sqrt(pixels/(width*height)))
    buffer.setSize(Math.ceil(width*scale),Math.ceil(height*scale))
    u.invProjection.value.copy(cam.projectionMatrixInverse)
    u.eyeToShip.value.copy(state.ship.matrixWorld).invert().multiply(cam.matrixWorld)
    u.depthRange.value.set(cam.near,cam.far)
    u.depthMap.value=target.depthTexture
    u.eddies.value=state.map
    u.time.value=state.clock.value
    u.emission.value=state.emission
    u.samples.value=[16,26,40][level]
    renderer.setRenderTarget(buffer)
    renderer.render(screen,eye)
    return buffer.texture
  }
}

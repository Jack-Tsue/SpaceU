import * as T from 'three'

const sat=x=>Math.min(1,Math.max(0,x))
const ramp=x=>sat(x)**2*(3-2*sat(x))

// Visible ionisation and accumulated tile heat are different quantities.
// The Flight 16 camera sees the strongest emission at the start of entry.
// Model its falloff by altitude and velocity, retaining hot local flap wakes.
export function radiance(s){
  if(s.stage!==6)return 0
  const h=s.h*.001
  return ramp((s.v-950)/4900)*(.078+.922*ramp((h-42)/40))*ramp((h-26)/22)*
    (.85+.15*ramp((85-h)/3))*(.91+sat(s.heat)*.51)
}

const shockVS=`
uniform sampler2D flowTex;
uniform float seconds,shell;
varying vec3 path;
void main(){
  float a=(uv.x-.5)*3.88;
  float down=uv.y*106.;
  float shoulder=clamp((14.-down)/13.25,0.,1.);
  float rise=smoothstep(19.,99.,down);
  float loose=smoothstep(44.,98.,down);
  float edge=smoothstep(0.,1.,down);
  float pulse=textureLod(flowTex,vec2(a*.083+.19,down*.0037-seconds*.19),0.).g-.5;
  float radius=4.5-3.96*shoulder*shoulder*(.924+.076*shoulder*shoulder);
  float stand=.41+.43*(1.-smoothstep(.0,19.,down))+.012*down;
  float thickness=(1.06+.042*down+rise*5.7)*(.46+.54*max(0.,cos(a)));
  float swell=stand+shell*thickness+rise*(4.14+3.7*shell)+pulse*(.24+loose*11.);
  float r=max(.01,radius+swell)*sqrt(edge);
  vec3 p=vec3(r*sin(a),52.61+shell*.81-down,r*cos(a)+.14+rise*(1.8-8.*loose));
  p.x+=loose*1.6*sin(down*.13-seconds*4.+a*2.);
  vec4 eye=modelViewMatrix*vec4(p,1.);
  vec3 normalEye=normalMatrix*normalize(vec3(sin(a),.79*shoulder,cos(a)));
  float limb=1.-abs(dot(normalEye,normalize(-eye.xyz)));
  path=vec3(a,uv.y,limb);
  gl_Position=projectionMatrix*eye;
}`

const shockFS=`
uniform sampler2D flowTex;
uniform float seconds,shell,emission;
varying vec3 path;
void main(){
  vec2 uv=path.xy;
  vec4 a=texture2D(flowTex,vec2(uv.x*.079,uv.y*.211-seconds*.13));
  vec4 b=texture2D(flowTex,vec2(uv.x*.48,uv.y*1.26-seconds*.79)+.04*a.gb);
  vec4 c=texture2D(flowTex,vec2(uv.x*.836,uv.y*2.3-seconds*1.37)+.09*b.br);
  float noise=(a.g-.5)+.65*(b.g-.5)+.29*(c.b-.5);
  float windward=1.-smoothstep(.72,1.86,abs(uv.x)-.19*noise);
  float trail=smoothstep(.36,.98,uv.y);
  float edge=pow(max(0.,path.z),3.);
  float glow=.22+.79*edge+.61*exp(-uv.y*7.);
  float pockets=clamp(.83+noise*(.96+.93*trail),.03,1.25);
  float wick=1.-smoothstep(.34,.94,uv.y-noise*.073);
  float opacity=glow*windward*wick*pockets*emission;
  vec3 cherry=vec3(1.52,.041,.011);
  vec3 core=mix(cherry,vec3(5.94,2.85,.72),smoothstep(.19,.88,glow+.15*noise));
  core+=vec3(2.3,3.1,3.01)*smoothstep(.6,1.,emission)*edge;
  vec3 colour=mix(core,mix(vec3(1.2,.026,.071),vec3(.614,.015,.178),shell),shell);
  colour=mix(colour,vec3(.92,.096,.207),.83*trail);
  float aHot=clamp(opacity*(1.83-1.3*shell),0.,.91);
  gl_FragColor=vec4(colour,aHot);
}`

const wakeVS=`
varying vec2 q;
uniform float seconds,side,fore;
void main(){
  float u=uv.y;
  vec3 origin=vec3(side*mix(3.78,3.48,fore),mix(0.,.42,fore),.11);
  float r=.19+.22*u+.18*u*sin(u*32.-seconds*35.);
  origin+=vec3(u*side*.83,-u*mix(18.,9.,fore),u*(.52+.25*sin(u*16.-seconds*9.)));
  vec4 p=modelViewMatrix*vec4(origin,1.);
  vec3 axis=normalize(modelViewMatrix[1].xyz);
  vec3 lateral=cross(p.xyz,axis);
  lateral*=inversesqrt(max(.00001,dot(lateral,lateral)));
  p.xyz+=lateral*position.x*4.*r;
  q=vec2(uv.x*2.-1.,u);
  gl_Position=projectionMatrix*p;
}`
const wakeFS=`
varying vec2 q;
uniform float seconds,emission,fore;
void main(){
  float v=q.y,x=q.x+.163*v*sin(v*41.-seconds*16.);
  float core=exp(-x*x*11.);
  float pulse=.92+.08*sin(27.*v-31.*seconds);
  gl_FragColor=vec4(vec3(2.1,.127,.023)+vec3(1.7,1.26,.5)*core,
      sqrt(emission)*exp(-3.1*x*x)*pulse*(1.-smoothstep(.0,.94,v))*(1.-.36*fore));
}`

export function makeShock(ship,map,clock){
  const shared={flowTex:{value:map},seconds:clock,emission:{value:0}}
  const skin=new T.PlaneGeometry(1,1,64,112)
  const ribbon=new T.PlaneGeometry(1,1,1,24)
  const objects=[]
  const state={ship,map,clock,emission:0}
  const visuals=globalThis.spaceuVisuals
  visuals.plasma=state
  const layer=(parent,name,geometry,values,vs,fs,order,add=false)=>{
    const mat=new T.ShaderMaterial({uniforms:{...shared,...values},vertexShader:vs,fragmentShader:fs,
      transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,
      blending:add?T.AdditiveBlending:T.NormalBlending})
    const mesh=new T.Mesh(geometry,mat)
    mesh.name=name;mesh.renderOrder=order;mesh.frustumCulled=false;mesh.visible=false
    parent.add(mesh);objects.push(mesh)
  }
  for(const [i,r] of [0,.43,1].entries()){
    layer(ship,'Windward shock '+i,skin,{shell:{value:r}},shockVS,shockFS,11+i)
  }
  for(const sign of [-1,1])for(const fore of [0,1]){
    const flap=ship.getObjectByName((fore?'Fore':'Aft')+(sign>0?' R':' L'))
    if(flap)layer(flap,'Flap shear',ribbon,{side:{value:sign},fore:{value:fore}},wakeVS,wakeFS,14,true)
  }
  return (_,s)=>{
    const k=radiance(s)
    const volume=document.documentElement.dataset.spaceuCamera==='hdr'
    state.emission=k
    for(const mesh of objects)mesh.visible=k>.009&&(!volume||mesh.renderOrder===14)
    shared.emission.value=k
    globalThis.spaceuVisuals.ionisation=k
  }
}

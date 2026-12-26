import * as T from 'three'

// Periodic 3D value and cellular noise, generated once. This is a density
// basis, not a sky image: all optical paths start at the live camera.
function airNoise(){
  const n=64, nn=n*n, count=n*nn, data=new Uint8Array(4*count)
  let seed=292042
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  function value(cells){
    const res=new Float32Array(count), grid=Float32Array.from({length:cells**3},random)
    const i0=new Int16Array(n),i1=new Int16Array(n),f=new Float32Array(n)
    for(let x=0;x<n;x++){
      const u=x*cells/n,t=u-Math.floor(u)
      i0[x]=Math.floor(u);i1[x]=(i0[x]+1)%cells;f[x]=t*t*(3-2*t)
    }
    for(let z=0,k=0;z<n;z++)for(let y=0;y<n;y++){
      const row=(i,j)=>(i+cells*j)*cells
      const a=row(i0[y],i0[z]),b=row(i1[y],i0[z]),c=row(i0[y],i1[z]),d=row(i1[y],i1[z])
      const p=f[y],q=f[z],w=(1-p)*(1-q),v=p*(1-q),s=(1-p)*q,t=p*q
      for(let x=0;x<n;x++,k++){
        const i=i0[x],j=i1[x]
        res[k]=(1-f[x])*(grid[a+i]*w+grid[b+i]*v+grid[c+i]*s+grid[d+i]*t)
          +f[x]*(grid[a+j]*w+grid[b+j]*v+grid[c+j]*s+grid[d+j]*t)
      }
    }
    return res
  }
  function cells(scale){
    const d=new Float32Array(count).fill(1)
    for(let k=0;k<n;k+=scale)for(let j=0;j<n;j+=scale)for(let i=0;i<n;i+=scale){
      const X=i+scale*random(),Y=j+scale*random(),Z=k+scale*random()
      const x0=Math.floor(X),y0=Math.floor(Y),z0=Math.floor(Z),m=1/(scale*scale)
      for(let z=z0-scale;z<=z0+scale;z++)for(let y=y0-scale;y<=y0+scale;y++){
        const sq=(y-Y)**2+(z-Z)**2
        if(sq>=scale*scale)continue
        const row=(z&63)*nn+(y&63)*n
        for(let x=x0-scale;x<=x0+scale;x++){
          const idx=row+(x&63)
          d[idx]=Math.min(d[idx],(sq+(x-X)**2)*m)
        }
      }
    }
    for(let i=0;i<count;i++)d[i]=1-Math.sqrt(d[i])
    return d
  }
  const a=value(8),b=value(16),c=value(32),d=value(64),e=cells(8),f=cells(4)
  for(let i=0;i<count;i++){
    data[4*i]=255*(.608*a[i]+.255*b[i]+.137*c[i])
    data[4*i+1]=255*(.68*e[i]+.32*f[i])
    data[4*i+2]=255*(.45*b[i]+.32*c[i]+.23*d[i])
    data[4*i+3]=255*(.34*a[i]+.39*e[i]+.27*b[i])
  }
  const tex=new T.Data3DTexture(data,n,n,n)
  tex.name='Maritime turbulence'
  tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

const vertexShader=`
varying vec3 rayDir;
varying vec4 projected;
void main(){
  rayDir=position;
  projected=projectionMatrix*vec4(mat3(viewMatrix)*rayDir,1.);
  gl_Position=projected.xyww;
}
`
const volume=`
uniform highp sampler3D field;
uniform vec3 toSun;
uniform float clockAir;/*@desktop*/${globalThis.spaceuVisuals?`
uniform float maritime;
#if STEPS > 42
  uniform int cloudSteps;
  uniform float cloudDetail;
#endif`:''}/*@end*/
varying vec3 rayDir;
varying vec4 projected;
float satA(float x){return clamp(x,0.,1.);}
float interleave(vec2 xy){
  return fract(52.982*.999991*fract(dot(xy,vec2(.06711056,.00583715))));
}
vec4 turb(vec3 p){return textureLod(field,p,0.);}
float cloudShape(vec3 p){
  vec4 w=turb(vec3(.026*p.x,.192,.033*p.z)+vec3(.165,0.,.632));
  float y=p.y-.915-.17*(w.b-.5);
  float top=.66+1.25*w.r;
  float cloudBank=smoothstep(-.085,.038,y)*(1.-smoothstep(.115,top,y));
  vec3 q=p*vec3(.085,.104,.104);
  q.x-=.036*y;
  vec4 t=turb(q+vec3(.364,.188,.217));
  float base=.41*t.r+.34*t.g+.25*t.a+.48*(w.r-.5)+.11*(w.g-.455);
/*@desktop*/${globalThis.spaceuVisuals?`
  // Fractured maritime cumulus on the same advected density field used for
  // the reflected sky and the shadow map. Keep gaps for direct sun.
  vec4 convection=turb(p.zxy*vec3(.056,.063,.096)+vec3(.29,.43,.2));
  base+=-.143+.002*maritime+.17*(convection.r-.5)+.055*(convection.g-.5);
  base+=.014*cloudBank*(1.-smoothstep(.32,1.,y));
  `:''}/*@end*/  return base+.32*(cloudBank-1.)-.548;
}
float shadowAir(vec3 point){
  float a=satA((cloudShape(point+toSun*.115)-.02)*6.);
  float b=satA((cloudShape(point+toSun*.367)-.018)*6.);
  float c=satA((cloudShape(point+toSun*.827)-.024)*6.);
  return exp(-1.38*a-2.2*b-2.6*c);
}
// Front-to-back Beer-Lambert integration. RGB stores ambient, sun, and
// haze weighted integrals; A holds true opacity for attenuation of the disk.
vec4 clouds(vec3 d){
  if(d.y<.009/*@desktop*/${globalThis.spaceuVisuals?'&&(d.y>-.009||cameraPosition.y<865.)':''}/*@end*/)return vec4(0.);
  vec3 eye=cameraPosition*.001;
  eye.xz-=vec2(.012,-.0035)*clockAir;
  float nearD=max(0.,(.745-eye.y)/d.y),farD=min(39.,(2.86-eye.y)/d.y);
/*@desktop*/${globalThis.spaceuVisuals?`
  if(d.y<0.){
    nearD=max(0.,(2.79-eye.y)/d.y);
    farD=min(33.,(.745-eye.y)/d.y);
  }
  `:''}/*@end*/  if(farD<=nearD)return vec4(0.);
  float ds=(farD-nearD)/float(STEPS);/*@desktop*/${globalThis.spaceuVisuals?`
  #if STEPS > 42
  int countAir=cloudSteps;
  ds=(farD-nearD)/float(countAir);
  #endif`:''}/*@end*/
  float dist=nearD+ds*(.19+.62*interleave(gl_FragCoord.xy));/*@desktop*/${globalThis.spaceuVisuals?`
  // Vary the stratified offset along each ray. Sampling every ray at
  // coherent altitudes draws horizontal bands across distant cloud edges.
  float jitter=interleave(gl_FragCoord.xy);
  #ifdef STAGGERED_CLOUDS
    // Shift the low-discrepancy sequence by 1/8 at 60 Hz only when
    // wind-compensated history is available to integrate across frames.
    jitter=fract(jitter+fract(clockAir*7.5));
  #endif
  dist=nearD;
  `:''}/*@end*/
  vec3 accum=vec3(0.);
  float trans=1.;
  for(int i=0;i<STEPS;i++,dist+=ds){/*@desktop*/${globalThis.spaceuVisuals?`
    #if STEPS > 42
    if(i>=countAir)break;
    #endif`:''}/*@end*/
    vec3 p=eye+d*dist;/*@desktop*/${globalThis.spaceuVisuals?`
    float shift=fract(jitter+.61803399*float(i));
    p+=d*(ds*(.11+.78*shift));
    `:''}/*@end*/
    p.y+=dist*dist*.0000785;
    float profile=cloudShape(p);
    if(profile<-.113)continue;
    vec4 erode=turb(p.zxy*vec3(.394,.421,.324)+vec3(.182,.619,.118));
    vec4 detail=turb(p*1.461+vec3(.46,.5,.74));
    float cut=dot(erode.rga,vec3(.17,.2,.13))-.237+.145*(detail.a-.493);/*@desktop*/${globalThis.spaceuVisuals?`
    #if STEPS > 42
    // Erode nearby edges only where the ray step can resolve the vortices.
    float resolved=cloudDetail*(1.-smoothstep(.050,.176,ds));
    if(resolved>.01){
      vec4 curls=turb(p.yzx*vec3(2.71,3.13,2.86)+.12*detail.bgr);
      cut+=resolved*(.083*(curls.g-.50)+.046*(curls.r-.50));
    }
    #endif`:''}/*@end*/
    float rho=satA((profile+.72*cut-.025)*5.1);/*@desktop*/${globalThis.spaceuVisuals?`
    // Integrate fine erosion over the pixel footprint towards the horizon.
    rho=satA((profile+mix(.77,.31,smoothstep(.09,.36,ds))*cut-.025)*5.1);
    #if STEPS > 42
    // With long ray segments a sharp density threshold misses wisps
    // between samples. Preserve their optical depth at shallow angles.
    if(d.y>0.&&cloudDetail>.01){
      float footprint=smoothstep(.045,.355,ds);
      float soft=satA((profile+mix(.77,.71,footprint)*cut-mix(.0233,.0194,footprint))*5.1);
      rho=mix(rho,soft,cloudDetail);
    }
    #endif
    `:''}/*@end*/
    if(rho<.008)continue;
    float absorbed=1.-exp(-rho*ds*10.8);
    float height=satA((p.y-.77)*.765);
    float light=shadowAir(p)*exp(-.54*rho);/*@desktop*/${globalThis.spaceuVisuals?`
    #if STEPS > 42
    // Resolve the sunward rim and a little indirect light in the upper cloud.
    if(cloudDetail>.01){
      float edge=satA((profile-cloudShape(p+toSun*.063))*8.);
      light+=cloudDetail*(.29*edge*sqrt(light)+.042*height*(1.-light));
    }
    #endif`:''}/*@end*/
    float haze=exp(-dist*.075);/*@desktop*/${globalThis.spaceuVisuals?`
    if(d.y<0.)haze=1.;
    `:''}/*@end*/
    accum+=trans*absorbed*haze*vec3(height,light,1.);
    trans*=1.-absorbed;
    if(trans<.012)break;
  }
/*@desktop*/${globalThis.spaceuVisuals?`
  accum*=vec3(1.2,1.05,1.27);
  accum.z=min(accum.z,1.-trans);
  if(d.y<0.)return vec4(accum,1.-trans)*smoothstep(.018,.135,-d.y);
  `:''}/*@end*/  return vec4(accum,1.-trans)*smoothstep(.018,.091,d.y);
}
`
const resolve=`
uniform sampler2D rayBuffer;
uniform bool cached;
uniform vec3 horizonAir;
float phaseMie(float angle,float g){
  float x=1.+g*g-2.*g*angle;
  return (1.-g*g)/(x*sqrt(x));
}
// Approximate optical depth through a curved atmosphere. The horizon is
// shared with the landscape to avoid a seam at the end of the geometry.
vec3 scatterSky(vec3 d,float mu){
  float h=max(0.,d.y);
  float mass=1./(h+.50572*pow(6.07995+57.296*h,-1.6364));
  vec3 rayleigh=(1.-exp(-vec3(.025,.077,.19)*mass))*(.593+.176*mu*mu);
  vec3 sky=rayleigh*vec3(.78,.925,.97)+vec3(.013,.023,.039);
  float low=.72*exp(-10.55*h)+.28*exp(-49.*h);
  float side=pow(max(0.,mu),4.);
  vec3 color=mix(sky,horizonAir,low);
  color+=smoothstep(0.,.044,h)*(
    vec3(1.,.49,.192)*(.019*phaseMie(mu,.786)+.010*phaseMie(mu,.924))
    +vec3(.71,.201,.046)*side*exp(-6.9*h));
/*@desktop*/${globalThis.spaceuVisuals?`
  // Daylight over the Gulf. Longer optical paths desaturate the horizon.
  vec3 dome=mix(vec3(.104,.185,.300),vec3(.05,.104,.171),smoothstep(.09,.73,h));
  // Forward haze turns silver near the sun, falling off towards the
  // zenith. Retain the blue across the clearer leeward sky.
  float forward=pow(max(.0,.5+.5*mu),4.);
  dome*=mix(vec3(1.),vec3(.81,.96,.93),maritime);
  dome+=vec3(.153,.156,.145)*forward;
  dome+=maritime*vec3(.17,.186,.173)*forward;
  color=mix(horizonAir,dome,1.-exp(-h*(14.7-5.4*forward)));
  color+=vec3(.82,.841,.86)*(.023*phaseMie(mu,.72)+.004*phaseMie(mu,.91))*smoothstep(0.,.18,h);
  vec3 cusp=turb(vec3(d.xz*1.36+vec2(h*3.1,.2),h*4.3)).rgb;
  float heightMist=(h-.048-.045*(cusp.x-.47))*36.;
  float mist=exp(-heightMist*heightMist);
  color=mix(color,vec3(.427,.47,.529),mist*.49*smoothstep(.23,.68,cusp.r+.38*cusp.b-.19));
  `:''}/*@end*/  return color;
}
// Sheared upper tropospheric streamers crossing the camera ray at 7.8 km.
float cirrus(vec3 d){
  if(d.y<.038)return 0.;
  float h=7.8-cameraPosition.y*.001;
  float t=2.*h/(d.y+sqrt(d.y*d.y+2.*h/6371.));
  vec2 p=cameraPosition.xz*.001+d.xz*t-vec2(.027,-.005)*clockAir;
  p=mat2(.884,.467,-.467,.884)*p;
  vec4 bank=turb(vec3(p*.0087,.546));
  vec2 w=p*vec2(.019,.063);
  w.y+=.16*bank.g+.129*bank.r+.073*turb(vec3(.021*p,.435)).r;
  vec4 a=turb(vec3(w,.283)),b=turb(vec3(w*2.8,.757));
  float fibers=.49*a.r+.24*a.b+.17*b.r+.1*b.b;
  return .116*smoothstep(.49,.82,fibers+.41*bank.r-.208)*smoothstep(.035,.18,d.y);
}
void main(){
  vec3 d=normalize(rayDir);
  float mu=clamp(dot(d,toSun),-1.,1.);
  float s=length(d-toSun);
  vec2 uv=.5*projected.xy/projected.w+.5;
  vec4 v;
  if(cached){
    // Resolve the stochastic steps before drawing a high-resolution sun.
    vec2 q=.94/vec2(textureSize(rayBuffer,0));/*@desktop*/${globalThis.spaceuVisuals?'q*=.83;':''}/*@end*/
    vec2 p=vec2(q.x,-q.y),u=vec2(q.x*1.6,0.),w=vec2(0.,q.y*1.6);
    v=.20*texture2D(rayBuffer,uv);
    v+=.128*(texture2D(rayBuffer,uv+q)+texture2D(rayBuffer,uv-q)+texture2D(rayBuffer,uv+p)+texture2D(rayBuffer,uv-p));
    v+=.072*(texture2D(rayBuffer,uv+u)+texture2D(rayBuffer,uv-u)+texture2D(rayBuffer,uv+w)+texture2D(rayBuffer,uv-w));
  }
  else v=clouds(d);
  vec3 sky=scatterSky(d,mu);
  float ice=cirrus(d);
  float facing=pow(max(0.,mu),6.);/*@desktop*/${globalThis.spaceuVisuals?`
  ice*=.59-.23*maritime;
  `:''}/*@end*/
  sky=mix(sky,vec3(1.01,.917,.814)+facing*vec3(.71,.38,.13),ice);
  vec3 shadow=vec3(.121,.143,.181)+vec3(.123,.083,.043)*facing;
  vec3 ambient=vec3(.224,.305,.437);
  vec3 sunlight=vec3(1.87,1.003,.475)*(.82+.23*phaseMie(mu,.72));
  vec3 result=sky*(1.-v.z)+shadow*v.z+ambient*v.x+sunlight*v.y;
/*@desktop*/${globalThis.spaceuVisuals?`
  vec3 underside=vec3(.195,.223,.278)+vec3(.12,.105,.10)*facing;
  vec3 scattered=vec3(.289,.354,.428)*v.x;
  vec3 sunbeam=vec3(1.29,1.18,1.04)*(.72+.216*phaseMie(mu,.665))*v.y;
  vec3 silver=vec3(1.25,1.06,.964)*pow(max(0.,mu),14.)*v.a*(1.-v.a);
  result=sky*(1.-v.z)+underside*v.z+scattered+sunbeam+silver;
  `:''}/*@end*/  float glow=(1.-v.a)*(1.-v.a);
  float disk=1.-smoothstep(.0042,.0065,s);
  result+=vec3(1.,.567,.174)*glow*(1.-.77*ice)*(20.*disk+1.7*exp(-31.*s));
  result+=vec3((interleave(gl_FragCoord.xy)-.5)*.003);
  gl_FragColor=vec4(max(result,vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export function makeAir(scene,renderer,sunDir){
  const horizon=/*@desktop*/globalThis.spaceuVisuals?new T.Color(.421,.49,.561):/*@end*/new T.Color(1.09,.623,.335)
  const small=typeof navigator!=='undefined'&&navigator.maxTouchPoints>1
  const shared={
    field:{value:airNoise()},clockAir:{value:0},toSun:{value:sunDir.clone().normalize()}
  }
/*@desktop*/  if(globalThis.spaceuVisuals){
    shared.cloudSteps={value:42}
    shared.maritime={value:0}
    shared.cloudDetail={value:0}
  }
/*@end*/  const tex=new T.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false})
  tex.texture.name='Cloud irradiance + opacity'
  const box=new T.BoxGeometry(2,2,2)
  function add(parent,fragmentShader,uniforms,steps,isVolume=false){
    const mat=new T.ShaderMaterial({name:isVolume?'Cloud light integration':'Aerial perspective',
      defines:{STEPS:steps}, uniforms, vertexShader, fragmentShader:volume+fragmentShader,
      side:T.BackSide,depthWrite:false,depthTest:!isVolume,toneMapped:!isVolume})
    const mesh=new T.Mesh(box,mat)
    mesh.name=mat.name;mesh.frustumCulled=false;mesh.renderOrder=10000
    parent.add(mesh)
    return mesh
  }
  const layer=new T.Scene()
  add(layer,'void main(){gl_FragColor=clouds(normalize(rayDir));}',shared,/*@desktop*/globalThis.spaceuVisuals?64:/*@end*/small?22:42,true)
  const cached={value:false},sky=add(scene,resolve,{...shared,rayBuffer:{value:tex.texture},cached,horizonAir:{value:horizon}},21)
  const res=new T.Vector2()
/*@desktop*/  const overflight=globalThis.spaceuVisuals?.makeOverflight?.(T,scene,box,vertexShader,tex.texture)
  const temporal=globalThis.spaceuVisuals?.makeCloudHistory?.(T,renderer,volume,shared,tex)
/*@end*/  let main=null
  sky.onBeforeRender=(r,s,camera)=>{
    cached.value=camera===main
  }
  function update(time,camera/*@desktop*/,stage/*@end*/){
    main=null;shared.clockAir.value=time
    if(camera.isPerspectiveCamera){
      camera.updateMatrixWorld()
      const m=camera.matrixWorld.elements,p=camera.projectionMatrix.elements
      const top=-m[9]+(Math.abs(m[1])+m[1]*p[8])/p[0]+(Math.abs(m[5])+m[5]*p[9])/p[5]
      if(/*@desktop*/!overflight?.(camera)&&/*@end*/top<.009)return
    }
    main=camera
    renderer.getDrawingBufferSize(res)
    /*@desktop*/if(globalThis.spaceuVisuals){
      // Keep the expensive pass independent of display density. The sky
      // reflection probes and the ground shadow cache keep their fixed taps.
      const v=globalThis.spaceuVisuals
      const scale=Math.min(1,Math.max(.55,v?.scale??1))
      const budget=v?.profile==='high'?64:v?.profile==='low'?26:46
      shared.cloudSteps.value=Math.max(20,Math.round(budget*scale))
      shared.cloudDetail.value=Math.min(1,Math.max(0,(shared.cloudSteps.value-26)/30))
    }
    /*@end*/const ratio=/*@desktop*/globalThis.spaceuVisuals
      ?Math.min(.79,Math.sqrt((globalThis.spaceuVisuals?.cloudPixels??291600)/(res.x*res.y)))
      :/*@end*/Math.min(.57,Math.sqrt((small?115000:291600)/(res.x*res.y)))
    /*@desktop*/if(globalThis.spaceuVisuals)
      tex.setSize(Math.max(1,Math.floor(res.x*ratio)),Math.max(1,Math.floor(res.y*ratio)))
    else /*@end*/tex.setSize(Math.max(1,Math.round(res.x*ratio)),Math.max(1,Math.round(res.y*ratio)))
    const old=renderer.getRenderTarget()
/*@desktop*/    if(temporal){
      const v=globalThis.spaceuVisuals
      sky.material.uniforms.rayBuffer.value=temporal(camera,stage,time,layer,v.profile==='high'&&v.scale>.7)
    }else{
/*@end*/    renderer.setRenderTarget(tex)
    renderer.render(layer,camera)
/*@desktop*/    }
/*@end*/    renderer.setRenderTarget(old)
  }
  // Trace sunlight through the same cloud density as the visible sky.
  // Since the field advects as a whole the ground only needs to translate
  // this cache. A 9 km square is sufficient for the visible tidal flats.
  const size=/*@desktop*/globalThis.spaceuVisuals?1024:/*@end*/small?180:336
  const shade=new T.WebGLRenderTarget(size,size,{depthBuffer:false,stencilBuffer:false,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false})
  shade.texture.name='Sun transmittance over the coastal plain'
  const skyPlate=new T.Scene()
  const sheet=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:shared,toneMapped:false,depthTest:false,depthWrite:false,defines:{STEPS:16},
    vertexShader:`varying vec2 km;
      void main(){ km=position.xy*4.5;/*@desktop*/${globalThis.spaceuVisuals?'km=position.xy*14.;':''}/*@end*/ gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:volume+`
      varying vec2 km;
      void main(){
        float opacitySum=0.;
        for(int i=0;i<16;i++){
          float y=.77+.11*float(i);
          vec3 point=vec3(km.x,0.,km.y)+toSun*(y/toSun.y);
          float f=cloudShape(point);
          /*@desktop*/${globalThis.spaceuVisuals?'f+=.046;':''}/*@end*/opacitySum+=smoothstep(-.022,.098,f);
        }
        float trans=exp(-opacitySum*.52);
        gl_FragColor=vec4(trans,trans,trans,1.);
      }`
  }))
  sheet.frustumCulled=false;skyPlate.add(sheet)
  const previous=renderer.getRenderTarget()
  renderer.setRenderTarget(shade)
  renderer.render(skyPlate,new T.OrthographicCamera(-1,1,1,-1,.1,2))
  renderer.setRenderTarget(previous)
/*@desktop*/  if(globalThis.spaceuVisuals){
    // The flight uses four fixed coastal sun positions. Prepare the water's
    // reflected sky and the matching shadow field together, once per epoch.
    const epochs=new Map(),dome=new T.Scene()
    dome.add(sky.clone())
    function setSun(dir,epoch,initial){
      shared.toSun.value.copy(dir)
      shared.maritime.value=dir.y>.55?1:0
      if(!epoch)return [initial.texture,shade.texture]
      if(!epochs.has(epoch)){
        const shadow=shade.clone()
        const cube=new T.WebGLCubeRenderTarget(initial.width,{type:initial.texture.type,
          generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
        const before=renderer.getRenderTarget(),clock=shared.clockAir.value,wasCached=cached.value
        try{
          shared.clockAir.value=0
          cached.value=false
          renderer.setRenderTarget(shadow)
          renderer.render(skyPlate,new T.OrthographicCamera(-1,1,1,-1,.1,2))
          new T.CubeCamera(.4,52000,cube).update(renderer,dome)
          epochs.set(epoch,[cube.texture,shadow.texture])
        }finally{
          shared.clockAir.value=clock
          cached.value=wasCached
          renderer.setRenderTarget(before)
        }
      }
      return epochs.get(epoch)
    }
    return {update,overflight,horizon,cloudLight:shade.texture,setSun}
  }
/*@end*/  sheet.material.dispose();sheet.geometry.dispose()
  return {update,horizon,cloudLight:shade.texture}
}

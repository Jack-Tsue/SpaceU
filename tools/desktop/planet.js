import {cameraEpoch,solarVector,track} from './geography.js'
import {missionTime} from '../../src/clock.js'

const clamp=x=>Math.min(1,Math.max(0,x))
export function orbitLighting(globe,stage,s,post,drift,dir){
  const u=globe.material.uniforms
  const epoch=stage===5?cameraEpoch(stage,s,post):missionTime(s)
  const frame=track(stage,drift,epoch)
  u.earthFrame.value.fromArray(frame)
  dir.fromArray(solarVector(frame,epoch))
  u.solar.value.copy(dir)
  u.leg.value=stage
  const horizon=Math.sqrt(1-(6371/(6371+s.h*.001))**2)
  const daylight=clamp((dir.y+horizon+.017)/.034)
  u.daylight.value=daylight
  return daylight
}

// Observer, cloud-top shell and sea level share one local tangent frame.
// Azimuth/elevation are recomputed from the pad epoch and the subvehicle
// point. There is no sun or star field baked into the camera image.
export const orbitalSky=`
uniform sampler2D earthAlbedo,nightAtlas,gulf,laguna,turbulence;
uniform float alt,leg,daylight;
uniform mat3 earthFrame;
uniform vec3 solar;
varying vec3 ray;
const float R=6371.;
const vec2 radiansPerTurn=vec2(6.283185307,3.141592654);
float sat(float t){return clamp(t,0.,1.);}
vec2 coordinates(vec3 p){
  vec3 e=normalize(earthFrame*p);
  return .5+vec2(atan(e.y,e.x),asin(clamp(e.z,-1.,1.)))/radiansPerTurn;
}
float shellDistance(vec3 dir,float height){
  float h=alt-height;
  float q=h*(2.*R+alt+height);
  float b=-(R+alt)*dir.y;
  return q/max(.0001,b+sqrt(max(0.,b*b-q)));
}
vec3 pointAt(vec3 dir,float d){
  return normalize(vec3(0.,R+alt,0.)+d*dir);
}
vec3 field(vec2 q,float bias,bool diffuse){
  mat2 spin=mat2(.730,.683,-.683,.730);
  vec4 air=texture2D(turbulence,q*.085);
  q+=air.rg*.315;
  vec4 a=texture2D(turbulence,spin*q*.59);
  vec4 b=texture2D(turbulence,q*2.53+.173*a.rg);
  // The finest two octaves average out through the cloud layer, especially
  // in the shadow projected onto land and in the dim view of city lights.
  if(diffuse){
    float avg=.371*air.g+.315*a.r+.17*b.g+.072;
    float cover=smoothstep(.483,.584,avg+bias);
    return vec3(max(cover,.27*smoothstep(.52,.66,.63*air.r+.12+.13*b.g)),avg,0.);
  }
  vec4 c=texture2D(turbulence,spin*q*8.63+.113*b.gb);
  vec4 d=texture2D(turbulence,q*28.1+.19*c.rg);
  float w=.371*air.g+.315*a.r+.17*b.g+.088*c.r+.056*d.b;
  float t=smoothstep(.488,.579,w+bias);
  float cirrus=smoothstep(.521,.66,.63*air.r+.24*c.b+.13*b.g)*.27;
  return vec3(max(cirrus,t),w,.51*(b.a-.5)+.65*(c.g-.5)+.33*(d.b-.5));
}
void main(){
  vec3 dir=normalize(ray);
  float cosine=dot(dir,solar);
  float limb=-sqrt(alt*(2.*R+alt))/(R+alt);
  float offset=dir.y-limb;
  float h=max(0.,(R+alt)*sqrt(max(0.,1.-min(0.,dir.y)*min(0.,dir.y)))-R);
  float above=smoothstep(-.00075,.00075,offset);
  float daylightSky=daylight*exp(-alt*.058);
  vec3 space=vec3(.00042,.00082,.00144);
  float phase=pow(max(0.,cosine),9.);
  if(leg==3.)space+=vec3(.003,.0068,.014);
  space+=daylightSky*(vec3(.085,.255,.573)+vec3(.177,.201,.22)*phase);
  // Optical thickness of tangent rays decreases rapidly above the tropopause.
  vec3 edgeNormal=pointAt(dir,max(0.,-(R+alt)*dir.y));
  float lit=smoothstep(-.17,.09,dot(edgeNormal,solar));
  float thin=exp(-h*.116),dense=exp(-h*.29);
  vec3 sky=(vec3(.025,.18,.68)*thin+vec3(.289,.462,.66)*dense)*lit;
  sky+=vec3(.036,.075,.145)*thin*(1.-lit)*.046;
  sky+=vec3(.81,.65,.48)*phase*thin*lit;
  sky+=vec3(.053,.231,.28)*exp(-abs(h-86.)*.079)*.018*(1.-daylight);
  vec3 col=space+sky;
  if(offset<.001){
    float t=shellDistance(dir,0.);
    vec3 p=pointAt(dir,t);
    vec2 uv=coordinates(p);
    float localDay=dot(p,solar);
    float day=smoothstep(-.112,.092,localDay);
    float cosineView=sat(-dot(dir,p));
    float rim=pow(1.-cosineView,2.85);
    vec2 ux=dFdx(uv),uy=dFdy(uv);
    ux.x-=round(ux.x);uy.x-=round(uy.x);
    vec3 atlas=vec3(0.);
    vec2 province=(uv-.5)*vec2(360.,180.);
    vec2 texel=(province-vec2(-100.16,23.))/6.;
    float mask=1.-smoothstep(.37,.5,max(abs(texel.x-.5),abs(texel.y-.5)));
    if(mask<1.)atlas=textureGrad(earthAlbedo,uv,ux,uy).rgb;
    if(mask>0.){
      vec2 scale=vec2(60.,30.);
      atlas=mix(atlas,textureGrad(gulf,clamp(texel,vec2(.001),vec2(.999)),ux*scale,uy*scale).rgb,mask);
    }
    // Share the same 10 m Sentinel-2 patch as the low flight camera.
    // Earth-fixed tangent metres retain precision close to the shoreline.
    // Convergence is about .81 degrees east of grid north in zone 14N.
    vec3 fixedPoint=earthFrame*p;
    vec2 eastSouth=vec2(dot(fixedPoint,vec3(.992201959,-.124640576,0.)),
      dot(fixedPoint,vec3(-.054632967,-.434906016,-.898816998)))*6371000.;
    vec2 meters=mat2(.999901,-.01408,.01408,.999901)*eastSouth;
    vec2 patchUV=(meters+vec2(20341.,20397.))/40960.;
    patchUV.y=1.-patchUV.y;
    float tile=1.-smoothstep(.392,.495,max(abs(patchUV.x-.5),abs(patchUV.y-.5)));
    vec2 dx=dFdx(patchUV),dy=dFdy(patchUV);
    if(tile>.001&&leg==2.){
      vec3 local=textureGrad(laguna,clamp(patchUV,vec2(.002),vec2(.998)),dx,dy).rgb;
      atlas=mix(atlas,local*.947,tile);
    }
    float water=smoothstep(.0015,.032,atlas.b-atlas.r);
    vec3 surface=mix(atlas*vec3(.85,.97,1.),vec3(.002,.013,.064)+atlas*vec3(.181,.303,.561),water);
    float glint=max(0.,dot(reflect(dir,p),solar));
    surface+=vec3(1.,.955,.87)*water*(.163*pow(glint,82.)+1.17*pow(glint,432.));
    // Geographic advection and a separate cloud altitude give true parallax
    // between cloud tops, the shadows underneath them and the coastline.
    float height=min(alt*.71,5.4);
    vec2 c=coordinates(pointAt(dir,shellDistance(dir,height)));
    vec2 q=(c-.5)*vec2(64.,36.);
    float bias=leg==6.?-.054:leg==5.?-.018:-.077;
    vec3 cloud=field(q,bias,day<.001);
    // At night the directional-light term is zero. Over the surveyed
    // Gulf the MODIS plate already contains the larger cloud shadows.
    vec3 shade=cloud;
    if(localDay>0.&&(!(leg==2.||leg==3.)||mask<.98)){
      // Intersect the ray to the sun with the cloud shell. Keep the
      // projected shadow in the Earth frame when the vehicle rolls.
      float delta=height*(2.*R+height);
      float proj=R*localDay;
      float distanceToBank=delta/(proj+sqrt(proj*proj+delta));
      vec2 where=coordinates(R*p+solar*distanceToBank);
      shade=field((where-.5)*vec2(64.,36.),bias,true);
    }
    if(leg==2.||leg==3.)cloud.x*=1.-.92*mask;
    float shadow=shade.x*(1.-.89*mask)*smoothstep(0.,.08,localDay);
    float direct=clamp((cloud.y-shade.y)*9.+cloud.z+.46,0.,1.);
    float tone=.83+.41*max(0.,localDay);
    vec3 bank=mix(vec3(.256,.371,.56),vec3(1.25,1.28,1.33),direct)*tone;
    vec3 ground=mix(surface*(1.-.55*shadow),bank,cloud.x*.963);
    float air=sat((1.-exp(-t*.00071))*(1.-.53*cosineView));
    vec3 rayleigh=mix(vec3(.016,.081,.29),vec3(.11,.262,.603),rim);
    ground=ground*mix(.68,1.12,sat(localDay*1.64));
    ground=mix(ground,rayleigh,air*.72);
    float close=1.-smoothstep(3.,24.,alt);
    float boundary=1.-exp(-t*.037);
    ground=mix(ground,vec3(.342,.474,.701),rim*mix(.5,.21,close));
    ground=mix(ground,vec3(.272,.36,.474),close*boundary*.52);
    vec3 lamp=vec3(0.);
    if(day<.999)lamp=textureGrad(nightAtlas,uv,ux,uy).rgb;
    float street=max(0.,lamp.r-.65*lamp.b-.002);
    vec3 night=vec3(.0012,.0038,.0093)+surface*vec3(.006,.016,.043);
    night+=street*vec3(3.28,1.87,.58)*(1.-cloud.x*.88);
    night+=vec3(.0032,.0069,.0156)*cloud.x;
    vec3 planet=mix(night,ground,day)+sky*rim*.33;
    col=mix(planet,col,above);
  }
  if(leg==2.)col=mix(col,vec3(.37,.478,.593),
    exp(-abs(offset)*24.)*(1.-smoothstep(2.,24.,alt)));
  float d=length(dir-solar);
  col+=vec3(1.,.944,.86)*daylight*above*(.074*exp(-12.*d)+.81*exp(-79.*d)+40.*(1.-smoothstep(.004,.0052,d)));
  gl_FragColor=vec4(max(col,vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

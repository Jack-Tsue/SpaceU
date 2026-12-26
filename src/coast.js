import {habitat} from './marsh.js'
import {waterVS,waterFragment,makeSpectrum} from './ocean.js'
import * as T from 'three'
import {axes} from './axes.js'
import {loadTexture,upgradeMaps} from './graphics.js'

// Y is height in metres relative to launch mount datum. The shore and islands
// come from a common elevation field so the sea cuts the actual terrain mesh.
const {min,max,cos,sin,floor}=Math
const mix=(a,b,t)=>a+(b-a)*t
function smooth(lo,hi,x){
 const t=max(0,min(1,(x-lo)/(hi-lo)))
 return t*t*(3-2*t)
}
import {unpack,endSurvey,tide,curvature,relief} from './survey.js'
export {relief}
function generator(s){return ()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)}
const rand=generator(4077)
const table=Float32Array.from({length:65536},()=>rand()*2-1)
function n(x,z){
 let i=floor(x),j=floor(z),u=x-i,v=z-j
 u=u*u*(3-2*u);v=v*v*(3-2*v)
 const a=i&255,b=(i+1)&255,c=(j&255)<<8,d=((j+1)&255)<<8
 return mix(mix(table[a+c],table[b+c],u),mix(table[a+d],table[b+d],u),v)
}
function grainMap(){
 const a=new Uint8Array(256*256*4)
 for(let j=0;j<256;j++)for(let i=0;i<256;i++){
   const k=(j*256+i)*4
   a[k]=128+127*n(i,j);a[k+1]=128+127*n(91+j,53-i)
   a[k+2]=128+127*n(i-88,j+347);a[k+3]=255
 }
 const tex=new T.DataTexture(a,256,256)
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.needsUpdate=tex.generateMipmaps=true
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
 return tex
}
function grid(axis,water,zAxis,depths,region/*@desktop*/,sun,survey/*@end*/){
 const side=axis.length,rows=zAxis.length,count=side*rows,p=new Float32Array(3*count),data=new Float32Array(3*count),indices=new Uint32Array(6*(side-1)*(rows-1))
 let k=0,f=0
 for(const z of zAxis)for(const x of axis){
   const level=tide+curvature(x,z)
   const [surveyY,beach,cover,clearing]=water?[0,region[k*3],0,region[k*3+2]]:/*@desktop*/survey?survey.extend(x,z,level,relief(x,z)):/*@end*/relief(x,z)
   if(!water){
     // The edge of the lidar tile can be a discontinuity of over a metre
     // at sea level. Blend a narrow, smooth foreshore across that step.
     const beachBlend=1-smooth(7,19,Math.abs(beach))
     const slope=.044+beach*.029+.051*n(z*.045,x*.05)+.013*n(z*.29,x*.21)
     const h=mix(surveyY,level+slope,beachBlend)
     depths[k]=level-h
     p[k*3+1]=h
   }else p[k*3+1]=level
   p[k*3]=x;p[k*3+2]=z
   data[k*3]=beach;data[k*3+1]=water?depths[k]:cover;data[k*3+2]=clearing
   if(k%side&&k>=side){
     const j=k-side-1
     /*@desktop*/let hidden=false
     if(survey){
       // Skip the buried shelf and the transparent mesh over fully
       // surveyed inland water. Keep entire transition cells at both edges.
       const a=data[3*j],b=data[3*(k-1)],c=data[3*(j+1)]
       hidden=water?min(a,b,c,beach)>128&&(x< -2060||axis[k%side-1]>2060||z< -2060||p[3*j+2]>2060)
                   :max(a,b,c,beach)< -42
     }
     if(!hidden)
     /*@end*/if(!water||max(data[3*j+1],data[3*k+1],data[3*(k-1)+1],data[3*(j+1)+1])>(beach<26?-.35:-.08)){
       indices[f++]=j;indices[f++]=k-1;indices[f++]=j+1;indices[f++]=k-1;indices[f++]=k;indices[f++]=j+1
     }
   }
   k++
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('region',new T.BufferAttribute(data,3))
 g.setIndex(new T.BufferAttribute(indices.subarray(0,f),1))
 g.userData.columns=side;g.userData.rows=rows
 if(!water){
   g.computeVertexNormals()
   // Bent light over the dunes. Measure the horizon towards the sun and
   // local concavity at three scales without resampling the survey.
   const exposure=new Uint8Array(count*2).fill(255)/*@desktop*/
   const desktopSun=globalThis.spaceuVisuals&&sun
   const rise=desktopSun?sun.y/Math.hypot(sun.x,sun.z):0
   const lateral=desktopSun?Math.abs(sun.z/sun.x):0
   /*@end*/
   for(let j=6;j<rows-6;j++)for(let i=6;i<side-6;i++){
     const id=j*side+i,k=id*3+1,y=p[k]
     if(data[id*3+2]>.99||y<tide-.25||Math.abs(axis[i])>4400)continue
     let cavity=0,occlusion=0
     for(let l=1;l<=6;l+=l===1?2:3){
       const dx=axis[i+l]-axis[i],dz=zAxis[j]-zAxis[j-l]
       const dif=(p[k+3*l]+p[k-3*l]-2*y)/dx+(p[k-3*l*side]+p[k+3*l*side]-2*y)/dz
       cavity+=max(0,dif)
       /*@desktop*/if(desktopSun){
         // Trace towards the desktop sun, allowing for unequal grid spacing.
         const ix=i+Math.sign(sun.x)*l
         const run=Math.abs(axis[ix]-axis[i])
         const iz=j+Math.sign(sun.z)*min(6,max(1,Math.round(lateral*run*l/dz)))
         const slope=(p[3*(ix+iz*side)+1]-y)/Math.hypot(run,zAxis[j]-zAxis[iz])
         occlusion=max(occlusion,smooth(rise-.066,rise+.074,slope))
         continue
       }
       /*@end*/const u=Math.min(6,Math.max(1,Math.round(.787*dx/dz*l)))
       const hor=(p[k+3*l-3*u*side]-y)/Math.hypot(dx,zAxis[j]-zAxis[j-u])
       occlusion=max(occlusion,smooth(.215,.395,hor))
     }
     exposure[id*2]=255*Math.exp(-.72*cavity)
     exposure[id*2+1]=255*(1-occlusion*.88)
   }
   g.setAttribute('lightPath',new T.BufferAttribute(exposure,2,true))
 }
 return g
}
const airCode=`
 uniform vec3 sunlight,horizon,localEye;
 uniform sampler2D grain,cloudLight;/*@desktop*/${globalThis.spaceuVisuals?`
 uniform float surfaceDetail;
 uniform sampler2D laguna;
 // A wave facet reflecting the Sun into the lens has this half-vector.
 // Use its slope variance for both the ocean mesh and the distant atlas.
 float sunTrack(vec3 incident){
   vec3 bisector=sunlight-incident;
   float m2=dot(bisector.xz,bisector.xz)/max(.001,bisector.y*bisector.y);
   return 7.7*exp(-m2*31.)*smoothstep(.01,.21,sunlight.y);
 }`:''}/*@end*/
 varying vec3 field,pointW;
 vec3 rough(vec2 p){return texture2D(grain,p/256.).rgb-.5;}
 /*@desktop*/${globalThis.spaceuVisuals?.coastSurvey?.surveyShader??''}/*@end*/// Large soft pools of shadow from the broken coastal cloud deck.
 float illumination(vec2 p,float t){
   vec2 pos=mat2(.813733,.581239,-.581239,.813733)*p*.001-vec2(.012,-.0035)*t;
   vec2 uv=pos/9.+.5;
   float edge=smoothstep(3.36,4.48,max(abs(pos.x),abs(pos.y)));
   float broad=texture2D(cloudLight,uv).r;
   float high=rough(pos*2.5).r;
   /*@desktop*/${globalThis.spaceuVisuals?`
   // The desktop shadow cache is 28 km across, covering the pass and bridge.
   float farEdge=smoothstep(12.8,14.,max(abs(pos.x),abs(pos.y)));
   float cloud=mix(texture2D(cloudLight,pos/28.+.5).r,.9,farEdge);
   return clamp(.15+.85*cloud+.064*high,.14,1.);`:''}/*@end*/return mix(.515+.485*broad,.86,edge)+.065*high;
 }
 vec3 haze(vec3 color,vec3 dir,float distanceToCamera){
   float solar=pow(max(0.,dot(dir,sunlight)),5.);
   vec3 tint=mix(vec3(.25,.38,.50),horizon,max(.17+.7*solar,smoothstep(7300.,18000.,distanceToCamera)));
   float depth=distanceToCamera*(.000149+solar*.000039);/*@desktop*/${globalThis.spaceuVisuals?`
   // Keep the local dunes in clear air. Forward scatter builds mainly over
   // the far shore where the line of sight traverses the marine haze.
   float path=smoothstep(750.,10000.,distanceToCamera);
   float above=smoothstep(810.,6900.,localEye.y);
   depth=distanceToCamera*(.000087+.000042*path+.000049*solar)*(1.-.824*above);
   // All surface projection now happens before BRDF lighting. The same
   // air column applies to roofs, foliage, wetland, water and shoreline.
   tint=mix(vec3(.264,.319,.372),horizon,
            max((.055+.46*solar)*(.44+.56*path),smoothstep(5600.,14500.,distanceToCamera)));`:''}/*@end*/
   vec3 t=exp(-vec3(.78,1.,1.25)*depth);
   return mix(mix(tint,color,t),horizon,smoothstep(15800.,26000.,distanceToCamera));
 }
`
const terrainVS=`
  #include <common>
  #include <shadowmap_pars_vertex>
  attribute vec3 region;
  attribute vec2 lightPath;
  varying vec2 reach;
  varying vec3 field,pointW,normalW;
  void main(){
    field=region;pointW=position;normalW=normal;reach=lightPath;
    vec3 transformedNormal=normalMatrix*normal;
    vec4 worldPosition=modelMatrix*vec4(position,1.);
    #include <shadowmap_vertex>
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const terrainFS=airCode+`
 #include <common>
 #include <packing>
 #include <shadowmap_pars_fragment>
 uniform sampler2D aerial,pad,sat,iss;/*@desktop*/${globalThis.spaceuVisuals?`
 uniform mat4 modelMatrix;
 uniform samplerCube skyCapture;
 ${globalThis.spaceuVisuals.coastSurvey?.groundDeclarations??''}
 uniform bool hasSky;`:''}/*@end*/
 uniform float uSeconds;
 varying vec2 reach;
 // Convert actual height derivatives (metres) to a surface normal in
 // terrain coordinates. The pixel footprint naturally filters close detail.
 vec3 surfaceNormal(vec3 pos,vec3 N,float h){
    vec3 tx=dFdx(pos),ty=dFdy(pos),a=cross(ty,N),b=cross(N,tx);
    float det=dot(tx,a);
    vec3 grad=(dFdx(h)*a+dFdy(h)*b)*sign(det)/max(.000001,abs(det));
    return normalize(N-grad*min(1.,.38/(length(grad)+.0001)));
 }
 varying vec3 normalW;
 float gate(vec2 uv,float margin){
   vec2 e=min(uv,1.-uv);
   return smoothstep(.001,margin,min(e.x,e.y));
 }
 float segmentDist(vec2 p,vec2 a,vec2 b){
   vec2 d=b-a;
   return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
 }
 void main(){
   vec2 p=pointW.xz;
   vec3 dir=pointW-localEye;
   float dist=length(dir);dir/=dist;
   /*@desktop*/${globalThis.spaceuVisuals?.coastSurvey?.waterFirst??''}/*@end*/vec2 nearUV=(vec2(174.6,439.6)+p/2.705)/vec2(750.,1000.);
   vec2 apronUV=(vec2(110.,268.)+p/.783)/vec2(1000.,562.);
   vec2 farUV=(vec2(754.,277.)+mat2(.995,-.103,.103,.995)*p/4.64)/vec2(976.,1000.);
   vec2 orbitUV=(vec2(587.,636.)+mat2(.815,.579,-.579,.815)*p/12.8)/vec2(758.,1000.);
   vec3 aerialSample=texture2D(aerial,nearUV,-.47).rgb;
   vec3 detail=texture2D(pad,apronUV).rgb;
   vec3 middle=texture2D(sat,farUV).rgb;
   vec3 farLand=texture2D(iss,orbitUV).rgb;
   vec3 a=rough(p*.107),b=rough(p*.51+a.rg),c=rough(p*2.31+b.rg),d=rough(p*9.51);
   float fleck=.45*a.r+.43*b.b+.37*c.g+.28*d.b;
   vec3 luma=vec3(.2126,.7152,.0722);
   vec3 base=mix(aerialSample,detail,gate(apronUV,.065));
   float lum=dot(base,luma);
   float low=pointW.y+2.415+dot(p,p)/12742000.;
   vec3 basin=rough(p*.009);
   vec3 drift=rough(p*vec2(.039,.056)+.95*basin.gb);
   float wind=rough(mat2(.090,.94,-.16,.31)*p+drift.gb*2.26).b;
   float drying=rough(p*vec2(.86,.06)+.32*a.bg).g;
   float coast=1.-smoothstep(16.,47.,field.x+drift.g*9.+a.g*3.);
   float engineering=smoothstep(.08,.94,field.z);
   float veg=(1.-engineering)*smoothstep(24.,57.,field.x)*(1.-smoothstep(.092,.30,lum))*smoothstep(.08,.54,low);
   // The aerial survey is a colour guide. Brightness extremes in the
   // industrial zone correspond to photographed roofs, shadows and cars.
   float shadowPath=min(segmentDist(p,vec2(30.,-24.),vec2(78.,-159.)),
                          segmentDist(p,vec2(365.,89.),vec2(400.,-37.)));
   float ghost=1.-smoothstep(7.,24.,shadowPath);
   float pit=1.-smoothstep(42.,65.,length(p));
   float gravel=.292+.064*drift.x+.045*a.z+.055*basin.b+.036*wind+.039*fleck;
   vec3 subgrade=vec3(1.018,.951,.832)*gravel;
   // Fine tyre polish and damp grit on the service roads.
   vec2 line=mat2(.95796,-.28693,.28693,.95796)*(p-vec2(299.,-3.));
   float access=abs(line.y-45.);
   float track=abs(abs(access-2.45)-1.);
   float road=1.-smoothstep(4.9,5.5,access+.37*c.r);
   subgrade*=1.-.21*road-.16*(1.-smoothstep(.16,.62,track+.12*d.x));
   float cleanFactor=max(ghost, max(pit, .55+.42*(1.-smoothstep(.11,.34,lum))));
   base=mix(base,subgrade,engineering*cleanFactor);
   base=mix(base,subgrade,ghost*(1.-smoothstep(.055,.32,lum))*.92);
   base*=mix(vec3(.91,.89,.85),vec3(.49,.604,.312),veg);
   middle=mix(vec3(dot(middle,luma)),middle,.26)*vec3(.84,1.04,.80);
   vec3 peripheral=mix(vec3(.102,.101,.062),min(farLand,vec3(.26)),gate(orbitUV,.13)*.88);
   vec3 soil=mix(peripheral,middle,gate(farUV,.095));
   soil=mix(soil,base,gate(nearUV,.095));/*@desktop*/${globalThis.spaceuVisuals?`
   // The regional coverage is supplied by the terrain material.
   soil=mix(vec3(.108,.105,.082),base,gate(nearUV,.095));`:''}/*@end*/
   // Strip the frozen swash and tide line out of the photo, and restore
   // the narrow band of sand according to the actual mesh elevation.
   float sandPattern=.58+.15*basin.b+.097*drift.b+.046*wind+.079*fleck;
   float duneBand=smoothstep(3.,11.,field.x+.77*wind+1.34*drift.b);
   // Shell wrack, shallow runnels and high-water lines.
   float shells=1.-smoothstep(.0,.56,abs(field.x-10.6-1.1*a.b-2.6*drift.g+.38*c.b));
   float highLine=1.-smoothstep(.1,.85,abs(field.x-15.6-2.42*drift.g+.11*wind));
   vec3 sand=vec3(.816,.668,.461)*(sandPattern+.048*drying)*mix(.68,1.,duneBand);
   sand*=1.-.36*shells*(.78+b.g+.46*c.r)-.136*highLine;
   soil=mix(soil,sand,coast);
   float wetHeight=low+.054*fleck+.034*a.r+.11*drift.x;
   float afterWash=.072*cos(.168*field.x-.825*uSeconds+.012*p.y+.37*drift.b);
   float damp=1.-smoothstep(.035,.49,wetHeight-.10*coast);
   float glaze=1.-smoothstep(.035,.157,wetHeight-(afterWash+.146)*coast);
   // Wet flats, evaporative pans, windrows and dry sand have different BRDFs.
   vec3 dry=mix(vec3(1.02,.985,.895),vec3(.72,.78,.74),damp);
   soil*=mix(dry,vec3(.55,.61,.655),glaze);
   float salt=1.-smoothstep(.035,.22,abs(wetHeight-.43+.122*basin.b+.057*drift.g));
   soil=mix(soil,soil*vec3(1.27,1.233,1.19),salt*(1.-veg)*(1.-coast));
   float micro=1.+.16*drift.g+.134*wind+.086*a.b+.31*fleck+.147*d.r;
   float corrugation=(1.-glaze)*(.0085*c.z+.011*b.g+.037*a.x+.002*d.b+.013*wind);
   float bump=(corrugation+.041*b.b*veg+.052*veg*a.g)*mix(1.,.38,engineering);/*@desktop*/${globalThis.spaceuVisuals?`
   // Terrain coordinates are metres. Stop resolving wind ripples when the
   // footprint exceeds half a ridge interval, even at grazing angles.
   float footprint=max(length(dFdx(p)),length(dFdy(p)));
   float closeDetail=surfaceDetail*(1.-smoothstep(.20,1.32,footprint));
   float ridge=sin(dot(p,vec2(3.82,.55))+4.7*a.g+1.8*b.r);
   float sandRipple=coast*(1.-glaze)*(.65+.47*drift.r)*ridge;
   float grit=mix(.31*c.b+.15*d.g,.22*b.g+.31*c.r,engineering);
   bump+=closeDetail*(.014*sandRipple+.022*grit*(1.-glaze));
   micro*=1.+closeDetail*(grit*.38+.047*sandRipple);
   // Preserve recognizable vegetation and dune relief over the middle
   // distance without sharpening the survey's baked-in vehicle shadows.
   float reliefScale=surfaceDetail*(1.-engineering)*(1.-smoothstep(850.,3600.,dist));
   micro*=1.+reliefScale*(.16*drift.b+.11*a.g-.22*(1.-reach.x));
   // Low marsh, dune grass and exposed sand follow the measured contours.
   // Retain the aerial luminance variations and the cleared service strips.
   float wild=(1.-engineering)*(1.-coast)*smoothstep(.025,.30,low);
   float lightness=dot(soil,luma);
   float sward=wild*(1.-smoothstep(.107,.253,lightness+.029*a.b-.042*drift.r));
   float clumps=.53*drift.g+.32*basin.b+.43*a.b+.22*b.g;
   float dryGrass=smoothstep(.12,1.33,low+1.65*clumps);
   vec3 leaves=mix(vec3(.84,1.03,.72),vec3(1.12,1.04,.72),dryGrass);
   soil=mix(soil,leaves*(.031+.88*lightness),.72*sward);
   soil*=1.+sward*(.38*clumps+.13*a.r-.15*(1.-reach.x));
   // Airborne views integrate many small plants and shadows per pixel.
   // Retain close relief but avoid double shading the aerial photography.
   float aerialView=smoothstep(.48,3.9,footprint);
   micro=mix(micro,1.,.37*sward*aerialView);
   // Broad windrows resolve beyond the fine photographic detail. Their
   // height feeds the same world-space gradient as the close sand ripples.
   float tuftBand=1.-smoothstep(2.,16.,footprint);
   float ridges=.42*drift.g+.69*a.b+.19*b.g;
   bump+=sward*tuftBand*(.88+.34*surfaceDetail)*ridges*(1.-.51*aerialView);
   float strand=coast*(1.-glaze);
   bump+=strand*tuftBand*(.097*wind+.17*drift.r+.079*a.g);
   soil*=mix(vec3(1.),vec3(.99,1.,1.035),strand);
   // Darken the tidal boundary, leaving a narrow glistening silt band.
   float verge=(1.-coast)*(1.-engineering)*(1.-smoothstep(.01,.29,wetHeight));
   soil*=mix(vec3(1.),vec3(.45,.63,.64),verge);
   glaze=max(glaze,.68*verge);
   ${globalThis.spaceuVisuals.coastSurvey?.groundMaterial??''}`:''}/*@end*/
   vec3 N=surfaceNormal(pointW,normalize(normalW),bump);
   vec3 direct=vec3(1.91,1.486,1.073)*max(dot(N,sunlight),0.);
   float sky=(.71+.29*N.y)*reach.x;/*@desktop*/${globalThis.spaceuVisuals?`
   direct=vec3(1.38,1.25,1.06)*max(dot(N,sunlight),0.);`:''}/*@end*/
   float shade=1.;
   #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
     DirectionalLightShadow shadow=directionalLightShadows[0];
     shade=getShadow(directionalShadowMap[0],shadow.shadowMapSize,shadow.shadowIntensity,
                     shadow.shadowBias,shadow.shadowRadius,vDirectionalShadowCoord[0]);
   #endif
   float nearPad=1.-smoothstep(58.,246.,length(p));
   float sunVisibility=illumination(p,uSeconds);
   shade*=reach.y*mix(sunVisibility,1.,max(nearPad,engineering*.96));
   float moss=(1.-engineering)*(1.-coast)*smoothstep(.21,.62,low+.12*drift.z)*veg;
   soil*=1.+(.22*b.g+.19*c.g+.18*d.r+.26*fleck+.11*drift.r)*mix(.79,.39,engineering)+moss*(b.r*.4+c.b*.21);
   vec3 lit=soil*micro*(vec3(.269,.327,.427)*sky+direct*shade);
   /*@desktop*/${globalThis.spaceuVisuals?`
   lit+=soil*micro*sky*vec3(.109,.094,.061);
   // Translucent seed heads catch the low sun at the edge of a dune.
   float backlight=pow(max(0.,dot(dir,sunlight)),4.);
   lit+=vec3(.036,.032,.015)*sward*shade*backlight*smoothstep(-.22,.29,clumps);
   // Winter salt grass, interspersed with low darker stands of scrub.
   float muted=smoothstep(125.,870.,dist)*(1.-engineering);
   vec3 winter=vec3(dot(lit,vec3(.243,.67,.087)))*vec3(1.073,.989,.91);
   lit=mix(lit,winter,.23*muted);
   `:''}/*@end*/float film=glaze*.88+damp*.10;
   vec3 reflection=reflect(dir,N);
   float schlick=.024+.80*pow(1.-clamp(dot(-dir,N),0.,1.),5.);
   float gleam=max(dot(reflection,sunlight),0.);
   vec3 zenith=mix(vec3(.203,.322,.466),horizon,exp(-max(reflection.y,0.)*6.));/*@desktop*/${globalThis.spaceuVisuals?`
   // Wet sand and the tide pools share the same sky as the Gulf. A rough
   // reflection suppresses the bright solar disk already in the glint term.
   if(hasSky && surfaceDetail>.01 && film>.06 && dist<1800.){
     vec3 ray=mat3(modelMatrix)*vec3(reflection.x,abs(reflection.y),reflection.z);
     vec3 reflectedSky=textureLod(skyCapture,ray,3.6-1.5*glaze).rgb;
     float fade=surfaceDetail*(1.-smoothstep(750.,1800.,dist))*smoothstep(.06,.49,film);
     zenith=mix(zenith,min(reflectedSky,vec3(1.65)),.79*fade);
   }`:''}/*@end*/
   lit=mix(lit,zenith,film*schlick*.71);
   lit+=film*shade*vec3(1.0,.72,.34)*(.21*pow(gleam,36.)+1.03*pow(gleam,245.));
   /*@desktop*/${globalThis.spaceuVisuals?.coastSurvey?.waterOnTerrain??''}/*@end*/gl_FragColor=vec4(haze(lit,dir,dist),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`
const waterFS=waterFragment(airCode)
// A sampler for the exact triangles supporting the vegetation. Avoids floating
// thickets above steep dunes and small islands at lower mesh resolutions.
function surface(axis,mesh,zAxis=axis){
 const cols=axis.length,a=mesh.getAttribute('position').array
 function cell(x,knots=axis){
   let i=0,j=knots.length-1
   while(i+1<j){const m=(i+j)>>1;if(knots[m]<x)i=m;else j=m}
   return i
 }
 return (x,z)=>{
   let i=cell(x),j=cell(z,zAxis),u=(x-axis[i])/(axis[i+1]-axis[i]),v=(z-zAxis[j])/(zAxis[j+1]-zAxis[j])
   const k=(i+cols*j)*3+1,A=a[k],B=a[k+3],C=a[k+cols*3],D=a[k+cols*3+3]
   return u+v<1?A+(B-A)*u+(C-A)*v:D+(C-D)*(1-u)+(B-D)*(1-v)
 }
}
// Approximate massing of the assembly area west of the pad. Ground
// footprints are picked from the regional satellite image in image pixels.
function fabrication(parent,at){
 const parts=[],dummy=new T.Object3D()
 const rnd=generator(334)
 function hall(u,v,l,w,h,angle,colour){
   const X=4.64*(u-754),Z=4.64*(v-277),x=.995*X-.103*Z,z=.103*X+.995*Z
   const theta=angle+.103
   function slab(i,j,y,a,b,c,col){
     dummy.position.set(x+i*cos(theta)-j*sin(theta),at(x,z)+y,z+i*sin(theta)+j*cos(theta))
     dummy.scale.set(a,b,c);dummy.rotation.y=-theta;dummy.updateMatrix()
     parts.push([dummy.matrix.clone(),new T.Color(col)])
   }
   slab(0,0,h*.5-1,l,h+2,w,colour)
   slab(0,0,h+.4,l+1.1,.88,w+1.1,0xcdccc6)
   if(h>50){
     for(const a of [-1,1])slab(a*l*.501,0,h*.45,1,h*.91,w*.71,0x222329)
     for(let i=-2;i<=2;i++)slab(i*l*.18,0,h*.51,1.6,h,w+1,0x81868a)
   }
   for(let j=0;j<l/21;j++)slab(l*.38-j*18,0,h+1.8,7,2,w*.55,0x9e9f9e)
 }
 hall(159,562,191,102,23,-.889,0x8a8c8b)
 hall(133,596,71,55,92,-.888,0x767d83)
 hall(119,582,69,55,90,-.888,0x717476)
 hall(145,613,51,40,75,-.888,0x726d63)
 hall(278,424,105,32,12,.48,0x88857b)
 for(const [u,v,theta] of [[94,672,-1.07],[218,463,-1.09],[258,465,-1.04],[190,521,.13],[116,636,-.92]]){
   for(let k=-2;k<=2;k++)hall(u+k*10*cos(theta),v+k*10*sin(theta),29+rnd()*13,14+rnd()*15,4+rnd()*8,theta,0xaeaaa3)
 }
 const cluster=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.85}),parts.length)
 parts.forEach(([m,c],i)=>{cluster.setMatrixAt(i,m);cluster.setColorAt(i,c)})
 cluster.name='Production site · regional silhouettes'
 parent.add(cluster)
}
// Share positions and normals across all patches. Only the index ranges are
// divided so the frustum can reject patches behind the player or below frame.
function partition(parent,mesh){
 const g=mesh.geometry,src=g.index.array,p=g.attributes.position.array
 const side=g.userData.columns,rows=g.userData.rows,n=8,stride=Math.ceil((side-1)/n),zStride=Math.ceil((rows-1)/n)
 // One exact-sized index slab per surface. Prefix sums preserve each
 // patch's triangle order and avoid millions of boxed integers on startup.
 const offsets=new Uint32Array(n*n+1),slot=j=>floor(j%side/stride)+n*floor(j/side/zStride)
 for(let k=0;k<src.length;k+=6)offsets[slot(src[k])+1]+=6
 for(let i=1;i<offsets.length;i++)offsets[i]+=offsets[i-1]
 const write=offsets.slice(),slab=new Uint32Array(src.length)
 for(let k=0;k<src.length;k+=6){
   const i=slot(src[k]),start=write[i]
   for(let a=0;a<6;a++)slab[start+a]=src[k+a]
   write[i]+=6
 }
 for(let k=0;k<n*n;k++){
   const ids=slab.subarray(offsets[k],offsets[k+1])
   if(!ids.length)continue
   const sub=new T.BufferGeometry()
   for(const key in g.attributes)sub.setAttribute(key,g.attributes[key])
   sub.setIndex(new T.BufferAttribute(ids,1))
   const x0=k%n*stride,z0=floor(k/n)*zStride,x1=min(side-1,x0+stride),z1=min(rows-1,z0+zStride)
   const lo=new T.Vector3(p[3*x0],-210,p[3*z0*side+2]),hi=new T.Vector3(p[3*x1],23,p[3*z1*side+2])
   if(Math.max(Math.abs(lo.x),Math.abs(hi.x),Math.abs(lo.z),Math.abs(hi.z))<5000)lo.y=-18
   sub.boundingBox=new T.Box3(lo,hi)
   sub.boundingSphere=sub.boundingBox.getBoundingSphere(new T.Sphere())
   const tile=new T.Mesh(sub,mesh.material)
   tile.name=mesh.name+' / '+k;tile.renderOrder=mesh.renderOrder;tile.receiveShadow=mesh.receiveShadow
   parent.add(tile)
 }
}
export function loadCoast(small){
 const images=['@noaa.jpg@','@detail.jpg@','@space.jpg@','@iss.jpg@']
 return Promise.all([...images.map(async source=>{
   if(typeof document==='undefined')return new T.Texture()
   const photo=await loadTexture(source)
   photo.flipY=false;photo.colorSpace=T.SRGBColorSpace
   photo.anisotropy=/*@desktop*/globalThis.spaceuVisuals
     ?globalThis.spaceuVisuals?.anisotropy??12:/*@end*/small?4:12;photo.needsUpdate=true
   return photo
 }),unpack(small)/*@desktop*/,globalThis.spaceuVisuals?.coastSurvey?.load(T)/*@end*/])
}
export async function makeCoast(scene,sunDir,horizon,small=false,pending=loadCoast(small)){
 const parent=new T.Group();parent.name='Barrier coast / tidal flats';scene.add(parent)
 const [aerial,pad,sat,iss/*@desktop*/,,survey/*@end*/]=await pending
 const upgrade=()=>upgradeMaps?.([aerial,pad,sat,iss])
 const uniforms={aerial:{value:aerial},pad:{value:pad},sat:{value:sat},iss:{value:iss},localEye:{value:new T.Vector3(-6,86,5)},sunlight:{value:sunDir},horizon:{value:horizon},grain:{value:grainMap()},uSeconds:{value:0},spectrum:{value:makeSpectrum()},cloudLight:{value:null},skyCapture:{value:null},hasSky:{value:false}}
/*@desktop*/ if(globalThis.spaceuVisuals){
   uniforms.laguna={value:await globalThis.spaceuVisuals.laguna(T)}
   if(survey)survey.bind(uniforms)
   uniforms.surfaceDetail={get value(){
     const v=globalThis.spaceuVisuals
     if(v?.profile==='low')return 0
     return (v?.profile==='high'?1:.64)*smooth(.55,.94,v?.scale??1)
   }}
 }
/*@end*/ const {axis,beachGrid}=/*@desktop*/survey?survey.refine(axes(small)):/*@end*/axes(small)
 // Sample the ground only once. Preserve the pre-rounding depth for breakers.
 const depths=new Float32Array(beachGrid.length*axis.length)
 const land=grid(beachGrid,false,axis,depths/*@desktop*/,null,sunDir,survey/*@end*/),sea=grid(beachGrid,true,axis,depths,land.attributes.region.array/*@desktop*/,null,survey/*@end*/)
 endSurvey()
 const ground=new T.Mesh(land,new T.ShaderMaterial({lights:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),...uniforms},vertexShader:terrainVS,fragmentShader:terrainFS}))
 ground.receiveShadow=true
 ground.name='Tidal flats, sand bars and dunes'
 const ocean=new T.Mesh(sea,new T.ShaderMaterial({transparent:true,depthWrite:true,uniforms,vertexShader:waterVS,fragmentShader:waterFS}))
 ocean.name='Gulf and inlets'
 ground.renderOrder=1;ocean.renderOrder=-8
 partition(parent,ground);partition(parent,ocean)
 
 const height=surface(beachGrid,land,axis)
 habitat(parent,height,small,aerial,uniforms,airCode/*@desktop*/,survey/*@end*/)/*@desktop*/
 survey?.skylineGroup(parent,uniforms,airCode)/*@end*/
 fabrication(parent,height)
 return {upgrade,/*@desktop*/laguna:uniforms.laguna,/*@end*/setSky(tex,shade){uniforms.cloudLight.value=shade;uniforms.skyCapture.value=tex;uniforms.hasSky.value=true},update(time,cam){uniforms.uSeconds.value=time;if(cam)parent.worldToLocal(uniforms.localEye.value.copy(cam.position))/*@desktop*/
   survey?.updateTufts?.(uniforms.localEye.value)/*@end*/},ground,ocean}
}

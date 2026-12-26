/*! Contains modified Copernicus Sentinel data (2026).
 * produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
 * USGS 3DEP, NOAA NGS and USDA NAIP via Texas Geographic Information Office.
 */
// USGS 3DEP bare earth and USDA NAIP red / near-IR. The 4 m field
// covers Port Isabel, the ship channel, Boca Chica and South Padre.
// Coordinates are UTM 14N east/south relative to the launch-mount datum.
const size=4096,step=4
import {yardSurface} from './service.js'
export {servicePaving} from './service.js'
export {scrubCells,addScrub,tuftCells,addTufts} from './scrub.js'
import {structures,castHarbor,addHarbor} from './harbor.js'
import {closeElevation} from '../../src/graphics.js'
const {min,max,floor}=Math
const ca=Math.cos(.078),sa=Math.sin(.078)
const lerp=(a,b,f)=>a+f*(b-a)
function smooth(x){x=min(1,max(x,0));return x*x*(3-2*x)}

export async function inflate(source){
 const compressed=Uint8Array.fromBase64?Uint8Array.fromBase64(source):Uint8Array.from(atob(source),c=>c.charCodeAt(0))
 const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'))
 const field=new Uint8Array(await new Response(stream).arrayBuffer())
 return field
}
export async function decode(source,channels=2){
 const field=await inflate(source)
 if(field.length!==channels*size*size)throw Error('Invalid estuary surface')
 const stride=size*channels
 for(let row=0;row<field.length;row+=stride){
   for(let k=row+channels;k<row+stride;k++)field[k]+=field[k-channels]
 }
 return field
}

export function surveyMesh(field,regional){
 const outline=new Float32Array(size),regionalCoast=new Float32Array(size)
 for(let j=0;j<size;j++){
   let i=2270
   while(i>1600&&regional[j*size+i]<65)i--
   outline[j]=(i+1)*10-20341
 }
 // Reject the bright crests offshore, which otherwise pull individual
 // sections of the 10 m shoreline tens of metres out to sea.
 for(let j=0;j<size;j++){
   const section=outline.slice(max(0,j-10),min(j+11,size)).sort()
   regionalCoast[j]=section[floor(section.length*.36)]
 }
 // Find the swash line on the open Gulf. Do not drag it inland through
 // Brazos Santiago Pass or out along the rock jetties.
 const strand=new Float32Array(size)
 for(let j=0;j<size;j++){
   let i=3520
   while(i>2560&&field[2*(i+size*j)]<34)i--
   strand[j]=(i+.5)*step-12288
 }
 const first=(12288-8176)/step,last=(12288-6720)/step
 for(let j=first+1;j<last;j++)strand[j]=lerp(strand[first],strand[last],(j-first)/(last-first))
 function sample(e,s,channel=0){
   const u=(e+12288)/step-.5,v=(s+12288)/step-.5
   const i=floor(u),j=floor(v),k=2*(i+size*j)+channel,l=k+2*size
   return lerp(lerp(field[k],field[k+2],u-i),lerp(field[l],field[l+2],u-i),v-j)
 }
 function extend(x,z,level,base){
   const e=ca*x+sa*z,s=ca*z-sa*x
   const inset=min(e+12288,s+12288,4096-e,4096-s)
   const replace=smooth(max(-s-2450,-e-3450,s-3210)/620)
   if(replace<=0)return base
   // The Rio Grande and the northern barrier island extend beyond the
   // high-res mosaic. Continue the same displaced surface out to 20 km.
   if(inset<900){
     const v=(s+20397)/10-.5,u=(e+20341)/10-.5,i=floor(u),j=floor(v)
     if(i<0||j<0||i>=size-1||j>=size-1)return base
     const fade=replace*smooth(min(u,v,size-1-u,size-1-v)/193)
     const k=j*size+i,l=k+size
     const q=lerp(lerp(regional[k],regional[k+1],u-i),lerp(regional[l],regional[l+1],u-i),v-j)
     const edge=lerp(regionalCoast[j],regionalCoast[j+1],v-j)-e
     const height=q<64?-min(1.1,(64-q)*.044):(q-64)/9
     base[0]=lerp(base[0],level+(edge<0?max(-9,edge*.049-.32):height),fade)
     base[1]=lerp(base[1],edge,fade)
     if(inset<8)return base
   }
   const mix=replace*smooth((inset-8)/832)
   const v=(s+12288)/step-.5,j=floor(v)
   const shore=lerp(strand[j],strand[j+1],v-j)-e
   const h=(sample(e,s)-32)*.05
   base[0]=lerp(base[0],level+(shore<0?min(h,max(-9,shore*.049-.32)):h),mix)
   base[1]=lerp(base[1],shore,mix)
   base[2]=lerp(base[2],1,mix)
   return base
 }
 function growth(x,z){
   const e=ca*x+sa*z,s=ca*z-sa*x
   if(min(e+12288,s+12288,4096-e,4096-s)<8)return 0
   return min(1,max(0,(sample(e,s,1)-128)/120))
 }
 // The old exponential spacing exceeded 300 m across the pass. Put extra
 // vertices only where land is visible, sharing each edge with the ocean.
 function refine({axis,beachGrid}){
   function split(knots,limit){
     const out=[]
     for(let i=0;i<knots.length;i++){
       const k=knots[i],width=knots[i+1]-k
       out.push(k)
       if(k>limit&&k< -3300){
         const parts=Math.ceil(width/(k< -8600?74:47))
         for(let j=1;j<parts;j++)out.push(k+width*j/parts)
       }
     }
     return out
   }
   return {axis:split(axis,-12500),beachGrid:split(beachGrid,-7200)}
 }
 return {extend,growth,refine}
}

export async function load(T){
 const photo=async src=>{
   const tex=await new T.TextureLoader().loadAsync(src)
   tex.flipY=false
   tex.colorSpace=T.SRGBColorSpace
   tex.anisotropy=8
   return tex
 }
 const [field,delta,scrub,skyline,brush,region]=await Promise.all([
   decode('@banks.deflate@'),photo('@delta.jpg@'),photo('@scrub.jpg@'),
   inflate('@harbor.deflate@'),inflate('@brush.deflate@'),decode('@region.deflate@',1)
 ])
 if(brush.length!==4000000)throw Error('Invalid canopy field')
 const harbor=structures(skyline)
 const grid=(data,n,format)=>{
   const tex=new T.DataTexture(data,n,n,format,T.UnsignedByteType)
   tex.generateMipmaps=true
   tex.magFilter=T.LinearFilter
   tex.minFilter=T.LinearMipmapLinearFilter
   tex.unpackAlignment=1
   tex.needsUpdate=true
   return tex
 }
 const bind=uniforms=>{
   uniforms.estuary={value:grid(field,size,T.RGFormat)}
   uniforms.regional={value:grid(region,size,T.RedFormat)}
   uniforms.dunes={value:grid(closeElevation(),2049,T.RedFormat)}
   uniforms.buildingShadow={value:castHarbor(T,harbor)}
   uniforms.brush={value:grid(brush,2000,T.RedFormat)}
   uniforms.deltaPhoto={value:delta}
   uniforms.scrubPhoto={value:scrub}
 }
 const skylineGroup=(parent,uniforms,air)=>addHarbor(T,parent,harbor,uniforms,air)
 const canopy=(x,z)=>{
   const i=floor(ca*x+sa*z+1341),j=floor(ca*z-sa*x+1357)
   if(i<0||i>=2000||j<0||j>=2000)return -1
   return brush[2000*j+i]*.05
 }
 return {...surveyMesh(field,region),bind,skylineGroup,canopy}
}

// All inputs to these shaders use local metres. The orthophotos supply
// ground reflectance only. Hydrography is rendered separately from land.
export const surveyShader=`
 uniform sampler2D estuary,regional;
 vec2 eastSouth(vec2 p){return mat2(.9969595,-.0779209,.0779209,.9969595)*p;}
 vec2 banksUV(vec2 p){return (p+12288.)/16384.;}
 // Low-frequency suspended sediment and shoals from Sentinel-2. Reject
 // the colour of dry sand and suppress frozen boats and individual waves.
 vec2 coastalHue(vec2 p,float level){
   vec2 uv=(eastSouth(p)+vec2(20341.,20397.))/40960.;
   vec3 optical=textureLod(laguna,vec2(uv.x,1.-uv.y),level).rgb;
   float water=smoothstep(.015,.066,optical.g-optical.r);
   float silt=smoothstep(.074,.253,optical.g);
   return vec2(water,silt);
 }
 // The edges of the outflow stay between the rock arms in the pass,
 // then spread and dissipate in the open Gulf.
 float passFlow(vec2 q){
   float fan=smoothstep(810.,2010.,q.x);
   float across=abs(q.y+7620.+q.x*.046+fan*(61.*sin(q.x*.0041)));
   float width=164.+143.*fan;
   return smoothstep(-125.,243.,q.x)*(1.-smoothstep(width-19.-90.*fan,width+19.+120.*fan,across))*
          (1.-smoothstep(798.,2130.,q.x));
 }
 float coverage(vec2 uv){
   vec2 v=min(uv,1.-uv);
   return smoothstep(.0006,.057,min(v.x,v.y));
 }
 // Distance through shallow water is measured relative to each bank.
 // Wind streaks move across the shore-normal flow, breaking up the glint.
 vec3 tidalSurface(vec2 p,vec3 view,float t,float glow,float depth,float cloud){
   vec2 u=mat2(.81,.58,-.58,.81)*p;
   vec2 drift=vec2(-.65,.23)*t;
   vec3 shoal=rough(.0028*u+drift*.002);
   vec3 curl=rough(u*vec2(.0042,.0117)+1.82*shoal.gb+.005*drift);
   vec3 breeze=rough(u*vec2(.015,.083)+curl.rg+.043*drift);
   vec3 gust=rough(u*vec2(.065,.28)+.87*breeze.gr+.18*drift);
   float exposed=smoothstep(1150.,6050.,-p.y)+.28*smoothstep(1300.,4300.,-p.x);
   float reach=clamp(.14+exposed+.25*shoal.g,0.,1.);
   float tint=clamp(depth+.17*curl.g+.09*shoal.g,0.,1.);
   vec3 silt=mix(vec3(.124,.133,.104),vec3(.053,.076,.074),tint);
   vec3 shelf=mix(vec3(.117,.184,.156),vec3(.016,.093,.121),tint);
   vec2 bed=coastalHue(p+12.*curl.gb,2.02);
   vec3 water=mix(silt,shelf,reach);
   vec3 flow=mix(vec3(.012,.054,.067),vec3(.072,.208,.186),bed.y);
   water=mix(water,flow,.63*bed.x*smoothstep(850.,4750.,-p.y));
   water*=.86+.29*shoal.b+.22*curl.b+.16*breeze.x+.10*gust.y;
   vec2 wind=.027*breeze.xz+.040*gust.gr+.016*curl.bg;
   vec3 N=normalize(vec3(wind.x,1.,wind.y));
   float mu=clamp(dot(-view,N),.0,1.);
   vec3 ray=reflect(view,N);
   vec3 sky=mix(vec3(.129,.221,.347),horizon,exp(-max(ray.y,0.)*5.3));
   float mirror=.042+.59*pow(1.-mu,5.);
   float flicker=.80+.42*breeze.g+.62*gust.x+.39*curl.r;
   float flash=pow(max(dot(ray,sunlight),0.),106.);
   vec3 salt=mix(water*(.36+.68*cloud),sky/(1.+sky),mirror);
   salt*=.96+.16*breeze.y+.18*gust.g+.10*curl.r;
   return salt+vec3(1.,.947,.826)*(.44*flash+glow)*flicker*cloud;
 }
`

export const groundDeclarations=`
 uniform sampler2D deltaPhoto,scrubPhoto,dunes,buildingShadow,brush;
`

// Fully covered inland water never needs the pad, ground or canopy shaders.
export const waterFirst=`
   vec2 utm=eastSouth(p);
   vec2 bank=banksUV(utm);
   float regionWeight=coverage(bank);
   vec2 reg=(utm+vec2(20341.,20397.))/40960.;
   float rim=coverage(reg);
   float regionalData=texture2D(regional,reg).r*255.;
   vec2 measured=texture2D(estuary,bank).rg;
   float channel=mix(1.-smoothstep(52.,64.,regionalData),1.-smoothstep(.444,.501,measured.g),regionWeight);
   float wetBank=mix(clamp((61.-regionalData)/53.,0.,1.),clamp(1.-measured.g*(255./120.),0.,1.),regionWeight);
   float inlet=rim*channel*max(passFlow(utm),smoothstep(36.,125.,field.x));
   float openWater=inlet*smoothstep(990.,1720.,length(p));
   // Capture the pixel footprint in survey metres before the water/land
   // split. Each survey below converts it to its own UV scale and bias.
   vec2 dx=dFdx(utm),dy=dFdy(utm);
   vec2 district=vec2(9216.,6144.);
   vec2 districtUV=(utm+vec2(7680.,12800.))/district;
   float port=gate(districtUV,.008);
   vec2 contact=port>0.?textureGrad(buildingShadow,districtUV,dx/district,dy/district).rg:vec2(0.);
   float umbra=mix(contact.r,contact.g,smoothstep(.45,.59,sunlight.y));
   vec3 contactShade=port*umbra*vec3(.66,.60,.48);
   if(openWater>.999){
     float cloud=illumination(p,uSeconds);
     vec3 flow=tidalSurface(p,dir,uSeconds,sunTrack(dir),wetBank,cloud);
     gl_FragColor=vec4(haze(flow*(1.-contactShade*cloud),dir,dist),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
     return;
   }
`

export const groundMaterial=`
   vec2 fine=(utm+vec2(3584.,3584.))/5120.;
   vec2 brushUV=(utm+vec2(1341.,1357.))/2000.;
   float scanned=gate(brushUV,.055);
   float brushHeight=scanned>0.?textureGrad(brush,brushUV,dx/2000.,dy/2000.).r*12.75:0.;
   vec2 regionalUV=vec2(reg.x,1.-reg.y);
   vec2 outerScale=vec2(1.,-1.)*exp2(-.22)/40960.;
   vec3 outer=regionWeight<1.?textureGrad(laguna,regionalUV,dx*outerScale,dy*outerScale).rgb:vec3(0.);
   float reserved=max(engineering,1.-smoothstep(14.,60.,length(p)));
   float natural=rim*(1.-reserved);
   float groundHeight=mix((regionalData-64.)/9.,measured.r*12.75-1.6,regionWeight);
   float growth=clamp((measured.g*255.-128.)/120.,0.,1.);
   float dark=1.-smoothstep(.14,.47,dot(outer,luma));
   growth=mix((.13+.28*dark+.38*smoothstep(-.017,.048,outer.g-outer.r))*dark,growth,regionWeight);
   // Preserve the photographic blend in the overlap. Outside each
   // survey skip clamped anisotropic samples. Use explicit gradients so
   // neighbouring pixels can select different levels without a seam.
   float inset=gate(fine,.069);
   vec3 albedo=vec3(0.);
   if(regionWeight>0.){
     float wide=exp2(-.16)/16384.,core=exp2(-.33)/5120.;
     if(inset<1.)albedo=textureGrad(deltaPhoto,bank,dx*wide,dy*wide).rgb;
     if(inset>0.)albedo=mix(albedo,textureGrad(scrubPhoto,fine,dx*core,dy*core).rgb,inset);
   }
   albedo=mix(mix(outer,vec3(dot(outer,luma)),.35)*vec3(.71,.81,.85),albedo,regionWeight);
   // Keep the surveyed changes in soil colour and curving sand ridges.
   // Suppress baked shadows, water marks and summer vegetation saturation.
   float value=dot(albedo,luma);
   float exposed=smoothstep(.18,.53,value-.098*growth);
   float urban=smoothstep(6200.,7800.,-utm.y)*regionWeight;
   float alive=smoothstep(.047,.49,growth+.069*a.r+.13*drift.g);
   alive*=smoothstep(.02,.42,groundHeight+.10*wind);
   float sandDry=clamp(.12+.61*value+.048*wind+.088*drift.g,.0,.62);
   vec3 sediment=mix(vec3(.092,.087,.067)+value*.39,
                     vec3(1.02,.944,.823)*sandDry,exposed);
   sediment=mix(sediment,clamp(albedo,vec3(.051),vec3(.68))*.85+.021,.36+.44*urban);
   float fresher=smoothstep(.30,.94,growth-.14*clumps);
   vec3 stems=mix(vec3(.176,.157,.094),vec3(.044,.069,.039),fresher);
   stems*=.68+1.81*min(value,.34)+.45*clumps+.17*drift.g;
   float root=clamp(brushHeight,0.,1.)*scanned*smoothstep(.05,.28,growth);
   alive=max(alive,.90*root);
   float arid=smoothstep(.13,1.29,groundHeight+.17*drift.g+.074*a.r);
   sediment*=mix(vec3(.50,.54,.53),vec3(1.03,1.,.94),arid);
   vec3 earth=mix(sediment,stems,alive*.95);
   float inundation=1.-smoothstep(.008,.32,groundHeight+.066*a.b+.071*drift.x);
   earth*=1.-.34*inundation*(1.-alive);
   float sandEdge=coast*(1.-passFlow(utm));
   soil=mix(soil,earth,natural*(1.-sandEdge));
   sward=mix(sward,alive,natural*(1.-coast));
   veg=mix(veg,alive,natural);
   micro=mix(micro,1.+.24*fleck+.091*wind+.14*a.b+.092*drift.g,natural*(1.-coast));
   glaze*=1.-.84*natural*(1.-coast)*smoothstep(.04,.24,groundHeight);
   // Residual displacement restores slope below the triangle spacing
   // without tilting the surface twice. Use the original metre DEM at
   // the pad, then resolve the district DEM and the salt-grass canopy.
   vec2 lidar=(utm+1024.5)/2049.;
   float precise=gate(lidar,.12)*(1.-smoothstep(1.85,5.6,footprint));
   float closeHeight=precise>0.?textureGrad(dunes,lidar,dx/2049.,dy/2049.).r*12.75-1.235:0.;
   float measuredY=mix(groundHeight,closeHeight,precise);
   float terrestrial=natural*(1.-coast)*(1.-channel);
   float coverY=(.18+.85*growth)*alive*(1.+.51*clumps+.18*wind);
   coverY=mix(coverY,brushHeight*.85+.19*alive,scanned*alive);
   float residual=clamp(measuredY-low,-2.9,2.9);
   // Short rays pick up cast shadow beyond the pad's shadow camera.
   // Only compare heights in metres within the point-return footprint.
   if(scanned>0.){
     vec2 lightStep=eastSouth(sunlight.xz)/sunlight.y;
     vec2 upSlope=brushUV+lightStep*.00048;
     float blocker=12.75*textureGrad(brush,upSlope,dx/2000.,dy/2000.).r;
     float other=12.75*textureGrad(brush,brushUV+lightStep*.00104,dx/2000.,dy/2000.).r;
     float shadeLeaf=smoothstep(.13,.88,max(blocker-.83,other-1.77)-brushHeight);
     micro*=1.-.52*shadeLeaf*scanned*terrestrial;
   }
   bump+=terrestrial*(.95*residual+coverY)*(.73+.26*surfaceDetail);
   float lee=smoothstep(.34,.90,alive)*smoothstep(.08,.87,-drift.b+.51*a.g);
   micro*=1.-(.16*lee+.25*root)*terrestrial;
   // At a grazing angle the clumps need silhouettes. In overhead views
   // expose the dried stalks and grit between them at sub-metre scale.
   float local=closeDetail*terrestrial*(1.-smoothstep(365.,880.,dist));
   float blades=.67*c.g+.53*c.r+.43*d.b+.25*b.r;
   float grainBed=.48*b.b+.37*c.g+.23*d.r;
   float stalks=smoothstep(.09,.51,blades+.24*b.g);
   float gritShade=smoothstep(.08,.37,grainBed-.25*wind);
   soil+=local*(vec3(.035,.027,.012)*stalks*alive+vec3(.022,.021,.017)*gritShade*(1.-alive));
   micro*=1.+local*(.39*grainBed+.31*blades*alive-.18*stalks-.095*gritShade);
   bump+=local*(.032*grainBed+.061*blades*alive);
   ${yardSurface}
`

export const waterOnTerrain=`
   if(openWater>.001){
     vec3 stream=tidalSurface(p,dir,uSeconds,sunTrack(dir),wetBank,sunVisibility);
     lit=mix(lit,stream,openWater);
   }
   lit*=1.-contactShade*sunVisibility;
`

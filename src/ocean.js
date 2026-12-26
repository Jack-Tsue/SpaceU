import * as T from 'three'

// A small periodic wind-wave spectrum. Each mode contributes elevation
// and both exact partial derivatives. Mip averages keep the distant sea calm.
export function makeSpectrum(){
  const N=256, M=N-1, tau=2*Math.PI
  let seed=13469542
  const rng=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const xSlope=new Float32Array(N*N),zSlope=xSlope.slice(),height=xSlope.slice()
  const sine=Float32Array.from({length:N},(_,i)=>Math.sin(tau*i/N))
  for(let i=0;i<234;i++){
    const k=3.2*Math.pow(23,rng()),theta=(rng()+rng()+rng()-1.5)*1.08
    const u=Math.round(k*Math.cos(theta)),v=Math.round(k*Math.sin(theta))
    const amplitude=Math.sqrt(-Math.log(.002+rng()*.998))/Math.pow(k,.93)
    const phase=Math.floor(rng()*N)
    for(let j=0,p=0;j<N;j++){
      let m=phase+j*v
      for(let a=0;a<N;a++,m+=u,p++){
        const t=sine[(m+64)&M]*amplitude
        height[p]+=amplitude*sine[m&M]
        xSlope[p]+=t*u
        zSlope[p]+=t*v
      }
    }
  }
  const b=new Uint8Array(N*N*4)
  function pack(arr,index){
    let rms=0
    for(const x of arr)rms+=x*x
    const s=41.5/Math.sqrt(rms/arr.length)
    for(let j=0;j<arr.length;j++)b[4*j+index]=Math.max(0,Math.min(255,128+s*arr[j]))
  }
  pack(xSlope,0);pack(zSlope,1);pack(height,2)
  // Irregular cell borders remain as holes in retreating foam.
  const sites=Float32Array.from({length:32*32*2},rng)
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    let d1=8,d2=8
    for(let v=(j>>3)-1;v<=(j>>3)+1;v++)for(let u=(i>>3)-1;u<=(i>>3)+1;u++){
      const k=2*((u&31)+32*(v&31))
      const d=(i/8-u-sites[k])**2+(j/8-v-sites[k+1])**2
      if(d<d1){d2=d1;d1=d}else if(d<d2)d2=d
    }
    b[4*(i+N*j)+3]=255*Math.exp(-4.6*(Math.sqrt(d2)-Math.sqrt(d1)))
  }
  const tex=new T.DataTexture(b,N,N)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=/*@desktop*/globalThis.spaceuVisuals
    ?Math.min(8,globalThis.spaceuVisuals?.anisotropy??4):/*@end*/4
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
  tex.generateMipmaps=tex.needsUpdate=true
  tex.name='Gulf · filtered surface slopes, elevation and foam'
  return tex
}

// Propagation is towards negative X. As each packet reaches the shelf,
// its wavelength shortens, steepness increases and the face turns shoreward.
const packets=`
 uniform float uSeconds;
 varying vec2 breakerW;
 varying vec3 movement;
 float bar(float d,float center,float span){float u=(d-center)/span;return exp(-u*u);}
 vec3 packet(vec2 p,float d,float t) {
   float z=p.y;
   float bend=sin(z*.014+1.3)+.58*sin(.037*z-.006*d)+.27*sin(z*.072+.004*d);
   float depth=clamp(d,0.,245.);
   float t0=.103*(p.x-795.)+.068*depth-.000113*depth*depth;
   float phaseWarp=textureLod(grain,vec2(.009*p.x+.028*t,.016*z)/256.,0.).r-.5;
   float phi=t0+t*.825-.012*z+.579*bend+.338*sin(z*.05+t*.153)+1.56*phaseWarp;
   float crossWave=.122*p.x+.029*z+t*1.109+.68*sin(.012*z+.1*t);
   float unison=.51+.245*cos(phi-crossWave)+.24*sin(.032*p.x+.021*z+t*.272);
   return vec3(phi,crossWave,unison);
 }
`

export const waterVS=`uniform sampler2D grain;\n`+packets+`
 attribute vec3 region;
 varying vec3 field,pointW;
 void main(){
   vec3 v=position;
   field=region;
   float d=-region.x, t=uSeconds;
   float wet=smoothstep(-18.,4.,d);
   float swell=smoothstep(-2.,50.,d);
   vec3 a=packet(v.xz,d,t);
   float swellHeight=.212+.288*a.z;
   float side=.117+.075*sin(v.z*.014+.25*t);
   float oblique=dot(v.xz,vec2(.076,-.062))+t*.988;
   float crossSea=dot(v.xz,vec2(.171,.087))+t*1.39;
   float bump=cos(a.x),steep=1.-smoothstep(43.,199.,d);
   float h=swellHeight*(bump+steep*.25*cos(2.*a.x))+side*cos(a.y)+.145*cos(oblique)+.089*cos(crossSea);
   vec2 offset=vec2(-sin(a.x)*swellHeight*1.7-side*sin(a.y)*.9,-.13*sin(crossSea)+.125*sin(oblique));
   vec2 deriv=vec2(-swellHeight*(sin(a.x)+steep*.50*sin(2.*a.x))*(.103+max(0.,.068-.000227*d)),.008*sin(a.x))
     -side*vec2(.122,.029)*sin(a.y)-.145*vec2(.076,-.062)*sin(oblique)-.089*vec2(.171,.087)*sin(crossSea);
   float tongue=.057+.142*cos(a.x)+.062*cos(a.y)+.032*cos(oblique);

   // Hold a transparent sheet just above the beach. Its fragment coverage
   // follows the uprush rather than exposing the polygonal waterline.
   float seaHeight=mix(tongue,h,swell);
   seaHeight=max(seaHeight,.081-region.y);
   float inland=.006*sin(.37*v.x+.19*v.z+1.7*t);
   v.y+=mix(inland,seaHeight,wet);
   v.xz+=offset*swell;
   movement=vec3(deriv*swell,h*swell);
   breakerW=position.xz;
   pointW=v;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
 }
`

export function waterFragment(airCode){
 return airCode+packets+`
 uniform mat4 modelMatrix;
 uniform sampler2D spectrum;
 uniform samplerCube skyCapture;
 uniform bool hasSky;
 vec4 wind(vec2 st){return texture2D(spectrum,st)-vec4(.502,.502,.502,0.);}
 void main(){
   vec3 view=pointW-localEye;
   float dist=max(length(view),.01);view/=dist;
   vec2 p=breakerW;
   float t=uSeconds, d=-field.x;
   float gulf=smoothstep(-15.,2.,d);
   vec2 current=vec2(.9,-.134)*t;
   vec3 bank=rough(p*vec2(.006,.0033)+vec2(.002*t,0.));/*@desktop*/${globalThis.spaceuVisuals?`
   // Shear the broad patches of suspended silt across a second, oblique
   // scale. The lattice must not read as rows in overhead views.
   vec2 eddy=mat2(.0039,.0021,-.0034,.0048)*p+.78*bank.gb;
   bank=mix(bank,rough(eddy+vec2(.001*t,0.)),.68);`:''}/*@end*/
   vec3 gust=rough(p*vec2(.028,.017)+current*.011+bank.rg*.9);
   vec3 tiny=rough((p+current)*.71);
   vec2 folded=p+bank.gb*10.+gust.rg*.82;
   mat2 turn=mat2(.894,.448,-.448,.894);
   mat2 slant=mat2(.798,-.603,.603,.798);
   vec4 a=wind((folded+current*2.2)/94.);
   vec4 b=wind((turn*(p+gust.rb*.5)+current*1.42+a.rg*.23)/37.);
   vec4 c=wind((slant*p+current*.68+b.rg*.19)/12.7);
   vec4 f=wind((p+current*.31)/3.15);
   vec2 ripples=.315*a.rg+.286*(b.rg*turn)+.257*(c.rg*slant)+.184*f.rg;
   float windStrength=(.96+.43*bank.g+.31*gust.r);
   float inDepth=max(field.y,0.);
   float remote=smoothstep(198.,580.,d);
   vec4 chop=wind((slant*(p+bank.bg*16.)+current*3.5)/253.);
   vec2 disorder=(chop.rg*slant)*vec2(.242,.164)+.053*gust.rg;
   vec2 slope=movement.xy*(1.-.79*remote)+ripples*vec2(1.12,.876)*mix(.21+.14*smoothstep(.0,.55,inDepth),windStrength,gulf);
   slope+=gulf*disorder;/*@desktop*/${globalThis.spaceuVisuals?`
   // Short wind waves cross the swell at a different angle. Use explicit
   // mip levels inside the branch so the whitecaps stay stable at altitude.
   float pixelSpan=max(length(dFdx(p)),length(dFdy(p)));
   float waveDetail=surfaceDetail*gulf*(1.-smoothstep(.14,.68,pixelSpan));
   vec4 capillary=vec4(0.);
   if(waveDetail>.01){
     vec2 st=(turn*p+current*.46+.19*gust.rb+.053*f.rg)/5.73;
     float mip=max(0.,log2(max(.001,pixelSpan)*256./5.73));
     capillary=textureLod(spectrum,st,mip)-vec4(.502,.502,.502,.38);
     slope+=(capillary.rg*turn)*(.157*waveDetail*windStrength);
   }
   // Long ripples break up the reflected cloud base on sheltered water,
   // even when the short-wave spectrum has been filtered out at altitude.
   float lagoon=1.-gulf;
   float fetch=lagoon*smoothstep(.001,.039,inDepth)*(.69+.43*bank.b);
   slope+=fetch*(.147*(chop.rg*slant)+.036*gust.rb+.026*bank.rg);
   if(fetch>0. && surfaceDetail>.35 && pixelSpan<3.){
     vec2 uv=(turn*(p+bank.gb*7.)+current*.59)/61.;
     vec2 crossing=textureLod(spectrum,uv,max(0.,log2(max(.001,pixelSpan)*4.20))).rg-.502;
     slope+=crossing*turn*(.071*surfaceDetail*fetch*(1.-smoothstep(.7,3.,pixelSpan)));
   }`:''}/*@end*/
   slope*=1.-.76*smoothstep(1700.,6500.,dist);
   vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
   vec3 R=reflect(view,N);
   float nv=clamp(-dot(view,N),0.,1.);
   float fresnel=.021+.954*pow(1.-nv,5.);
   float solar=clamp(dot(R,sunlight),0.,1.);
   vec3 sky=mix(vec3(.14,.246,.38),mix(vec3(.43,.529,.59),horizon,pow(solar,7.)),exp(-max(0.,R.y)*6.3));
   if(hasSky){
     vec3 env=textureLod(skyCapture,mat3(modelMatrix)*vec3(R.x,abs(R.y),R.z),1.05+1.31*gulf).rgb;
     sky=mix(sky,min(vec3(2.2),env),.89*smoothstep(.0,.13,R.y));
   }
   // Shoals are an optical approximation beyond the end of the lidar data.
   float inner=bar(d,43.+bank.x*14.,22.);
   float outer=bar(d,129.+bank.g*23.+11.*sin(p.y*.007),32.);
   float depth=max(.02,.13+.017*max(0.,d)-.32*inner-.67*outer+bank.b*.32+gust.r*.1);
   vec3 shelf=mix(vec3(.084,.149,.116),vec3(.029,.14,.151),smoothstep(.05,1.62,depth));
   vec3 water=mix(shelf,vec3(.006,.053,.098),smoothstep(.9,5.9,depth+bank.g*.63));
   water+=vec3(.009,.021,.016)*(.4+bank.b+.79*gust.r)*bar(d,177.,151.);
   vec3 marsh=mix(vec3(.091,.080,.046),vec3(.013,.043,.044),smoothstep(.002,.46,inDepth+.05*bank.b+.025*gust.r));
   /*@desktop*/${globalThis.spaceuVisuals?`
   // The lidar records the *surface* of the lagoon at just a handful of
   // quantised levels. Use those only for the shoreline, never for bathymetry.
   float bankEdge=1.-smoothstep(.001,.045,inDepth+.012*gust.r);
   float sediment=smoothstep(-.37,.44,bank.r+.58*bank.b+.32*gust.g);
   // The shallow inland pools carry silt. Their muted olive-grey body
   // colour takes its blue from reflection rather than a deep-water dye.
   marsh=mix(vec3(.057,.071,.069),vec3(.094,.103,.083),sediment);
   marsh=mix(marsh,vec3(.102,.097,.075),bankEdge*.48);
   // A sandy bottom is visible through the green shelf. Red attenuates
   // first, then green, with a second brighter band over the outer bar.
   float column=max(.02,depth+.29*bank.r+.18*gust.g+.097*chop.z);
   vec3 extinction=exp(-column*vec3(1.02,.54,.42));
   vec3 shallows=vec3(.169,.208,.182)*(.96+.14*gust.b+.19*bank.b);
   water=mix(vec3(.031,.070,.092),shallows,extinction);
   water+=vec3(.013,.028,.026)*(.66*inner+outer)*(.84+.51*gust.y);
   `:''}/*@end*/vec3 body=mix(marsh,water,gulf);
   float cloud=illumination(p,t);
   body*=mix(.66,1.,cloud)*(.96+.18*bank.x+.115*a.z+.06*b.z+.44*movement.z*(1.-remote)+.19*chop.z+.57*dot(N.xz,sunlight.xz));
   vec3 sea=mix(body,sky,clamp(fresnel*(.77-.44*gulf)+.032*(1.-gulf),.022,.75));
   // Subpixel filtering broadens the sun trail as ripples leave the pixel footprint.
   float lobe=mix(1760.,106.,smoothstep(280.,3200.,dist));/*@desktop*/${globalThis.spaceuVisuals?`
   // A rough, partially sheltered surface sees more blue skylight than
   // horizon. Keep the HDR solar disk out of the reflected cloud term.
   vec3 dome=sky/(1.+.78*max(sky.r,max(sky.g,sky.b)));
   dome=mix(dome,vec3(dot(dome,vec3(.2126,.7152,.0722))),.08+.24*lagoon);
   float mirror=.039+.009*lagoon+fresnel*(.57-.12*lagoon);
   sea=mix(body,dome,mirror);
   sea*=1.-.26*bankEdge*lagoon;
   // Approximate the unresolved normal variance over a pixel. Redistribute
   // the sun trail into a wider, softer lobe instead of clipping highlights.
   vec3 rx=dFdx(R),rz=dFdy(R);
   float variance=min(.0035,.033*(dot(rx,rx)+dot(rz,rz)));
   lobe=1./(1./(lobe*(1.+.45*waveDetail))+variance*surfaceDetail);
   // Light crosses the shallow shelf and the thin backlit tips of breakers.
   float crest=smoothstep(.08,.57,movement.z+.38*chop.z+.24*a.z);
   float through=pow(max(0.,dot(view,sunlight)),3.);
   float shoal=exp(-1.2*depth)*(.61+.28*inner+.22*gust.g);
   sea+=vec3(.012,.111,.088)*surfaceDetail*gulf*cloud*
        (shoal+crest*(.12+.83*through))*(1.-smoothstep(950.,3400.,dist));`:''}/*@end*/
   float spec=(.039*pow(solar,16.)+.25*pow(solar,104.)+lobe*.0065*pow(solar,lobe));
   /*@desktop*/${globalThis.spaceuVisuals?`
   // Broaden the track towards the horizon without blowing out the lagoon.
   float glints=.88+.32*gust.b+.56*chop.z;
   spec=(spec/(1.+.33*spec)+.152*pow(solar,43.))*glints;
   // Unresolved small wave facets in the shallow inlets scatter afternoon
   // light along a narrow path. Use the actual sun and camera vectors.
   float trackSun=max(dot(normalize(view.xz),normalize(sunlight.xz)),0.);
   float silver=pow(trackSun,29.)*exp(-4.7*abs(sunlight.y+view.y));
   sea+=vec3(1.12,1.12,1.08)*(.76*silver+sunTrack(view))*glints*(.74+.67*lagoon)*cloud;
   `:''}/*@end*/sea+=vec3(1.,.638,.335)*spec*(.16+.84*cloud)*(.76+a.z+b.g*.44);
   // The white lip rides the front face. Froth lingers behind the lip,
   // stretches alongshore and drains through moving holes and channels.
   /*@desktop*/${globalThis.spaceuVisuals?`
   // Beyond the outer bar there is no uprush or depth-limited breaker.
   // Keep the spectrum, irregular whitecaps, sediment and light response.
   vec4 surf=vec4(0.);
   float cover=1.;
   if(d<216.){
   `:''}/*@end*/vec3 packetA=packet(p,d,t);
   float phi=packetA.x+.63*gust.x+.24*gust.z+.29*a.z+.175*b.z+.35*sin(.06*d-.055*p.y+.18*t);
   float offshore=bar(d,121.+14.*sin(.007*p.y)+bank.y*27.,34.);
   float power=.58*packetA.z+.29*gust.b+.24*bank.b+.14*cos(packetA.y)+.235*offshore+.12*inner+.195;
   float energy=smoothstep(.39,.92,power+.165*gust.g)* (1.-smoothstep(108.,208.,d));
   float breakAngle=phi+.36+(.11+c.z*.05)*sin(.79*p.y+t*.72);
   float front=cos(breakAngle),ahead=sin(breakAngle);
   float scud=smoothstep(.15,.88,1.-abs(ahead-.07)) * smoothstep(.09,1.,front);
   float lip=pow(max(front,0.),13.)*energy;
   float tail=(.5+.5*cos(breakAngle-1.15))*smoothstep(-.36,.73,ahead+.17);
   float froth=lip*.98+(.54*tail+.22*scud)*energy;
   float wash=cos(phi+.13+gust.b*.38)+cos(.206*d+t*1.203+p.y*.074)*.59;
   froth+=bar(d,8.,16.)*(.285+.245*wash+.31*gust.b);
   float waterline=field.y+.055+.142*cos(packetA.x)+.062*cos(packetA.y)+.033*tiny.b+.032*b.r+.029*c.z;
   float runup=smoothstep(-.037,.041,waterline);
   float swash=1.-smoothstep(4.,14.,d);
   froth*=1.-.73*swash;
   froth+=bar(waterline,.047,.062)*(.59+.32*gust.y+.124*wash)*swash;
   froth+=bar(d+1.9*gust.r+1.57*a.z,1.2,5.)*(.20+.11*wash+.248*gust.y);
   /*@desktop*/${globalThis.spaceuVisuals?`
     surf=vec4(lip,tail,energy,froth);
     cover=runup;
   }
   float lip=surf.x,tail=surf.y,energy=surf.z,froth=surf.w,runup=cover;
   `:''}/*@end*/// Whitewater is an aerated web, interrupted by lanes of returning water.
   vec4 net=wind((turn*(p+current*.7)+vec2(b.z,.7*a.r)+.23*c.gb)/24.);
   float rill=smoothstep(.078,.39,.7*a.z-.69*b.x+.57*net.z);
   froth*=1.-rill*.45;
   float bubbles=.54*a.a+.37*b.a+.32*c.a+.18*f.a;
   float lace=.43*a.b+.55*b.b+.67*c.b+.60*f.b+.27*tiny.r+.26*(bubbles-.51)+.245*(net.a-.35);
   /*@desktop*/${globalThis.spaceuVisuals?`lace+=waveDetail*(.37*capillary.b+.25*capillary.a);
   `:''}/*@end*/float foam=smoothstep(.107,.955,froth+lace*clamp(froth*5.,0.,1.));
   float whitecap=smoothstep(.33,.78,mix(movement.z,chop.z*.84,remote)+.48*a.z+.21*b.z-.24*slope.x);
   foam=max(foam,whitecap*smoothstep(.035,.22,lace)*.65);
   foam*=gulf*(.81+.14*gust.y+.16*lace+.137*(bubbles-.55));
   vec3 spray=mix(vec3(.361,.433,.475),vec3(.893,.899,.84),cloud)*(.89+.26*lace+.15*bubbles+.46*movement.z);
   /*@desktop*/${globalThis.spaceuVisuals?`
   // Sunlit crests and cool aerated water linger in different proportions.
   float curl=lip*smoothstep(.12,.64,energy)*gulf;
   float aerated=clamp(foam+.31*curl+.14*gulf*energy*tail*(.65+bubbles),0.,1.);
   sea=mix(sea,vec3(.153,.235,.225)*(.57+.55*cloud),aerated*(1.-aerated)*1.8);
   spray*=mix(vec3(.86,.92,1.),vec3(1.04,1.,.96),clamp(.32*cloud+.77*curl,0.,1.));
   // Break wave trains over interrupted, drifting bars rather than
   // repeating a row of bright commas along the coast. Suppress breakers
   // in the ship channel between the two jetties.
   vec2 coastal=eastSouth(p);
   float channel=passFlow(coastal);
   float approach=smoothstep(540.,2100.,dist);
   float train=.50+.50*bank.g+.58*gust.z+.26*a.b;
   float wrack=bar(d,12.+gust.g*5.+2.*a.b,10.)*(.27+.23*train+.067*b.r);
   float curlBand=bar(d,49.+bank.g*30.+gust.b*11.+3.*sin(.013*p.y+.41*t),16.);
   float laceBand=smoothstep(.17,.69,.40*train+.46*bank.r+.33*gust.g+.37*lace+.23);
   float broken=wrack+(.23+.36*laceBand)*curlBand*laceBand+.32*aerated*train;
   foam=mix(aerated,broken,approach)*(1.-.42*smoothstep(2100.,7100.,dist))*gulf*(1.-channel);
   // The Sentinel plume marks the regional sediment supply. Filter it
   // over the mixing distance so the captured tidal front cannot stay
   // frozen in the surf as the live wind and tide cross the jetties.
   float mixing=smoothstep(24.,510.,d);
   vec2 scudUV=p+(67.+84.*mixing)*bank.gb+31.*gust.gr+19.*chop.gr;
   vec2 pigment=coastalHue(scudUV,3.76+1.02*mixing);
   // Near the beach, land in the optical footprint can be brighter
   // than water. Use suspended sand from the surf zone in that strip.
   float stirred=.39+.24*bank.g+.15*gust.b+.10*chop.z;
   float silt=mix(stirred,pigment.x*pigment.y,smoothstep(38.,436.,d));
   vec3 deep=mix(vec3(.012,.055,.096),vec3(.045,.166,.159),silt);
   deep*=.52+.49*cloud+.20*bank.x+.13*gust.b+.15*chop.z;
   sea+=gulf*(.68*approach*(deep-vec3(.028,.066,.091)));
   sea=max(vec3(.001),sea);
   if(channel>.002){
     vec3 flow=tidalSurface(p,view,t,sunTrack(view),.82,cloud);
     sea=mix(sea,flow,channel);
   }
   `:''}/*@end*/sea=mix(sea,spray,clamp(foam,0.,1.));
   float alpha=mix(smoothstep(-.026,.089,field.y+.014*gust.b)*.88,mix(runup,1.,smoothstep(2.,13.,d)),gulf);
   /*@desktop*/${globalThis.spaceuVisuals?`
   // Preserve the surveyed bank but keep the submerged photograph from
   // showing through the flat centimetre-scale steps in the survey.
   alpha=mix(smoothstep(-.009,.024,field.y+.009*gust.b),alpha,gulf);
   // Keep the moving near mesh then hand the smaller inlets to the
   // pixel-accurate 4 m survey before the knots grow wider than the banks.
   vec2 shoreUV=banksUV(eastSouth(p));
   vec2 shoreDx=dFdx(shoreUV),shoreDy=dFdy(shoreUV);
   // Only fade inland. Keep the Gulf opaque through the pass, where
   // the submerged shelf has been culled.
   float estuarine=smoothstep(36.,125.,field.x);
   float sheltered=estuarine*smoothstep(480.,1480.,length(p));
   if(sheltered>.001){
     vec2 sampleBank=textureGrad(estuary,shoreUV,shoreDx,shoreDy).rg;
     float opticalDepth=clamp(1.-sampleBank.g*(255./120.),0.,1.);
     sea=mix(sea,tidalSurface(p,view,t,sunTrack(view),opticalDepth,cloud),sheltered);
   }
   alpha*=1.-estuarine*smoothstep(1550.,2050.,length(p));
   `:''}/*@end*/if(alpha<.019)discard;
   gl_FragColor=vec4(haze(sea,view,dist),alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`
}

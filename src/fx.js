import * as T from 'three'
import {clip} from './flight.js'
import {engineState,b23LandingOrder} from './engineState.js'
const tau=2*Math.PI
let r=321
const rand=()=>((r=Math.imul(r,1664525)+1013904223)>>>0)/4294967296
const smooth=v=>v*v*(3-2*v),mix=(a,b,t)=>a+(b-a)*t
const field=Float32Array.from({length:65536},rand)
function noise(x,y){
 let X=Math.floor(x),Y=Math.floor(y),u=smooth(x-X),v=smooth(y-Y),i=X+256*Y
 return mix(mix(field[i&65535],field[(i+1)&65535],u),mix(field[(i+256)&65535],field[(i+257)&65535],u),v)
}
function cloudMap(glow=false){
 const w=192,c=new Uint8Array(w*w*4)
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){
   let a=x/w-.5,b=y/w-.5,i=4*(y*w+x),d=2*Math.hypot(a,b)
   let n=0
   for(let k=0;k<6;k++){
     const s=5*2**k
     n+=(noise(22+s*a,18+s*b)-.5)*.63**k
   }
   const density=clip((1-d+n*.55)*1.23)*clip((1-d)*5)
   const light=clip(.74+.3*n-.37*b+.15*a)
   c[i]=c[i+1]=c[i+2]=glow?255:Math.round(light*255)
   c[i+3]=255*(glow?Math.exp(-d*d*6)*clip(3-3*d):density)
 }
 const t=new T.DataTexture(c,w,w);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true
 return t
}
export function makeFX(scene,rocket,upperStage){
 const mat=()=>new T.ShaderMaterial({
   uniforms:{reach:{value:0},time:{value:0},strength:{value:0},thinAir:{value:0},density:{value:1}},
   transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,forceSinglePass:true,
   // Billboard only the transverse axis of each sheet. Nozzle positions
   // and exhaust direction stay in vehicle coordinates in both live feeds.
   vertexShader:`attribute vec4 outlet;
   uniform float reach,thinAir;
   varying vec2 p;varying float phase;
   void main(){
     vec3 axis=normalize(modelViewMatrix[1].xyz);
     vec3 base=(modelViewMatrix*vec4(outlet.xyz,1.)).xyz;
     vec3 side=cross(base,axis);
     side=dot(side,side)>.000001?normalize(side):normalize(modelViewMatrix[0].xyz);
     float y=1.-uv.y;
     float spread=.17+.78*y+thinAir*.45*sqrt(y);
     float x=position.x*spread;
     vec3 v=base-reach*y*axis+side*x*outlet.w;
     phase=dot(outlet.xz,vec2(.538,.843));
     p=vec2(.5+x,uv.y);
     gl_Position=projectionMatrix*vec4(v,1.);
   }`,
   fragmentShader:`varying vec2 p;varying float phase;
   uniform float time,strength,thinAir,density;
   float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
   float n(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
   void main(){
     float t=time*4.+phase*8.,y=1.-p.y,x=2.*p.x-1.;
     vec2 q=vec2(x*6.+phase,y*12.-t*3.);
     float e=n(q)*.54+n(q*2.37)*.28+n(q*5.8)*.18;
     float ring=.85+.15*cos(59.*pow(y+.03,.75));
     float wd=(.115+.65*y+thinAir*.34*sqrt(y))*mix(ring,1.,thinAir*.73);
     float d=abs(x+(e-.5)*(.015+.51*y))/wd;
     float v=clamp((1.-y)*1.2+(e-.52)*1.15*y,0.,1.)*(1.-smoothstep(.74,1.,y));
     float core=exp(-2.*d*d)*v*v;
     float edge=exp(-1.5*d*d)*v;
     vec3 hue=mix(vec3(.19,.39,1.),vec3(1.,.48,.17),smoothstep(.01,.36,y));
     vec3 rgb=hue*edge*1.13+vec3(1.,.92,.8)*core*1.96+vec3(.44,.08,.012)*exp(-.46*d*d)*v;
     vec3 shock=mix(vec3(.38,.561,1.),vec3(.558,.269,.546),smoothstep(.025,.54,y));
     vec3 vapor=shock*(.68*edge+.35*core)+vec3(.599,.875,1.)*core;
     float attenuation=mix(1.,density,smoothstep(.0,.10,y));
     gl_FragColor=vec4(mix(rgb,vapor,thinAir),strength*attenuation);
   }`})
 const plane=new T.PlaneGeometry(1,1);plane.translate(0,-.5,0)
 const booster=rocket.children.find(child=>child.userData.setFins)
 // Build the launch and return outlet lists from the same nozzle centres.
 function bank(parent,isShip){
   const outlets=[]
   function ring(count,r,phase,height,width){
     for(let j=0;j<count;j++){
       const a=tau*j/count+phase
       outlets.push(r*Math.sin(a),height,r*Math.cos(a),width)
     }
   }
   if(isShip){
     ring(3,.86,0,.077,9.8)
     ring(3,2.875,Math.PI/3,.124,16.4)
   }else{
     ring(3,.82,0,-66,9.4)
     ring(10,2.19,Math.PI/10,-66,9.4)
     ring(20,3.628,0,-65.888,9.4)
   }
   const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1,1,6))
   let selectBank
   if(!isShip){
     // Hot staging needs three centres. Recovery uses a different trio.
     const landing=b23LandingOrder.flatMap(i=>outlets.slice(i*4,i*4+4))
     const nominal=new T.InstancedBufferAttribute(new Float32Array(outlets),4)
     const returning=new T.InstancedBufferAttribute(new Float32Array(landing),4)
     geo.setAttribute('outlet',nominal)
     selectBank=landingBurn=>{
       const attr=landingBurn?returning:nominal
       if(geo.attributes.outlet!==attr)geo.setAttribute('outlet',attr)
     }
   }else geo.setAttribute('outlet',new T.InstancedBufferAttribute(new Float32Array(outlets),4))
   const jet=new T.Mesh(geo,mat())
   jet.name=isShip?'Starship exhaust':'Super Heavy exhaust'
   jet.visible=false;jet.frustumCulled=false;jet.renderOrder=6
   parent.add(jet)
   const glow=puff(parent,true,true)
   glow.visible=false;glow.position.y=isShip?-2.8:-69
   return {jet,glow,selectBank}
 }
 // Paired gas jets give pitch corrections a visible direction.
 const rcs=[]
 const gas=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
   blending:T.AdditiveBlending,forceSinglePass:true,
   uniforms:{phase:{value:0},flow:{value:0}},
   vertexShader:`varying vec2 coord;void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 coord;uniform float phase,flow;
     void main(){
       float t=1.-coord.y;
       float d=(coord.x-.5+.042*t*cos(14.*coord.x+t*17.-phase*26.))/(.056+.444*t);
       float ray=cos(d*15.-phase*13.)*.207+.78;
       float lum=ray*exp(-3.*d*d)*(1.-t)*(1.-t);
       gl_FragColor=vec4(.61,.771,.894,flow*lum);
     }`})
 for(let i=0;i<2;i++){
   const m=new T.Mesh(plane,gas)
   m.renderOrder=6;m.visible=false;rocket.add(m);rcs.push(m)
 }
 const smoke=cloudMap(),halo=cloudMap(true)
 function puff(parent,hot=false,flare=false){
   const s=new T.Sprite(new T.SpriteMaterial({map:flare?halo:smoke,transparent:true,depthWrite:false,
     blending:hot?T.AdditiveBlending:T.NormalBlending, toneMapped:false,fog:false}))
   s.renderOrder=hot?7:4;parent.add(s);return s
 }
 // Two instanced draws at hot staging, one during any single-stage burn.
 const lower=bank(booster,false),upper=bank(upperStage,true)
/*@desktop*/ const launch=globalThis.spaceuVisuals?.makeLaunchPlume?.(scene,booster,lower.jet.geometry,field,upperStage)
 const nozzles=launch&&globalThis.spaceuVisuals.makeFlightPlumes(booster,lower,upper,launch.curls)
/*@end*/ function burn({jet,glow},count,power,reach,time,vacuum){
   jet.visible=glow.visible=count>0&&power>0
   jet.geometry.instanceCount=count
   if(!jet.visible)return
   const u=jet.material.uniforms
   u.reach.value=reach;u.time.value=time;u.strength.value=power
   u.thinAir.value=vacuum?1:0;u.density.value=count>5?Math.sqrt(4/count):1
   glow.material.color.setHex(vacuum?0x739cff:0xffa553)
   glow.material.opacity=.64*power
   const width=count===33?54:count>=6?27:count===1?14:20
   glow.scale.set(width,width*1.27,1)
   // A single sea-level engine sits off-axis.
   glow.position.z=count===1?.86:0
 }
 const light=new T.PointLight(0xffa452,0,46,2);light.position.set(0,-68,0);rocket.add(light)
 const flash=puff(scene,true,true);flash.material.color.set(0xffac64)
 const vapours=Array.from({length:44},(_,i)=>({s:puff(scene),phase:rand(),v:rand(),a:i*2.39996}))
 const explosion=Array.from({length:40},(_,i)=>({s:puff(scene,i<19),a:tau*rand(),v:rand(),q:rand(),dy:rand()}))
 const geometry=new T.BufferGeometry()
 const sparks=new Float32Array(510)
 geometry.setAttribute('position',new T.BufferAttribute(sparks,3))
 const metal=new T.Points(geometry,new T.PointsMaterial({size:.38,color:0xffc268,blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
 metal.frustumCulled=false;scene.add(metal)
 const smoky=new T.Color(0xffe0bf),haze=new T.Color(0xfff2de)
 const shine=new T.Vector3()
 function update(s,time,post,impact,menu,stack=false,cam,stage=0){
   const hotStage=stage===2&&s.eventT>=0
   const ascent=stage===1||stage===2&&!hotStage
   const vacuum=stage===2||stage===3||stage===5
   const shipFlip=stage===8&&s.flip
   const flow=(shipFlip&&!s.lit||stage===3&&!s.lit)&&!s.done?clip(Math.abs(s.omega||0)*2.51):0
   gas.uniforms.phase.value=time;gas.uniforms.flow.value=flow/*@desktop*/*(nozzles?.49:1)/*@end*/
   for(let i=0;i<2;i++){
      const m=rcs[i]
      m.visible=flow>.082
      if(m.visible){
        const sign=Math.sign(s.omega)*(i?-1:1)
        m.position.set(-sign*(shipFlip?3.7:4.),shipFlip?(i?-33:4):(i?-56:-8),1.48)
        m.rotation.z=-Math.PI/2*sign
        m.scale.set(8,6+flow*(6.42+1.93*Math.sin(56.5*time)),1)
      }
   }
   if(stack){
/*@desktop*/     launch?.hide();nozzles?.(null)
/*@end*/     lower.jet.visible=upper.jet.visible=lower.glow.visible=upper.glow.visible=false
     flash.visible=metal.visible=false;light.intensity=0
     explosion.forEach(m=>m.s.visible=false)
     for(let i=0;i<vapours.length;i++){
        const {s:b,phase,v,a}=vapours[i]
        const t=(time*(.10+.07*v)+phase)%1
        const ship=i<23
        b.visible=ship&&upperStage.visible||!ship
        const width=1.4+7.9*t
        b.position.set(-4.1-5.8*t+1.15*v, (ship?112:58)-t*6.3+v*1.34,1.56+Math.cos(a)*(1.1+2*t))
        b.material.opacity=.122*Math.sin(t*3.14159)*(1-t*.8)
        b.material.rotation=a+t*.93;b.material.color.set(0xf3f7ff)
        b.scale.set(width,width*.66,1)
     }
     return
   }
   const state=engineState(s,post),p=rocket.position
   const flicker=1+.032*Math.sin(87*time)+.04*Math.sin(61*time+.43)
   const throttle=clip((s.power||0)*(ascent?1.12:1.6))
   const boost=state.booster===0?0:hotStage||stage===3&&!s.lit?.64:throttle
   const ship=state.ship===0?0:hotStage?1:throttle
   const pow=Math.max(boost,ship)
   lower.selectBank(stage===4)
   burn(lower,state.booster,boost,(state.booster===33?29+boost*83:11+boost*27)*flicker,time,vacuum)
   burn(upper,state.ship,ship,(hotStage?39:10+ship*23)*flicker,time,vacuum)
   // Transform a single point light into rocket space from the active
   // engine bank, including the interstage gap and the booster's rotation.
   const emitting=ship?upperStage:booster
   shine.set(0,ship?-2:-68,state.ship===1?.86:0)
   light.position.copy(shine.applyQuaternion(emitting.quaternion).add(emitting.position))
   light.color.setHex(vacuum?0x8ebafa:0xffa452)
   light.intensity=(state.booster===33?2100:160)*pow*flicker
/*@desktop*/   if(launch){
     if(stage===1){
       lower.jet.visible=lower.glow.visible=false
       light.intensity=4900*pow*flicker
       light.color.setHex(0xffb67a)
       launch.update(s,time,boost,flicker,cam,post)
     }else if(stage===4||stage===8)launch.update(s,time,pow,flicker,cam,post)
     else launch.hide()
     nozzles?.(s,post,light,state,boost,ship,flicker)
     if(stage===6){
       // Use the engine lamp while coasting. Adding a camera-visible light
       // here would compile a new variant of every lit material on entry.
       light.position.set(2,49,10).applyQuaternion(upperStage.quaternion).add(upperStage.position)
       light.color.setHex(0xff4c0a)
       light.intensity=172*globalThis.spaceuVisuals.ionisation
     }
   }
/*@end*/   const base=stage===1?pow*clip((291-s.h)/212): (menu?.53:clip((62-s.h)/47))*Math.max(pow,.45*clip(1-post/4))
   for(let i=0;i<vapours.length;i++){
     const {s:b,a,phase,v}=vapours[i]
/*@desktop*/     if(launch&&(stage===1||stage===4||stage===8)){b.visible=false;continue}
/*@end*/     const t=(time*(.16+v*.12)+phase)%1
     let width,alpha
     if(i<31){
       const radius=4+t*(stage===1?99:63)
       b.position.set(s.x+Math.sin(a)*radius+10*t,16+v*21*t+t*t*17,s.z+Math.cos(a)*radius)
       width=(stage===1?23+t*84:16+t*53)*(.86+.58*v)
       alpha=base*(s.isShip?.56:.94)*Math.sin(t*Math.PI)
       b.material.color.copy(smoky)
     }else{
       const w=5+7*t
       b.position.set(p.x+Math.cos(a)*w+3*t,p.y-5-t*(s.isShip?22:39)+v*2,p.z+Math.sin(a)*w)
       width=3+t*14
       alpha=.24*Math.sin(t*Math.PI)*(1-.63*t)
       b.material.color.copy(haze)
     }
     b.visible=alpha>.012&&(!stage||stage===1||stage===4||stage===8);b.material.opacity=alpha;b.material.rotation=a+t*.67;b.scale.set(width,width*.89,1)
   }
   const t=post,x=stage===6?0:s.x+(s.isShip?14:30)*s.ax
   const y=stage===6?0:stage===1?s.h+80:s.done==='tower'?100+s.h-32:99,z=p.z
   const blast=impact&&post>0&&post<5
   metal.visible=flash.visible=blast
   explosion.forEach(({s:b,a,v,q,dy},i)=>{
     b.visible=blast
     if(!blast)return
     const hot=i<19,rad=(1-Math.exp(-3*t))*(4+18*v)
     b.position.set(x+rad*Math.cos(a),y+(dy-.4)*rad*2+t*4,z+rad*Math.sin(a)+5)
     let size=(10+q*23)*clip(t*5)*(1+t*.17)
     b.scale.set(size,size,1)
     b.material.rotation=a+t*.4;b.material.color.set(hot?(i%3?0xff6012:0xffbd58):(i%2?0x443e3a:0x695955))
     b.material.opacity=hot?clip(1.5-t*(1.1+v)):.93*clip(1.5-t*.34)
   })
   if(blast){
     flash.position.set(x,y,z+9);flash.scale.set(120,112,1);flash.material.opacity=clip(1.55-3*t)
     for(let i=0;i<170;i++){
       const r=t*(12+field[i]*45),j=i*3
       sparks[j]=x+Math.sin(i*3.14*.68)*r;sparks[j+1]=y+t*(field[400+i]*53-17)-11*t*t;sparks[j+2]=z+Math.cos(i*3.14*.68)*r
     }
     geometry.attributes.position.needsUpdate=true;metal.material.opacity=clip(2-t)
   }
 }
 return {update}
}

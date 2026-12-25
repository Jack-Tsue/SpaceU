import * as T from 'three'
import {instrumentLayout} from './viewport.js'

// Copy only the instrument band. Sampling directly in display RGB avoids a
// second filmic curve and leaves the rest of the flight image untouched.
// All coordinates are relative to the safe play area, measured from below.
export function makeGlass(renderer){
 if(!renderer.copyFramebufferToTexture || !renderer.getContext?.()?.copyTexSubImage2D)return ()=>{}
 const cam=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const pass=new T.Scene(), size=new T.Vector2()
 const tex={value:null},extent={value:new T.Vector4()},shape={value:new T.Vector4()},plane={value:new T.Vector4()}
 const pane=new T.ShaderMaterial({
   toneMapped:false,depthTest:false,depthWrite:false,blending:T.NoBlending,
   uniforms:{frame:tex,extent,shape,plane},
   vertexShader:`uniform vec4 extent;varying vec2 st;
   void main(){st=uv;gl_Position=vec4(position.x,uv.y*2.*extent.z-1.,0.,1.);}`,
   fragmentShader:`uniform sampler2D frame;
   uniform vec4 extent,shape,plane;varying vec2 st;
   float smoothMax(float a,float b,float k){
     float d=max(0.,k-abs(a-b));
     return max(a,b)+d*d*.25/k;
   }
   void main(){
     vec2 p=st*extent.xy-plane.xy;
     float w=plane.z, h=plane.w;
     float side=min(p.x,w-p.x);
     float y=p.y-shape.z;
     float edge=shape.x;
     float small=shape.y;
     // A thin bevel curves into the diagonal shoulders of each side lens.
     float slope=(side-edge)*.86;
     float top=h-smoothMax(slope,0.,31.);
     float dist=mix(top,h,small)-y;
     float cover=smoothstep(-.9,1.,dist);
     float rim=exp(-abs(dist)*.62);
     float skirt=1.-smoothstep(-30.,h+21.,y);
     float low=1.-smoothstep(-10.,h*.80,y);
     float glaze=cover*(1.-small*.43);
     float frost=max(glaze*.96,skirt*.91);
     vec2 radius=vec2(1./extent.x,1./extent.y);
     vec2 ref=radius*vec2(sign(w*.5-p.x)*1.3,-1.75)*cover*(.83+1.8*rim);
     vec2 k=radius*(.85+3.55*frost);
     vec2 a=st+ref;
     vec3 c=texture2D(frame,st).rgb;
     vec3 b=texture2D(frame,a).rgb*.16;
     b+=.12*(texture2D(frame,a+vec2(k.x,0.)).rgb+texture2D(frame,a-vec2(k.x,0.)).rgb+
             texture2D(frame,a+vec2(0.,k.y)).rgb+texture2D(frame,a-vec2(0.,k.y)).rgb);
     b+=.09*(texture2D(frame,a+k).rgb+texture2D(frame,a-k).rgb+
             texture2D(frame,a+vec2(-k.x,k.y)).rgb+texture2D(frame,a+vec2(k.x,-k.y)).rgb);
     c=mix(c,b,frost);
     float lum=dot(c,vec3(.2126,.7152,.0722));
     vec3 navy=vec3(.035,.085,.153);
     float veil=(1.-smoothstep(h-10.,h+24.,y))*smoothstep(.12,.88,lum);
     float coat=(.338+.205*lum)*glaze + (.41-.33*glaze)*veil;
     c=mix(vec3(lum),c,1.+glaze*.17);
     c=mix(c,navy,coat);
     c=mix(c,vec3(.006,.023,.047),skirt*(.38+.205*lum)+.103*low);
     float sheen=.039*pow(clamp(y/h,0.,1.),3.);
     vec3 sky=vec3(.49,.74,1.);
     c+=sky*glaze*(sheen+.082*exp(-abs(side-edge*.73+y*.78)*.014));
     c+=vec3(.69,.84,1.)*rim*(.168-small*.114);
     float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
     c+=(grain-.5)*.009*frost;
     gl_FragColor=vec4(c,1.);
   }`
 })
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),pane)
 mesh.frustumCulled=false;pass.add(mesh)
 let tw=0,th=0
 return (w,h,touch,watch,tour=false)=>{/*@desktop*/
   if(!tour&&(globalThis.spaceuVisuals?.cleanFlight||globalThis.spaceuVisuals?.lens?.composited))return/*@end*/
   const g=instrumentLayout(w,h,touch,watch)
   if(tour){
     g.depth=g.slim?185:g.compact?114:89
     g.controls=0;g.slim=true
   }
   renderer.getDrawingBufferSize(size)
   const band=Math.min(h,(g.bottom+g.controls+g.depth+26)*g.q)
   const bh=Math.min(size.y,Math.ceil(size.y*band/h))
   if(tw!==size.x||th!==bh){
     tex.value?.dispose()
     tw=size.x;th=bh
     const t=new T.FramebufferTexture(tw,th)
     t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false
     tex.value=t
   }
   extent.value.set(w/g.q,h*th/size.y/g.q,th/size.y,1)
   shape.value.set(g.edge,g.slim?1:0,g.controls,0)
   plane.value.set(g.left,g.bottom,g.W,g.depth)
   const prior=renderer.autoClear
   renderer.autoClear=false
   try{renderer.copyFramebufferToTexture(tex.value);renderer.render(pass,cam)}
   finally{renderer.autoClear=prior}
 }
}

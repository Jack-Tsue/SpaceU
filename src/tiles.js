import * as T from 'three'

const {PI,sqrt,abs,sin,cos,min,max,exp,round,floor}=Math
const clamp=u=>min(1,max(0,u))
const root3=sqrt(3), rowStep=root3*.5, cols=8, rows=8
const pitch=.249
const axis=(a,r,y)=>new T.Vector3(sin(a)*r,y,cos(a)*r)
function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
function atlas(){
 // Eight staggered rows of ceramic. Every face samples a complete individual
 // hexagon, including the diamond-ground perimeter and a sliver of the gap
 // filler. The same atlas tiles continuously over the four control surfaces.
 const W=768,H=672,C=new Uint8Array(W*H*4),N=new Uint8Array(W*H*4),R=new Uint8Array(W*H*4)
 const rand=rng(91071),samples=Array.from({length:rows*cols},()=>[rand()-.5,rand()-.5,rand()-.5,rand()-.5])
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
   const x=(i+.5)*cols/W,y=(j+.5)*rows*rowStep/H,k=4*(i+j*W)
   const ex=round(x),ey=round(y/root3)*2
   const ox=floor(x)+.5,oy=floor(y/root3)*2+1
   const even=(x-ex)**2+(y-ey*rowStep)**2<(x-ox)**2+(y-oy*rowStep)**2
   const ux=even?ex:ox,uy=even?ey:oy
   const [shade,p,q,w]=samples[uy%rows*cols+floor(ux)%cols]
   const u=x-ux,v=y-uy*rowStep
   const h=abs(u),a=.5*h+rowStep*abs(v)
   const nx=Math.sign(u)*(h>a?1:.5),ny=Math.sign(v)*(h>a?0:rowStep)
   const grain=rand()-.5, fleck=rand()-.5
   const cloud=sin(13*u+7*v+9*w)+.41*cos(27*v+7*u)+.36*cos(66*v-19*u+6*w)
   const edge=max(h,a)+grain*.0022+.00085*cloud
   const bevel=clamp((edge-.455)*37),gap=clamp((edge-.476)*138)
   const seal=clamp((edge-.484)*130)
   const patina=sin(y*11+x*18)+.38*sin(y*84.-x*3.)
   const base=65+7*shade+10*grain+7*fleck+1.35*cloud+.66*patina
   const highlight=13*bevel+6*bevel*patina
   const dark=clamp((edge-.394)*8)
   const L=(base+highlight-8*dark)*(1-gap*.68)+seal*(104+15*shade+6*cloud+19*grain)
   const slope=bevel*(.34+.14*w)*(1.-seal)
   const m=nx*slope+.036*p+.11*grain+.027*cloud,n=ny*slope+.052*q+.11*fleck+.022*patina
   C[k]=L*.997;C[k+1]=L*.99;C[k+2]=L*1.003;C[k+3]=255
   N[k]=128+127*m;N[k+1]=128+127*n;N[k+2]=127+127*sqrt(1-m*m-n*n);N[k+3]=255
   R[k]=255;R[k+1]=139+28*shade+15*grain+19*w+43*gap-27*bevel;R[k+2]=255;R[k+3]=255
 }
 function texture(a,colour=false){
   const t=new T.DataTexture(a,W,H)
   t.generateMipmaps=true;t.wrapS=t.wrapT=T.RepeatWrapping
   t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=8
   if(colour)t.colorSpace=T.SRGBColorSpace
   t.needsUpdate=true
   return t
 }
 return {map:texture(C,true),normalMap:texture(N),roughnessMap:texture(R)}
}
function ceramic(maps,faces){
 const m=new T.MeshStandardMaterial({...maps,vertexColors:faces,metalness:.025,roughness:1,envMapIntensity:1.24,side:T.DoubleSide})
 m.name=faces?'Tessellated black ceramic':'Flap thermal blanket'
 // Sky and cloud bounce in the umbra of the vehicle. Scale by the actual
 // face reflectance so the joints and the individual firings stay visible.
 m.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',
    '#include <lights_fragment_end>\n'+
    'float ceramicGrazing = 1.0 - max(dot(normalize(vViewPosition), normal), 0.);\n'+
    'reflectedLight.indirectDiffuse += vec3(.978,.994,1.04) * diffuseColor.rgb * (.154+.49*ceramicGrazing);\n')
 }
 return m
}
export function shield(ship,mesh,radius,height){
 const maps=atlas()
 const points=[],uv=[],colours=[],norms=[],indices=[],rand=rng(9124191)
 const dy=pitch*rowStep
 for(let row=0,y=.125;y<height-.06;row++,y=.125+row*dy){
   const R=radius(y),arc=y>51.38?PI:y>39.5?2.225:1.836
   // Parametrize vertices by developed arc, including the tapered ogive.
   // Adjacent rows touch the same physical corners as the radius falls.
   const count=Math.ceil(2*PI*R/pitch),da=pitch/R,sh=(row&1)*.5
   const ring=.024*sin(y*3.436)+.031*cos(row*.51)
   for(let j=-floor(count/2);j<Math.ceil(count/2);j++){
     const a=(j+sh)*da
     if(abs(a)>arc+.001||a>=PI)continue
     const off=points.length/3,h=.065+.003*(rand()-.5)
     const U=floor(cols*rand()),V=2*floor(.5*rows*rand()),phi=PI/3*floor(6*rand())
     const lean=(rand()-.5)*.063, bank=(rand()-.5)*.055
     const plume=exp(-.19*y)*(.85+.28*cos(7*a)+.2*sin(13*a+y*.35))
     const streak=sin(10*a+y*.082)+.39*sin(17*a-.27*y)+.31*sin(29*a+y*.53)
     const fired=(.98+(.26+.24*(rand()>.953))*(rand()-.5)+.041*streak+ring)*(1.-.29*plume)
     const rust=.017*streak+plume*.14
     const add=(angle,Y,relief,tx,ty)=>{
       const ry=radius(Y)
       angle*=R/max(ry,.445)
       const p=axis(angle,ry+relief,Y)
       const dr=(radius(min(height,Y+.017))-radius(max(0,Y-.017)))/.034
       const norm=axis(angle+lean,1,-dr+bank).normalize()
       points.push(p.x,p.y,p.z);norms.push(norm.x,norm.y,norm.z)
       colours.push(fired*(1+rust),fired,fired*(1-rust*.91))
       uv.push((U+tx)/cols,(V+ty/rowStep)/rows)
     }
     add(a,y,h,0,0)
     for(let k=0;k<6;k++){
       const t=k*PI/3
       add(a+sin(t)*da/root3,min(height-.001,max(.035,y+cos(t)*pitch/root3)),h-.0018,
         sin(t+phi)/root3,cos(t+phi)/root3)
       indices.push(off,off+1+(k+1)%6,off+1+k)
     }
   }
 }
 const g=new T.BufferGeometry()
 for(const [key,data,size] of [['position',points,3],['color',colours,3],['normal',norms,3],['uv',uv,2]]){
    g.setAttribute(key,new T.Float32BufferAttribute(data,size))
 }
 g.setIndex(indices)
 mesh(ship,g,ceramic(maps,true),'Windward · ceramic tiles')
 ship.userData.tileCount=points.length/21
 return ceramic(maps,false)
}

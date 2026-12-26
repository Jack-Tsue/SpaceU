import * as T from 'three'
import {tide,curvature,shoreAt,padRange,roadRange} from './survey.js'

// Bare earth has no canopy. Use the surveyed ground triangles under each
// sample as a root plane, with separate continuous masses of dune and marsh
// vegetation. In particular the white sand between the low ridges stays clear.
export function habitat(parent,at,small,aerial,uniforms,airCode/*@desktop*/,survey/*@end*/){
  const {abs,min,max,floor}=Math
  const clamp=x=>min(1,max(0,x))
  const lerp=(a,b,t)=>a+(b-a)*t
  let seed=983341
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const lattice=Float32Array.from({length:65536},random)
  function field(x,z){
    const i=floor(x),j=floor(z),s=x-i,t=z-j,c=(j&255)*256,d=((j+1)&255)*256
    return lerp(lerp(lattice[c+(i&255)],lattice[c+((i+1)&255)],s),
      lerp(lattice[d+(i&255)],lattice[d+((i+1)&255)],s),t)
  }
  let pixels
  if(typeof document!=='undefined'&&aerial?.image){
    const image=document.createElement('canvas')
    image.width=750;image.height=1000
    const ctx=image.getContext('2d')
    ctx.drawImage(aerial.image,0,0,750,1000)
    pixels=ctx.getImageData(0,0,750,1000).data
  }
  const xs=[],zs=[],scale=small?1.62:1
  for(let x=-1160;x<825;x+=scale*(x<-435?5.7:x<-180?3.4:x<478?2.1:x<587?3:1.76))xs.push(x)
  for(let z=-1230;z<1300;z+=scale*(abs(z)<260?1.84:abs(z)<630?3.3:5.55))zs.push(z)
  const w=xs.length,h=zs.length,n=w*h
  const pos=new Float32Array(n*3),data=new Float32Array(n*3)
  const close=[],tiles=Array.from({length:9},()=>[])
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
    const x=xs[i]+(random()-.5)*.47*(xs[i+1]-xs[i]||4)
    const z=zs[j]+(random()-.5)*.47*(zs[j+1]-zs[j]||4)
    const ground=at(x,z),dry=ground-tide-curvature(x,z),beach=shoreAt(z)-x
    let high=-.26,summer=.87,light=1.04
    if(dry>.12&&beach>33&&roadRange(x,z)>13&&padRange(x,z)>9){
      const u=floor(174.6+x/2.705),v=floor(439.6+z/2.705)
      const a=field(x*.025,z*.029),b=field(x*.097,z*.158),c=field(x*.34+11,z*.42)
      const end=clamp(min(x+1160,z+1230,1300-z)/232)
      const edge=clamp((beach-33)/18)*clamp((dry-.12)/.38)*end
      let green=clamp((dry-.46)*.64+a*.72-.35)
      if(pixels&&u>=0&&u<750&&v>=0&&v<1000){
        const idx=4*(u+v*750)
        const foliage=clamp((165-pixels[idx+1])/62)*clamp((pixels[idx]+15-pixels[idx+2])/11)
        const margin=clamp(min(u/35,v/30,(1000-v)/55))
        green=lerp(green,foliage,margin)
      }
      /*@desktop*/const crown=survey?.canopy(x,z)??-1
      if(survey)green=survey.growth(x,z)
      /*@end*/const cover=green*edge
      const thick=clamp(.96*cover+.51*b+.27*a+.44*c-.68)
      summer=clamp(1.-.81*green+.51*a+.19*b-.29)
      light=.67+.46*a+.36*c+.29*random()
      /*@desktop*/if(survey&&crown>=0){
        // Where LiDAR has first returns use measured clump heights, with
        // the near-IR mask excluding slabs, sheds and paved strips.
        const mass=crown*edge*clamp((green-.03)*4.5)
        high=mass>.106?mass*(.81+.29*random()):-.26
        summer=clamp(1.05-.86*green-.24*mass+.24*(a-.5))
        if(high>.24&&random()<.34)close.push(k)
      }else /*@end*/if(cover>.053&&thick>.095){
        high=(.22+1.35*thick)*(.38+.98*random())*(beach<96?.71:1)
        if(high>.28&&random()<(small?.14:.245)&&(beach<175||abs(z)<540&&x>-375))close.push(k)
      }
    }
    pos[3*k]=x;pos[3*k+1]=ground+high;pos[3*k+2]=z
    data[3*k]=summer;data[3*k+1]=light;data[3*k+2]=high
  }
  // Sink all margins beneath terrain. A short up-sun horizon test darkens
  // contact zones and the sheltered side of each clump beyond shadow range.
  /*@desktop*/const sx=3*Math.sign(uniforms?.sunlight?.value?.x??-1)
  const sz=3*w*Math.sign(uniforms?.sunlight?.value?.z??1)
  /*@end*/for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
    const k=i+w*j,t=k*3
    const gap=/*@desktop*/globalThis.spaceuVisuals?
      max(0,pos[t+1+sx]-pos[t+1],pos[t+1+sz]-pos[t+1],pos[t+1+sx+sz]-pos[t+1]):
      /*@end*/max(0,pos[t+4]-pos[t+1],pos[t-3*w+1]-pos[t+1],pos[t-3*w+4]-pos[t+1])
    data[t+1]*=1.-.47*clamp(gap/(xs[i+1]-xs[i])-.08)
    const ids=tiles[floor(3*j/h)*3+floor(3*i/w)]
    const a=k+1,b=k+w,c=b+1
    if(max(data[t+2],data[3*a+2],data[3*b+2],data[3*c+2])<0)continue
    if(random()>.5)ids.push(k,b,a,a,b,c)
    else ids.push(k,b,c,k,c,a)
  }

  const mat=uniforms&&airCode?new T.ShaderMaterial({
    uniforms,vertexShader:`
      attribute vec3 cover;
      varying vec3 field,pointW;
      void main(){
        pointW=position;field=cover;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:airCode+`
      uniform float uSeconds;
      void main(){
        vec2 p=pointW.xz;
        vec3 eye=pointW-localEye;
        float dist=length(eye);
        vec3 a=rough(p*.67+vec2(33.,3.)),b=rough(2.17*p+a.rb),c=rough(p*8.3+b.gb);
        float tuft=.56*a.r+.61*b.g+.55*c.b;
        if(field.z+tuft*.73<.027) discard;
        float tip=smoothstep(.06,.94,field.z+.29*tuft);
        vec3 n=normalize(cross(dFdx(pointW),dFdy(pointW)));
        n=normalize(vec3(n.x*.54,.87,n.z*.54)+vec3(a.y+b.z,0.,a.z+c.r)*.37);
        vec3 base=mix(vec3(.042,.052,.031),vec3(.163,.151,.091),field.r);
        base=mix(base,vec3(.164,.144,.097),.33*(1.-tip));
        float tint=clamp(.67+tuft+.17*a.b,0.,1.);
        vec3 leaf=base*(.47+.77*tint)*max(field.g,.56)*(.79+.33*tip);
        vec3 direct=vec3(1.39,1.16,.88)*max(dot(n,sunlight),.0)*illumination(p,uSeconds);
        vec3 radiance=leaf*(vec3(.385,.435,.525)+direct);/*@desktop*/${globalThis.spaceuVisuals?`
        // Treat the canopy as a layer of leaves. Cooler recessed stems,
        // dry tips and sunlight through the far edges of clumps stay
        // distinct even when the individual blades leave the pixel grid.
        vec3 patchColor=rough(mat2(.023,.035,-.061,.014)*p);
        vec3 tussock=rough(p*.214+patchColor.rg*.69);
        float straw=smoothstep(.13,.98,field.r+.45*patchColor.g+.28*tussock.b);
        vec3 blades=mix(vec3(.063,.081,.042),vec3(.169,.154,.085),straw);
        blades*=max(field.g,.57)*(.81+.31*tip)*(.68+.49*tint+.20*patchColor.x+.19*tussock.b);
        vec3 facet=normalize(n+vec3(tussock.r,0.,tussock.g)*(.39+.21*surfaceDetail));
        float face=max(0.,dot(facet,sunlight));
        float scatter=pow(max(0.,dot(eye/dist,sunlight)),3.);
        float fringe=smoothstep(.18,.84,tip+.41*tuft+.32*tussock.r);
        float rays=illumination(p,uSeconds);
        vec3 ambient=vec3(.41,.46,.515)*(.76+.24*tip);
        vec3 beam=vec3(1.21,1.14,.97)*face;
        vec3 transmitted=vec3(.041,.036,.015)*scatter*fringe*(.74+.53*straw);
        radiance=blades*ambient+(blades*beam+transmitted)*rays;
        `:''}/*@end*/
        gl_FragColor=vec4(haze(radiance,eye/dist,dist),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }):new T.MeshBasicMaterial({color:0x595f3e})
  const coords=new T.BufferAttribute(pos,3),cover=new T.BufferAttribute(data,3)
  // Share vertex data, but cull sectors independently.
  for(const ids of tiles){
    if(!ids.length)continue
    const g=new T.BufferGeometry()
    g.setAttribute('position',coords);g.setAttribute('cover',cover)
    g.setIndex(new T.BufferAttribute(new Uint32Array(ids),1))
    const box=new T.Box3(),v=new T.Vector3()
    for(const id of ids)box.expandByPoint(v.fromBufferAttribute(coords,id))
    g.boundingBox=box;g.boundingSphere=box.getBoundingSphere(new T.Sphere())
    const mesh=new T.Mesh(g,mat)
    mesh.name='Dune scrub / marsh canopy';mesh.castShadow=true
    parent.add(mesh)
  }

  /*@desktop*/if(survey){
    const {scrubCells,addScrub,tuftCells,addTufts}=globalThis.spaceuVisuals.coastSurvey
    survey.updateTufts=addTufts(T,parent,tuftCells(survey,at,padRange,roadRange,field),uniforms,airCode)
    addScrub(T,parent,scrubCells(survey,at,padRange,roadRange),uniforms,airCode)
  }
  /*@end*/// Wind-combed tufts break the skyline on the dune crests and near the berm.
  // Each tuft shares its root with one of the actual canopy vertices.
  if(close.length){
    const count=close.length*2,positions=new Float32Array(count*9),colors=new Float32Array(count*9)
    let m=0
    for(const id of close){
      const k=id*3,x=pos[k],z=pos[k+2],y=pos[k+1]
      const height=.18+.39*random(),angle=random()*Math.PI
      for(let a=0;a<2;a++){
        const yaw=angle+a*1.51,d=.18+.25*random(),dx=Math.cos(yaw)*d,dz=Math.sin(yaw)*d
        const sun=.97+.26*random(),gold=clamp(data[k]+.13+.16*random())
        positions.set([x-dx,y-.15,z-dz,x+dx,y-.15,z+dz,
          x-.24+random()*.15,y+height*(.67+.52*random()),z+random()*.24],m)
        colors.set([data[k],.68,.43,data[k],.83,.43,gold,sun,1.09],m)
        m+=9
      }
    }
    const g=new T.BufferGeometry(),blades=mat.clone()
    if(mat.uniforms)blades.uniforms=mat.uniforms
    blades.side=T.DoubleSide
    g.setAttribute('position',new T.BufferAttribute(positions,3))
    g.setAttribute('cover',new T.BufferAttribute(colors,3))
    const grass=new T.Mesh(g,blades)
    grass.name='Low windswept salt grass'
    parent.add(grass)
  }
}

// Loading lanes and gutter elevations relative to the graded yard. Follow
// each existing road's actual transform, including the rotated tank yard.
// The details are representative wear, not individual surveyed kerbs.
export function servicePaving(T){
  const {abs,sin,cos,max,round}=Math
  let seed=0x3527
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const n=256,rgba=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++){
    const across=abs((y+.5)/n-.5)
    const tire=abs(abs(across-.25)-.12)
    const track=max(0,1-tire*16)
    const shoulder=max(0,(across-.414)*11)
    const streak=random()-.5
    for(let x=0;x<n;x++){
      const grain=random()-.5
      const wave=sin(x*.073+y*.13)+sin(y*.51-x*.17)
      const light=146+grain*76+wave*9+streak*24+shoulder*36-track*(36+grain*12)
      const i=4*(y*n+x)
      rgba[i]=light+2;rgba[i+1]=light;rgba[i+2]=light-2;rgba[i+3]=255
    }
  }
  const map=new T.DataTexture(rgba,n,n)
  map.generateMipmaps=map.needsUpdate=true
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4
  const surface=new T.MeshStandardMaterial({map,roughness:.88,bumpMap:map,bumpScale:.008})
  surface.name='Yard / rolled asphalt'
  const keys=[],o=new T.Object3D()
  function border(at,yaw,width,length){
    const count=round(length/4.3),step=(length-2)/count
    const c=cos(yaw),s=sin(yaw)
    function box(u,v,h,l,w,d,col){
      o.position.set(at.x+c*u-s*v,at.y+h,at.z+s*u+c*v)
      o.rotation.set(0,-yaw,0);o.scale.set(l,d,w)
      o.updateMatrix()
      keys.push([o.matrix.clone(),new T.Color(col).multiplyScalar(.83+.28*random())])
    }
    for(const sign of [-1,1]){
      const edge=sign*(width*.5+.14)
      const inlet=sign<0?2:count-3
      for(let j=0;j<count;j++){
        const u=(j+.5-count/2)*step
        // Leave the central driveway open. The rain grates sit lower
        // than the concrete curb and a little higher than the road.
        if(abs(u)<4)continue
        if(j!==inlet){
          box(u,edge,.071,step-.047,.37,.177,0x938c7e)
          box(u,edge,.164,step-.073,.29,.047,0xc3bdac)
        }else{
          box(u,edge,.019,step-.05,.54,.125,0x2d3231)
          for(let k=-8;k<=8;k++)box(u+k*step/18,edge,.092,.083,.47,.038,0x797b74)
          for(const end of [-1,1])box(u,edge+end*.242,.097,step-.065,.075,.072,0x7e7c70)
        }
      }
    }
  }
  function finish(parent){
    if(!keys.length)return
    const curbs=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.91}),keys.length)
    keys.forEach(([matrix,color],i)=>{curbs.setMatrixAt(i,matrix);curbs.setColorAt(i,color)})
    curbs.name='Yard / precast curbs and drain inlets'
    curbs.castShadow=curbs.receiveShadow=true
    curbs.computeBoundingSphere()
    parent.add(curbs)
  }
  return {surface,border,finish}
}

// Appended to the desktop terrain shader. The whole material blends out
// as the projected footprint grows. No new sampler on the terrain pass.
export const yardSurface=`
   // The orthophoto and the 3-D site are from different days. Retain
   // broad changes in aggregate colour, never the old vehicles or the
   // stripes of shadow under pipe runs. One texel at level 5.75 spans about 11 m.
   if(engineering>0.&&footprint<5.2){
     float lot=engineering*(1.-smoothstep(1.6,5.2,footprint));
     float broad=dot(textureLod(pad,apronUV,5.75).rgb,luma);
     float fill=clamp(broad-.36,-.17,.24)*(1.-ghost*.78);
     vec3 yard=vec3(1.018,.951,.832)*gravel*(1.+1.02*fill+.127*drying+.092*basin.g+.082*drift.b);
     // Banded roller passes on the south side of the trench wear away
     // where a later campaign mixed the aggregate. Keep their ends soft.
     vec2 trench=mat2(.809017,.587785,-.587785,.809017)*p;
     float apronWidth=1.-smoothstep(10.,27.,abs(trench.x)+drift.x*4.);
     float plumeWear=apronWidth*(1.-smoothstep(46.,86.,abs(trench.y)+drift.z*7.));
     float soot=clamp(.5+.42*drift.b+.59*a.b+.36*wind,0.,1.);
     yard*=vec3(1.,.983,.948)*(1.-plumeWear*(.15+.36*soot));
     float ramp=clamp((abs(trench.y)-45.)/13.,0.,1.);
     float furrow=abs(fract((trench.x+ramp*.8+.23*a.g+.11*c.x)/2.73)-.5);
     yard*=1.-.24*closeDetail*plumeWear*ramp*(1.-smoothstep(.01,.13,furrow));
     yard*=1.-smoothstep(-156.,-121.,line.x)*(.19*road+.14*(1.-smoothstep(.13,.67,track+.12*d.x)));
     // Same axes as the pipe racks and tank beds in site.js. Build up
     // weathering along joints, raised shoulders and the drained edge.
     vec2 bedPos=line-vec2(-215.,5.5);
     vec2 sideDist=abs(bedPos)-vec2(47.6,32.5);
     float edge=max(sideDist.x,sideDist.y);
     float aa=max(.066,.68*footprint);
     float bed=1.-smoothstep(-aa,aa,edge+.057*c.b);
     vec2 saw=abs(fract((bedPos+1.8)/5.8)-.5)*5.8;
     float groove=(1.-smoothstep(.0,aa+.11,min(saw.x,saw.y)))*min(1.,.14/aa);
     float apron=1.-smoothstep(.34,3.1,abs(edge-.62)+.37*fleck);
     float drain=(1.-smoothstep(.0,.35+aa,abs(edge-.39)))*min(1.,.43/aa);
     vec3 slab=vec3(.269,.259,.238)*(1.+.16*drift.g+.05*drying-.36*groove);
     yard=mix(yard,slab,bed);
     yard*=1.-.24*apron-.34*drain;
     // The west perimeter road turns east towards the parking bays.
     // Follow the same swept path with two wheel tracks. A thin
     // layer of light gravel covers the older, more compacted surface.
     vec2 turn=p-vec2(-44.3,-110.87);
     float corner=length(turn)-9.4;
     float leg=-turn.x-9.4+.079*turn.y;
     float route=turn.y>0.?leg:turn.x<0.?corner:-turn.y-9.4-.143*turn.x;
     float arc=(1.-smoothstep(-76.,-55.,p.y))*(1.-smoothstep(-19.,-9.,p.x));
     // Beyond the hardstand the next access road sweeps south-west
     // around the pumps. Follow the curved road rather than the photo.
     vec2 sweep=line-vec2(-169.,42.);
     float bay=sweep.x<0.?sweep.y-18.3:sweep.y>0.?length(sweep)-18.3:sweep.x-18.3;
     float spur=smoothstep(22.,38.,line.y)*smoothstep(-247.,-211.,line.x);
     if(spur>arc)route=bay;
     float wear=max(arc,spur)*closeDetail*clamp(.86+.62*drift.r+.40*fleck,.18,1.);
     float wheel=abs(abs(route+.29*drift.z+.08*wind+.16*a.z)-1.07);
     float tyres=1.-smoothstep(.13,aa+.39,wheel);
     float rolled=1.-smoothstep(2.2,3.85,abs(route)+.39*a.b+.08*d.b);
     float gritEdge=1.-smoothstep(.09,.69,abs(abs(route)-2.83+.37*drift.g));
     yard*=1.-wear*(.19*rolled+.25*tyres-.16*gritEdge);
     // Heavy turns polish a second, slightly wider track coming out of
     // the service gate. Fine traces disappear below a pixel.
     float wide=abs(abs(route-.79-.48*drift.b)-1.21);
     yard*=1.-wear*.17*(1.-smoothstep(.13,aa+.58,wide));
     float tracing=.021*gritEdge-.012*tyres;
     bump+=lot*(wear*tracing-.025*drain-.014*bed*groove);
     // Compaction and grime around the pump and warehouse foundations.
     vec2 yardDist=abs(p-vec2(6.,-116.))-vec2(12.3,9.6);
     float dirt=max(yardDist.x,yardDist.y);
     vec2 spill=abs(line-vec2(-240.,49.1))-vec2(9.7,4.1);
     float padEdge=max(spill.x,spill.y);
     dirt=min(dirt,padEdge);
     float smudge=1.-smoothstep(.32,5.4,dirt+1.9*drift.r+.85*wind);
     yard*=1.-.42*smudge;
     float footing=1.-smoothstep(-aa,aa,padEdge-.9);
     yard=mix(yard,slab*.75,footing);
     soil=mix(soil,yard,lot);
   }
   // Reconnect the road across the graded strip. The faint carriageway
   // in the 2022 near-field survey follows a bend, then a straight
   // tangent along the tank farm. A yard road crosses it at the gate.
   if(p.x> -98.&&p.x<258.&&p.y< -72.&&p.y> -157.&&footprint<4.){
     float east=min(p.x,91.)-9.;
     float center=-146.+.00162*east*east+.266*max(0.,p.x-91.)+.022*max(0.,p.x-107.);
     float side=abs(p.y-center);
     float along=smoothstep(-98.,-73.,p.x)*(1.-smoothstep(198.,258.,p.x));
     float edge=side+.086*c.b+.065*fleck+.083*a.b;
     float aa=max(.054,footprint*.68);
     float gutter=1.-smoothstep(4.18,6.46,edge+.49*drift.r);
     float seal=1.-smoothstep(4.01-aa,4.19+aa,edge);
     float strength=along*(1.-smoothstep(.9,4.,footprint))*gutter;
     float tyres=1.-smoothstep(.08,.58+aa,abs(abs(side-1.91)-1.06+.12*b.r));
     float markings=1.-smoothstep(.0,.116+aa,min(abs(side-3.68),side));
     markings*=min(1.,.117/aa)*clamp(.51+wind+.74*b.g,.0,.91);
     float grime=1.-.215*tyres+.14*a.b+.10*wind+.18*fleck;
     vec3 asphalt=vec3(.142,.137,.132)*grime+vec3(.24,.207,.14)*markings;
     vec3 gravelBed=vec3(.90,.84,.74)*gravel;
     soil=mix(soil,mix(gravelBed,asphalt,seal),strength);
     bump=mix(bump,.007*b.r-.017*tyres-.038*(1.-seal),strength);
     micro=mix(micro,1.+.179*fleck,strength);
   }
`

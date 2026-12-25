// Composite the same 3D density field when viewed from above. A downward
// ray traverses the top of the bank first. Its representative depth keeps the
// air behind a nearby ship and in front of the coast, including transparent sea.
export function makeOverflight(T,scene,box,vertexShader,irradiance){
  const planes=new T.Vector2()
  const mat=new T.ShaderMaterial({
    uniforms:{radianceAir:{value:irradiance},planes:{value:planes}},
    side:T.BackSide,transparent:true,depthTest:true,depthWrite:false,
    vertexShader,
    fragmentShader:`
      varying vec3 rayDir;
      varying vec4 projected;
      uniform sampler2D radianceAir;
      uniform vec2 planes;
      void main(){
        vec3 d=normalize(rayDir);
        if(d.y>-.009)discard;
        vec2 uv=.5*projected.xy/projected.w+.5;
        vec2 px=vec2(.51)/vec2(textureSize(radianceAir,0));
        vec2 dx=vec2(px.x,-px.y);
        vec4 a=texture2D(radianceAir,uv)*.4+.15*(
          texture2D(radianceAir,uv+px)+texture2D(radianceAir,uv-px)+
          texture2D(radianceAir,uv+dx)+texture2D(radianceAir,uv-dx));
        if(a.a<.006)discard;
        float path=max(0.,(cameraPosition.y-1800.)/-d.y);
        float z=max(265.,path*abs((mat3(viewMatrix)*d).z));
        gl_FragDepth=planes.y*(1.-planes.x/z)/(planes.y-planes.x);
        vec3 surface=(vec3(.18,.246,.319)*a.z+vec3(.156,.192,.214)*a.x+
                      vec3(1.16,1.102,.996)*a.y)/max(.01,a.z);
        float thin=exp(-path*.000036);
        vec3 haze=mix(vec3(.362,.485,.61),surface,thin);
        float opacity=a.a*smoothstep(865.,1575.,cameraPosition.y)*thin;
        gl_FragColor=vec4(haze,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const cover=new T.Mesh(box,mat)
  cover.name='Gulf cumulus from above'
  cover.visible=false
  cover.renderOrder=2
  cover.frustumCulled=false
  scene.add(cover)
  // The orbital sky has its own layer. Do not leak the cached down-looking
  // image into active feeds when the last ground frame was above cloud.
  return cam=>{
    cover.visible=!!cam&&cam.position.y>865
    if(cam)planes.set(cam.near,cam.far)
    return cover.visible
  }
}

// Keep the scanned fittings, pre-baked frost, RMA maps and shadow pass intact.
// The hull UVs run skirt to nose, one turn across U. Forming lines stay in
// object space while the reflected sun, sky and horizon stay in world space.
const forming = /* glsl */ `
  float course = vMapUv.y * steelCourses;
  float pixel = max(fwidth(course), .0001);
  float seamY = fract(course + .5) - .5;
  float reach = .024 + .54 * pixel;
  float joint = (1. - smoothstep(.0, reach, abs(seamY)))
              * min(1., .077 / reach) * (1. - smoothstep(.36, .95, pixel));
  float lip = (1. - smoothstep(.0, reach, abs(seamY - .042)))
            * min(1., .047 / reach) * (1. - smoothstep(.18, .7, pixel));
  // Average the narrow grooves once they fall below the sampling frequency.
  float cut = sin(course * 6.2831853 * 93. + sin(vMapUv.x * 37.6991) * .7)
            * (1. - smoothstep(.0015, .0052, pixel));
  float temper = sin(course * 6.2831853) * (1. - smoothstep(.2, .8, pixel));
  float polish = smoothstep(.51, .86, metalnessFactor);
  if (steelCourses > 35. && condition.x > .001) {
    // Liquid level and welds in barrel coordinates, pale granular rime on
    // the tank wall. Never advect these patches with the detached vapour.
    float a = vMapUv.x * 6.283185;
    float runs = .41 * sin(a * 13. + .9 * sin(a * 7.) + course * .04)
               + .215 * sin(a * 43. + course * .35) + .15 * sin(a * 87.);
    float grainLevel = roughnessFactor - .229;
    float y = vMapUv.y + .052 * grainLevel + .026 * runs;
    float lower = smoothstep(.074, .146, y) * (1. - smoothstep(.46, .49, y));
    float upper = smoothstep(.552, .59, y) * (1. - smoothstep(.891, .937, y));
    float frost = saturate((.58 * lower + .91 * upper) * (.89 + .4 * runs + 1.8 * grainLevel)) * condition.x;
    metalnessFactor *= 1. - .98 * frost;
    roughnessFactor = mix(roughnessFactor, .79, frost);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.862, .913, .975) * (1. - .11 * joint), frost);
    polish *= 1. - frost;
  }
  if (condition.w > .01) {
    float oxides = saturate(.24 + .66 * roughnessFactor - .19 * temper + .46 * joint);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.82,.72,.623), condition.w * oxides);
    roughnessFactor += .053 * oxides * condition.w;
  }
  diffuseColor.rgb *= mix(vec3(1.), vec3(1.04, .916, .787), joint);
  diffuseColor.rgb *= 1. + polish * (.038 * temper + .052 * cut - .33 * joint + .15 * lip);
  roughnessFactor = clamp(roughnessFactor + .116 * joint - .046 * lip
                         + .019 * cut + .023 * temper, .135, .85);
`

// Extend the finite launch-site probe with broad, vertically stretched
// reflections. The narrow lobes break up on the rolled normals and disappear
// under frost. Add to the incident radiance, before Three's Fresnel and BRDF.
const reflections = /* glsl */ `
  #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular) && NUM_DIR_LIGHTS > 0
    vec3 rollN = normalize(mix(nonPerturbedNormal, normal, .68));
    vec3 raySteel = inverseTransformDirection(reflect(-geometryViewDir, rollN), viewMatrix);
    vec3 sunSteel = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
    vec2 az = raySteel.xz * inversesqrt(max(.012, dot(raySteel.xz, raySteel.xz)));
    vec2 solar = sunSteel.xz * inversesqrt(max(.012, dot(sunSteel.xz, sunSteel.xz)));
    float along = dot(az, solar);
    float across = dot(az, vec2(-solar.y, solar.x));
    float horizon = exp2(-4.2 * raySteel.y * raySteel.y);
    float widthSteel = max(.0, material.roughness - .19);
    float gloss = (1. - smoothstep(.23, .55, material.roughness)) * polish;
    float limb = 1. - saturate(dot(nonPerturbedNormal, geometryViewDir));
    // Skylight through a gap in the cloud deck and its softer opposite bank.
    float cold = saturate(-.937 * across - .349 * along);
    float bank = saturate(.996 * across + .089 * along);
    float fade = 1. / (1. + 9. * widthSteel);
    float shaft = pow(cold, 92. * fade) * fade;
    float silver = pow(bank, 34. * fade) * fade;
    vec3 skySteel = vec3(.61, .74, .92) * (.41 * pow(cold, 8.) + 1.02 * shaft)
                  + vec3(.92, .956, 1.) * (.35 * pow(bank, 6.) + 1.36 * silver);
    vec3 sunTint = directionalLights[0].color;
    sunTint /= max(max(sunTint.r, sunTint.g), max(.01, sunTint.b));
    vec3 gilding = sunTint * (1.32 * pow(saturate(along), 7.)
                              + 4.7 * pow(saturate(along), 47. * fade) * fade);
    float specLevel = 1. - .54 * joint + .49 * lip + .036 * cut;
    radiance *= mix(1., .57 + .23 * smoothstep(-.17, .5, raySteel.y), gloss);
    if (condition.y > .5) {
      // Hide the finite pad probe. Reflect sky above the geometric limb,
      // and wide blue Earth light below it. Retain the narrow solar line.
      float edge = 1. - condition.y - raySteel.y;
      float earth = smoothstep(-.15, .15, edge);
      float rim = exp(-abs(edge) * 18.);
      float glint = pow(saturate(dot(raySteel, sunSteel)), 54. * fade);
      vec3 bounce = vec3(.24,.44,.77) * earth + vec3(.27,.64,.97) * rim;
      radiance *= .06;
      radiance += specLevel * gloss * (.125 + .875 * condition.z) *
        (.57 * bounce + sunTint * (glint * fade * 2.5 + .59 * shaft * horizon));
      skySteel *= .075;
      gilding *= .29;
    }
    // On return the heated barrel scatters broad reflections. Preserve
    // the sharp reflection at the solar angle and the direct-light term.
    float returned = condition.w * (1. - step(.5, condition.y));
    radiance *= 1. - .36 * returned * gloss;
    skySteel *= 1. - .77 * returned;
    gilding *= mix(1., .58 + .35 * pow(saturate(along), 18.), returned);
    radiance += envMapIntensity * specLevel *
      ((skySteel + gilding) * (.19 + .81 * horizon) * gloss
      + vec3(.32, .57, .93) * (.088 + .67 * limb * limb) * polish);
  #endif
`

function rolled(material, courses, condition) {
  material.normalScale.set(1.12, 1.36)
  material.roughness *= .91
  material.onBeforeCompile = shader => {
    shader.uniforms.steelCourses = {value: courses}
    shader.uniforms.condition = condition
    shader.fragmentShader = 'uniform float steelCourses; uniform vec4 condition;\n' + shader.fragmentShader
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + forming)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + reflections)
  }
  material.customProgramCacheKey = () => 'desktop-rolled-steel'
  material.needsUpdate = true
}

function ceramic(material) {
  // Preserve the existing per-tile firing variations and lifted bevels.
  const base = material.onBeforeCompile
  material.color.setRGB(.43, .48, .55)
  material.normalScale.setScalar(1.27)
  material.roughness = 1.08
  material.onBeforeCompile = function(shader, renderer) {
    base.call(this, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
      #include <aomap_fragment>
      float skyEdge = 1. - saturate(dot(normal, geometryViewDir));
      float tileBevel = 1. - saturate(dot(nonPerturbedNormal, normal));
      reflectedLight.indirectSpecular += vec3(.22, .38, .62)
        * (.22 * pow(skyEdge, 4.) + .46 * tileBevel);
    `)
  }
  material.customProgramCacheKey = () => 'desktop-ceramic'
  material.needsUpdate = true
}

export function enhanceSteel(T, rocket, ship, booster) {
  const condition = {value:new T.Vector4(0,0,1,0)}
  const skins = new Map([
    [booster.getObjectByName('Pressure vessel').material, 37],
    [ship.getObjectByName('S43 · ogive & barrel').material, 52.1 / 1.829]
  ])
  const seen = new Set()
  rocket.traverse(node => {
    if (!node.isMesh) return
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!(m instanceof T.MeshStandardMaterial) || seen.has(m)) continue
      seen.add(m)
      if (skins.has(m)) rolled(m, skins.get(m), condition)
      else if (m.name === 'Tessellated black ceramic' || m.name === 'Flap thermal blanket') ceramic(m)
      else if (m.name === 'Flanges' || m.name === 'Rolled plate' ||
               m.name === 'Block 3 • stainless steel & nickel' || m.name.startsWith('Grid vanes ')) {
        m.roughness *= .81
        m.metalness = Math.min(.9, m.metalness + .085)
      }
    }
  })
  return (stage, s, remote, day)=>{
    const h = Math.max(0, s.h || 0)
    const ice = stage===0?1:stage===1||stage===2?Math.exp(-h/4030):0
    const limb = remote?Math.sqrt(1-(6371000/(6371000+h))**2):0
    const fired = stage===4?.84:stage===6?Math.min(1,Math.max(0,(86000-h)/42000)):stage>6?1:0
    condition.value.set(ice, remote?1+limb:0, day, fired)
  }
}

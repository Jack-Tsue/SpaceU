// Display pixels and GPU time are independent of the fixed 120 Hz flight simulation.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const budgets={
  high:     {pixels:12_500_000,clouds:786432,shadow:6144,anisotropy:16,probe:512,sky:256},
  balanced: {pixels:7_500_000,clouds:460800,shadow:4096,anisotropy:8,probe:384,sky:192},
  low:      {pixels:3_600_000,clouds:204800,shadow:2560,anisotropy:4,probe:256,sky:128}
}
export function tune(host={},software=false){
  const mode=['quality','performance'].includes(host.mode)?host.mode:'auto'
  const tier=['low','balanced','high'].includes(host.gpuTier)?host.gpuTier:'balanced'
  const stressed=(host.lowPower===true&&mode==='auto')||['critical','serious'].includes(host.thermal)
  const profile=software||stressed||mode==='performance'?'low':mode==='quality'?'high':tier
  const hz=clamp(Number(host.refreshHz)||60,30,240)
  const target=software||host.lowPower===true?30:stressed?Math.min(45,hz):
      mode==='performance'?Math.min(hz,120):Math.min(hz,60)
  const limits=budgets[profile]
  return {...limits,profile,mode,target,
    // Near 4K on Retina, allocate bandwidth for lighting and the compositor
    // before adding samples above physical resolution.
    extraPixels:host.platform==='mac'?8_500_000:Infinity,
    pixels:software?1_440_000:mode==='quality'&&profile==='high'?14_750_000:limits.pixels,
    supersample:profile==='low'?1:mode==='quality'?1.45:profile==='high'?1.25:1.1}
}
export function pixelRatio(policy,w,h,ratio,limit,scale=1){
  const native=clamp(ratio||1,1,3)
  const quality=policy.mode==='quality'&&policy.profile==='high'
  const pixels=Math.max(1,w)*Math.max(1,h)
  let boost=quality?1.125:1
  if(quality&&native>=2&&Number.isFinite(policy.extraPixels)){
    const headroom=Math.sqrt(policy.extraPixels/pixels)/native
    boost=clamp(Math.floor(headroom*16)/16,1,boost)
  }
  const wanted=Math.max(native*boost,policy.supersample)
  return Math.min(wanted,Math.sqrt(policy.pixels/(Math.max(1,w)*Math.max(1,h))),limit/Math.max(1,w,h))*scale
}
export function createVisuals(win){
  const dataset=win.document.documentElement.dataset
  let host=win.__SPACEU_HOST__||{},maxTexture=4096,maxSide=4096,maxAniso=4,software=false
  let settings=tune(host),scale=1,excess=0,spare=0,warmup=.7,fastCadence=0,debt=0
  let sampleTime=0,samples=0,nativeScale=1
  let sun,redraw,renderer,lastWidth=0,filtered=[]
  function configure(){
    settings=tune(host,software)
    scale=1;excess=spare=fastCadence=debt=sampleTime=samples=0;warmup=.7
    dataset.spaceuMode=settings.mode
    dataset.spaceuProfile=settings.profile
    if(!sun)return
    const size=Math.min(settings.shadow,maxTexture)
    if(size!==lastWidth){
      // Three only allocates the shadow framebuffer lazily. Replacing its size
      // also requires retiring the cached depth map for stationary cameras.
      sun.shadow.map?.dispose()
      sun.shadow.map=null
      sun.shadow.mapSize.set(size,Math.floor(size*.625))
      sun.shadow.needsUpdate=true
      renderer.shadowMap.needsUpdate=true
      lastWidth=size
    }
    for(const texture of filtered){
      const target=Math.min(maxAniso,settings.anisotropy)
      if(texture.anisotropy!==target){texture.anisotropy=target;texture.needsUpdate=true}
    }
    redraw()
  }
  const api={
    frames:0,
    get profile(){return settings.profile},
    get sky(){return Math.min(maxTexture,settings.sky)},
    get probe(){return Math.min(maxTexture,settings.probe)},
    get scale(){return scale},
    get anisotropy(){return Math.min(maxAniso,settings.anisotropy)},
    get cloudPixels(){return Math.round(settings.clouds*scale*scale)},
    bind(r){
      renderer=r
      const gl=r.getContext()
      maxTexture=r.capabilities.maxTextureSize||4096
      maxSide=Math.min(maxTexture,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS))
      maxAniso=r.capabilities.getMaxAnisotropy()||1
      const info=gl.getExtension('WEBGL_debug_renderer_info')
      software=!!info&&/swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
      configure()
    },
    attach(scene,light,change){
      sun=light;redraw=change
      const seen=new Set()
      scene.traverse(node=>{
        const mats=Array.isArray(node.material)?node.material:[node.material]
        for(const m of mats){
          for(const tex of [m?.map,m?.normalMap,m?.roughnessMap,m?.bumpMap,
              ...['aerial','pad','sat','iss'].map(k=>m?.uniforms?.[k]?.value)]){
            if(!tex?.isTexture||tex.isRenderTargetTexture||!tex.generateMipmaps||seen.has(tex))continue
            seen.add(tex);filtered.push(tex)
          }
        }
      })
      configure()
    },
    dpr(w,h){
      const density=win.devicePixelRatio||host.scale||1
      const full=pixelRatio(settings,w,h,density,maxSide)
      nativeScale=Math.min(1,density/full)
      return full*scale
    },
    // Keep the 3D scene supersampled. On Retina resolve it exactly once,
    // in the final linear-light pass, instead of asking the compositor to
    // shrink another large colour surface after tone mapping.
    output(w,h,ratio,hdr){
      const density=win.devicePixelRatio||host.scale||1
      this.sceneWidth=Math.max(1,Math.floor(w*ratio))
      this.sceneHeight=Math.max(1,Math.floor(h*ratio))
      const native=hdr&&host.platform==='mac'&&density>=2&&settings.mode==='quality'
      return native?Math.min(density,ratio):ratio
    },
    hud(w,h){return Math.min(win.devicePixelRatio||host.scale||1,3,Math.sqrt(15_000_000/Math.max(1,w*h)),maxSide/Math.max(w,h,1))},
    adapt(dt){
      if(!Number.isFinite(dt)||dt<=0||dt>.5||win.document.hidden)return false
      dt=Math.min(dt,.1)
      // A high-refresh display can still deliver 60 Hz animation callbacks.
      // Only budget for higher rates while the host actually schedules them.
      let target=settings.target
      if(target>60){
        fastCadence=clamp(fastCadence+(dt<1/Math.max(68,target*.81)?dt:-dt),0,.6)
        if(fastCadence<.3)target=60
      }
      if(warmup>0){warmup-=dt;return false}
      const budget=1/target
      excess=dt>budget*1.27?excess+dt:Math.max(0,excess-dt*.65)
      // A repeating 18–20 ms interval can miss 60 Hz without ever tripping
      // the severe-stall detector. Accumulate only persistent timing debt.
      const quality=settings.mode==='quality'&&target===60
      if(quality){
        // Once the oversampling margin is spent, require a larger sustained
        // shortfall for each further reduction. Retain the fast stall path.
        const tolerance=scale===1?1.036:1.085+Math.max(0,.95-scale)*.86
        debt=Math.max(0,debt+Math.min(dt,budget*1.8)-budget*tolerance)
        // A 13/19 ms pair fits two 60 Hz slots. Judge recovery in blocks
        // instead of penalising each late callback on a variable-rate panel.
        sampleTime+=dt
        if(++samples===30){
          spare=sampleTime<=samples*budget*1.016?spare+sampleTime:Math.max(0,spare-2*sampleTime)
          sampleTime=samples=0
        }
      }else spare=dt<=budget*1.055?spare+dt:Math.max(0,spare-dt*3)
      let next=excess>.82?Math.max(.55,scale-.09):debt>.136?Math.max(.55,scale-.055)
        :spare>4.5&&debt<.005?Math.min(1,scale+(quality?.060:.045)):scale
      if(quality&&next!==scale&&nativeScale>=.55&&nativeScale<.99&&Math.abs(next-nativeScale)<.012)next=nativeScale
      if(Math.abs(next-scale)<.001)return false
      scale=next;excess=spare=debt=sampleTime=samples=0;warmup=.45
      return true
    },
    schedule(callback,screen){
      const native=host.platform==='mac'&&settings.mode==='quality'&&settings.target===60&&
        (screen==='demo'||screen==='play'||screen==='replay')&&win.webkit?.messageHandlers?.displayTick
      const fallback=()=>win.requestAnimationFrame(stamp=>{
        api.nativeSample=null
        callback(stamp)
      })
      if(!native)return fallback()
      let waiting=true
      const deliver=ok=>{
        if(!waiting)return
        waiting=false
        win.clearTimeout(timer)
        if(!ok)return fallback()
        api.nativeSample=win.performance.now()
        callback(api.nativeSample)
      }
      const timer=win.setTimeout(()=>deliver(false),105)
      try{native.postMessage('flight').then(deliver,()=>deliver(false))}
      catch{deliver(false)}
    },
    painted(){
      // Display-link callbacks run outside requestAnimationFrame. Submit
      // outstanding GL work now, without waiting for the GPU to finish.
      if(this.nativeSample!=null)renderer.getContext().flush()
      if(!this.frames)dataset.spaceuDesktop='ready'
      this.frames++
    },
    async save(canvas,name,type='image/png'){
      const bridge=win.webkit?.messageHandlers?.saveImage
      if(!bridge)return false
      return await bridge.postMessage({name,data:canvas.toDataURL(type,.976)})
    }
  }
  configure()
  win.addEventListener('spaceu-host',event=>{host=event.detail||{};configure()})
  return api
}

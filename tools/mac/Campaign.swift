// Isolated verification only. Drive the same buttons, autopilot and rendering path
// as a player watching each demonstration. Never install in a persistent WebView.
enum Campaign {
    static let seed = #"""
    (() => {
      const row = unlocked => ({stats:{},date:'',chain:0,losses:0,
        stages:Array.from({length:8},()=>({tries:0,stars:unlocked?3:0,score:unlocked?99:0,
          checks:[false,false,false],err:null,date:''}))})
      localStorage.setItem('spaceu.career.1',JSON.stringify({version:1,level:0,lang:'zh',name:'',
        id:'PREVIEW',runs:[row(true),row(false),row(false)],badges:[],attempts:0,failures:0}))
      const schedule = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = callback => schedule(stamp=>{
        window.spaceuFrameTime = stamp
        window.spaceuDispatchTime = performance.now()
        return callback(stamp)
      })
    })()
    """#

    static let run = #"""
    (() => {
      const probe=window.spaceuProbe, visuals=window.spaceuVisuals
      const canvas=document.querySelector('#scene'), gl=canvas.getContext('webgl2')
      const state=()=>document.body.dataset.play, get=id=>document.getElementById('u-'+id)
      const view=probe.cameraIndex
      const rows=[], original=visuals.painted
      let current
      const fail=err=>{window.spaceuIssue='campaign: '+err.message}
      function start(n,label,restarts){
        const host=window.__SPACEU_HOST__
        probe.retries=restarts
        current={stage:n,label,view,restarts,completed:false,epoch:probe.visibilityEpoch,mode:host.mode,profile:visuals.profile,
          lowPower:host.lowPower,thermal:host.thermal,start:performance.now(),displayTicks:0,sizes:[],canvasSizes:[],times:[],starts:[],dispatchDelays:[],draws:[]}
      }
      visuals.painted=function(stage,angle,outcome){
        original.call(this)
        if(!current||state()!=='demo')return
        if(stage!==current.stage||angle!==view)fail(Error('stage or camera mismatch: '+current.stage))
        const host=window.__SPACEU_HOST__
        if(host.mode!==current.mode||host.lowPower!==current.lowPower||current.profile!==visuals.profile)
          fail(Error('mode or power changed: '+current.stage))
        if(outcome==='win'||outcome==='caught')current.completed=true
        const {sizes,canvasSizes,times,draws}=current
        const record=(list,w,h)=>{
          const last=list[list.length-1]
          if(!last||last[1]!==w||last[2]!==h)list.push([draws.length,w,h])
        }
        record(sizes,visuals.sceneWidth||canvas.width,visuals.sceneHeight||canvas.height)
        record(canvasSizes,canvas.width,canvas.height)
        if(visuals.nativeSample!=null)current.displayTicks++
        else current.dispatchDelays.push(window.spaceuDispatchTime-window.spaceuFrameTime)
        times.push(visuals.nativeSample??window.spaceuFrameTime)
        current.starts.push(visuals.nativeSample??window.spaceuDispatchTime)
        draws.push(performance.now())
      }
      function finish(){
        const a=current, h=window.__SPACEU_HOST__
        current=null
        if(!a.completed||!a.label||rows.some(r=>r.label===a.label))throw Error('incomplete flight '+a.stage)
        const t=a.times,d=a.draws,n=d.length-1
        if(n<50||!Number.isFinite(t[0])||t[n]-t[0]<7000)throw Error('short run '+a.stage)
        if(a.epoch!==probe.visibilityEpoch||document.hidden)throw Error('window hidden during stage '+a.stage)
        if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL stage '+a.stage)
        if(a.lowPower!==h.lowPower||a.mode!==h.mode||a.profile!==visuals.profile)throw Error('power or quality changed during stage '+a.stage)
        // Use the exported precision for both percentiles and thresholds.
        // Subtracting two clock samples can put a 25 ms gap just over 25.
        const round=x=>Math.round(x*100)/100
        const intervals=t.slice(1).map((v,i)=>round(v-t[i]))
        const sorted=intervals.slice().sort((a,b)=>a-b)
        const percentile=p=>sorted[Math.ceil(p*n)-1]
        const elapsed=t[n]-t[0], drawElapsed=d[n]-d[0]
        let slowest=Infinity
        for(let i=0;i<=n-60;i++)slowest=Math.min(slowest,60000/(t[i+60]-t[i]))
        // Keep callback dispatch and command submission separate. Neither
        // measures GPU completion or display scan-out.
        const {times,starts,dispatchDelays,draws,start,...info}=a
        const summary=series=>{
          series.sort((a,b)=>a-b)
          return {p50:round(series[Math.ceil(series.length*.50)-1]),p95:round(series[Math.ceil(series.length*.95)-1]),
            p99:round(series[Math.ceil(series.length*.99)-1]),longest:round(series[series.length-1])}
        }
        const dispatch=dispatchDelays.length?summary(dispatchDelays):null
        const submit=summary(draws.map((v,i)=>v-starts[i]))
        const result={...info,dispatch,submit,thermalEnd:h.thermal,frames:n+1,elapsed:round(elapsed),firstFrame:round(d[0]-start),
          initialDelays:d.slice(0,5).map((v,i)=>round(v-t[i])),
          fps:round(1000*n/elapsed),drawFPS:round(1000*n/drawElapsed),slowest60:round(slowest),
          p95:round(percentile(.95)),p99:round(percentile(.99)),longest:round(sorted[n-1]),
          over25:sorted.filter(v=>v>25).length,over50:sorted.filter(v=>v>50).length,
          intervals,drawIntervals:d.slice(1).map((v,i)=>round(v-d[i]))}
        rows.push(result)
      }
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
      async function click(id,screen){
        for(let i=0;i<120;i++){
          while(document.hidden)await wait(200)
          const button=get(id)
          if(state()===screen&&button?.dataset.screen===screen&&!document.hidden){
            button.click()
            if(id==='demo'){
              for(let turn=0;turn<view;turn++)window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyC',key:'c'}))
            }
            await wait(160)
            return
          }
          await wait(50)
        }
        throw Error('control '+id)
      }
      async function run(){
        if(state()==='home')await click('start','home')
        if(state()==='difficulty')await click('mode0','difficulty')
        for(let i=1;i<=8;i++){
          probe.running=i
          const key='stage'+i
          await click(key,'map')
          const label=document.querySelector('#live').textContent
          // An occluded WKWebView stops scheduling animation frames.
          // Never splice samples. Restart only an interrupted demo, from
          // its first frame, and make the number of restarts explicit.
          for(let restarts=0;;restarts++){
            while(document.hidden)await wait(200)
            start(i,label,restarts)
            await click('demo','brief')
            if(state()!=='demo'||document.querySelector('#live').textContent!==label)throw Error('wrong demo '+i)
            while(state()==='demo'&&current.epoch===probe.visibilityEpoch&&!document.hidden)await wait(120)
            if(current.epoch!==probe.visibilityEpoch||document.hidden){
              current=null
              while(document.hidden)await wait(200)
              if(state()==='demo')await click('back','demo')
              if(state()!=='brief')throw Error('unable to restart stage '+i)
              continue
            }
            if(state()!=='brief')throw Error('interrupted stage '+i)
            finish()
            break
          }
          if(i<8)await click('back','brief')
        }
        visuals.painted=original
        probe.campaign=rows
      }
      run().catch(fail)
    })()
    """#
}

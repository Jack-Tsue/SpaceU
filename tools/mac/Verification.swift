import AppKit
import WebKit

func fail(_ reason: String) -> Never {
    FileHandle.standardError.write(Data("SpaceU verification failed: \(reason)\n".utf8))
    exit(2)
}

// Only installed in a test window. Sample the GPU canvas before the browser discards it.
// The HUD is cleared directly after the game renders its WebGL frame.
@MainActor final class Verification: NSObject, WKNavigationDelegate {
    static let probe = """
    (() => {
      const scene = document.querySelector('#scene'), hud = document.querySelector('#overlay').getContext('2d')
      const probe = window.spaceuProbe = {drawn:false,visibilityEpoch:0}
      document.addEventListener('visibilitychange',()=>probe.visibilityEpoch++)
      async function testImages() {
        const sample = document.createElement('canvas')
        sample.width=sample.height=8
        sample.getContext('2d').fillRect(0,0,8,8)
        const save = (name,data) => window.webkit.messageHandlers.saveImage.postMessage({name,data})
        const png=sample.toDataURL('image/png'), jpg=sample.toDataURL('image/jpeg')
        const rejected = p=>p.then(()=>false,()=>true)
        if (await save('SpaceU-Diploma-1-zh.png',png)!==false ||
            await save('SpaceU-Starbase-1-V3-123.jpg',jpg)!==false ||
            !await rejected(save('SpaceU-../bad.png',png)) ||
            !await rejected(save('SpaceU-bad.png','data:image/png;base64,AAAA'))) throw Error()
        probe.images=true
      }
      testImages().catch(()=>window.spaceuIssue='image bridge validation')
      const clear = hud.clearRect
      hud.clearRect = function(...args) {
        if (scene.width > 100) {
          const gl = scene.getContext('webgl2')
          if (gl && !gl.isContextLost() && gl.drawingBufferWidth > 100 && gl.drawingBufferHeight > 100) {
            const c = document.createElement('canvas')
            c.width=48; c.height=32
            const ctx=c.getContext('2d')
            ctx.drawImage(scene,0,0,c.width,c.height)
            const data=ctx.getImageData(0,0,c.width,c.height).data
            let min=765,max=0
            for(let i=0;i<data.length;i+=4){
              const v=data[i]+data[i+1]+data[i+2]
              min=Math.min(min,v);max=Math.max(max,v)
            }
            if(max-min>30) { probe.drawn=true; hud.clearRect=clear }
          }
        }
        return clear.apply(this,args)
      }
    })()
    """
    private static let inspect = """
    (() => {
      const d=document.documentElement.dataset, scene=document.querySelector('#scene')
      const v=window.spaceuVisuals, h=window.__SPACEU_HOST__
      return {ready:d.spaceuDesktop==='ready', webgl:spaceuProbe.drawn, mode:d.spaceuMode||'',
        profile:d.spaceuProfile||'', camera:d.spaceuCamera||'', screen:document.body.dataset.play, frames:v?.frames||0,
        renderScale:v?.scale||0, width:scene.width, height:scene.height, host:h,
        bridge:typeof window.webkit.messageHandlers.saveImage?.postMessage==='function', images:!!spaceuProbe.images,
        isolated:typeof window.require==='undefined' && typeof window.process==='undefined',
        visible:!document.hidden, epoch:spaceuProbe.visibilityEpoch, problem:window.spaceuIssue||'', now:performance.now(),
        prepareMs:v?.prepareMs||0, running:spaceuProbe.running||0, retries:spaceuProbe.retries||0,
        campaign:spaceuProbe.campaign||null}
    })()
    """
    private let view: WKWebView
    private let change: (String) -> Void
    private let benchmark = CommandLine.arguments.contains("--benchmark")
    private let campaign = CommandLine.arguments.contains("--campaign")
    private var measuring = false
    private var progress = ""
    private var capture: URL?
    private var modes = ["auto","quality","performance","auto"]
    private var stage = 0
    private var profiles: [String: String] = [:]
    private var previousFrames = -1
    private let marker = "spaceu-check-" + UUID().uuidString
    private let comparison: WKWebView
    private var storageVerified = false
    private var beginning: (time: Double, frames: Int, epoch: Int)?
    private var report: [String: Any] = [:]
    private var last = "initialization"

    init(view: WKWebView, store: WKWebsiteDataStore, change: @escaping (String) -> Void) {
        self.view = view
        self.change = change
        guard store.isPersistent, store.identifier != nil, store.identifier != WKWebsiteDataStore.default().identifier,
              !view.configuration.websiteDataStore.isPersistent else { fail("invalid storage configuration") }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = store
        config.setURLSchemeHandler(StoragePage(), forURLScheme: "spaceu")
        comparison = WKWebView(frame: .zero, configuration: config)
        super.init()
        comparison.navigationDelegate = self
        let args = CommandLine.arguments
        let cameraFlags = ["--alternate","--third"].filter { args.contains($0) }
        guard !campaign || benchmark, cameraFlags.count <= 1, cameraFlags.isEmpty || campaign else {
            fail("choose at most one of --alternate or --third with --benchmark --campaign")
        }
        let overrides = ["quality","performance"].filter { args.contains("--" + $0) }
        guard overrides.count <= 1, overrides.isEmpty || benchmark else { fail("choose one --benchmark graphics mode") }
        modes += overrides
        if let i = args.firstIndex(of: "--capture") {
            guard i+1 < args.count, args[i+1].hasPrefix("/"), args[i+1].lowercased().hasSuffix(".png") else {
                fail("--capture requires an absolute PNG path")
            }
            capture = URL(fileURLWithPath: args[i+1])
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + (campaign ? 420 : 90)) { [weak self] in
            fail("timeout during " + (self?.last ?? "verification"))
        }
    }

    func start() {
        // The control view uses the same origin as the game, but no game code or real save keys.
        view.evaluateJavaScript("localStorage.setItem('\(marker)','ok'); localStorage.getItem('\(marker)')") { [self] value,_ in
            guard value as? String == "ok" else { fail("game storage unavailable") }
            comparison.load(URLRequest(url: home))
        }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.evaluateJavaScript("localStorage.getItem('\(marker)')===null") { [self] value,_ in
            guard value as? Bool == true else { fail("shared save storage") }
            storageVerified = true
            view.evaluateJavaScript("localStorage.removeItem('\(marker)')")
            poll()
        }
    }

    private func poll() {
        view.evaluateJavaScript(Self.inspect) { [self] value, error in
            guard error == nil, let result = value as? [String: Any] else { fail("JavaScript probe") }
            check(result)
        }
    }

    private func again() {
        DispatchQueue.main.asyncAfter(deadline: .now()+0.16) { [weak self] in self?.poll() }
    }
    private func check(_ r: [String: Any]) {
        let screen = r["screen"] as? String ?? "loading"
        if let problem = r["problem"] as? String, !problem.isEmpty { fail(problem) }
        guard r["bridge"] as? Bool == true, r["isolated"] as? Bool == true,
              let host = r["host"] as? [String: Any], host["platform"] as? String == "mac" else { fail("host isolation") }
        last = "\(screen) / first draw \(r["ready"] as? Bool == true), images \(r["images"] as? Bool == true), visible \(r["visible"] as? Bool == true)"
        guard r["ready"] as? Bool == true, r["images"] as? Bool == true else { again(); return }
        last = "\(screen) / WebGL first frame"
        guard r["webgl"] as? Bool == true, let frames = r["frames"] as? Int, frames > 0 else {
            view.evaluateJavaScript("window.dispatchEvent(new Event('resize'))")
            again()
            return
        }
        guard let mode = r["mode"] as? String, let profile = r["profile"] as? String,
              ["high","balanced","low"].contains(profile) else { fail("unknown profile") }
        guard let camera = r["camera"] as? String, ["direct","hdr"].contains(camera) else { fail("unknown camera path") }
        if stage < modes.count {
            last = "graphics mode \(modes[stage])"
            guard mode == modes[stage], mode == host["mode"] as? String, frames != previousFrames else { again(); return }
            profiles[mode] = profile
            stage += 1
            previousFrames = frames
            if stage < modes.count { change(modes[stage]); again(); return }
            if host["lowPower"] as? Bool == false, host["thermal"] as? String == "nominal",
               profiles["quality"] == profiles["performance"] { fail("graphics modes did not change the active profile") }
        }
        report = r
        report["modes"] = profiles
        report["storageIsolated"] = storageVerified
        report["fullscreen"] = view.window?.styleMask.contains(.fullScreen) == true
        if benchmark && CommandLine.arguments.contains("--fullscreen") && report["fullscreen"] as? Bool != true {
            if measuring { fail("left full screen during benchmark") }
            last = "waiting for full screen"
            again()
            return
        }
        if benchmark && campaign {
            let visible = (r["visible"] as? Bool == true) ? "visible" : "hidden"
            last = "campaign stage \(r["running"] as? Int ?? 0), \(visible), restarts \(r["retries"] as? Int ?? 0)"
            if last != progress {
                progress = last
                FileHandle.standardError.write(Data((last + "\n").utf8))
            }
            if !measuring {
                measuring = true
                let args = CommandLine.arguments
                let cameraIndex = args.contains("--third") ? 2 : args.contains("--alternate") ? 1 : 0
                view.evaluateJavaScript("window.spaceuProbe.cameraIndex=\(cameraIndex);\n" + Campaign.run) { _,error in
                    if error != nil { fail("unable to run campaign") }
                }
            }
            guard let rows = r["campaign"] as? [[String: Any]], rows.count == 8 else {
                DispatchQueue.main.asyncAfter(deadline: .now()+0.75) { [weak self] in self?.poll() }
                return
            }
        } else if benchmark {
            last = "first launch / \(screen)"
            if screen != "demo" {
                guard beginning == nil else { fail("demo ended early") }
                let actions = ["home":"start","difficulty":"mode0","map":"stage1","brief":"demo"]
                if let action = actions[screen] {
                    view.evaluateJavaScript("document.getElementById('u-\(action)')?.click()")
                }
                again()
                return
            }
            // Occluded WebKit windows suspend animation callbacks. Discard the
            // entire interrupted interval, even when hiding between two polls.
            last = "five seconds of continuous visible flight"
            guard r["visible"] as? Bool == true else { beginning = nil; again(); return }
            guard let now = r["now"] as? Double, let epoch = r["epoch"] as? Int else { fail("missing timing data") }
            if beginning?.epoch != epoch { beginning = (now, frames, epoch) }
            let sample = beginning!, elapsed = now - sample.time
            if elapsed < 5000 { again(); return }
            let count = frames - sample.frames
            guard count > 0 else { fail("no demo frames") }
            report["demoFrames"] = count
            report["demoMilliseconds"] = Int(elapsed.rounded())
            report["fps"] = (Double(count)*100000/elapsed).rounded()/100
        }
        last = "game image"
        view.takeSnapshot(with: nil) { [self] image, _ in
            guard let image, let pixels = image.cgImage(forProposedRect: nil, context: nil, hints: nil),
                  pixels.width > 100, pixels.height > 100 else { fail("cannot capture WebKit view") }
            let bitmap = NSBitmapImageRep(cgImage: pixels)
            var lo = 3.0, hi = 0.0
            for y in stride(from: 0, to: pixels.height, by: max(1,pixels.height/30)) {
                for x in stride(from: 0, to: pixels.width, by: max(1,pixels.width/48)) {
                    if let c = bitmap.colorAt(x: x, y: y)?.usingColorSpace(.sRGB) {
                        let brightness = Double(c.redComponent + c.greenComponent + c.blueComponent)
                        lo = min(lo, brightness)
                        hi = max(hi, brightness)
                    }
                }
            }
            guard hi-lo > 0.15 else { fail("blank WebKit image") }
            if let capture {
                guard let data = bitmap.representation(using: .png, properties: [:]) else { fail("PNG encoding") }
                do { try data.write(to: capture, options: .atomic) }
                catch { fail("cannot save PNG") }
            }
            report["snapshot"] = [pixels.width,pixels.height]
            let json = try! JSONSerialization.data(withJSONObject: report, options: [.sortedKeys])
            FileHandle.standardOutput.write(json + Data("\n".utf8))
            exit(0)
        }
    }
}

@MainActor private final class StoragePage: NSObject, WKURLSchemeHandler {
    func webView(_ view: WKWebView, start task: WKURLSchemeTask) {
        guard task.request.url == home else { task.didFailWithError(URLError(.unsupportedURL)); return }
        let data = Data("<!doctype html><title>SpaceU</title>".utf8)
        task.didReceive(URLResponse(url: home, mimeType: "text/html", expectedContentLength: data.count, textEncodingName: "UTF-8"))
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ view: WKWebView, stop task: WKURLSchemeTask) {}
}

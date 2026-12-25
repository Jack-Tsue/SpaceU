import AppKit
import CryptoKit
import ImageIO
import Metal
import QuartzCore
import UniformTypeIdentifiers
import WebKit

let home = URL(string: "spaceu://game/index.html")!

// A single immutable origin keeps progress stable between app updates. No file:// access.
@MainActor final class OfflinePage: NSObject, WKURLSchemeHandler {
    let html: Data
    let response: HTTPURLResponse

    override init() {
        let bundle = Bundle.main
        guard let url = bundle.url(forResource: "index", withExtension: "html"),
              let data = try? Data(contentsOf: url),
              let hash = bundle.object(forInfoDictionaryKey: "SpaceUHTMLDigest") as? String,
              Data(SHA256.hash(data: data)).base64EncodedString() == hash,
              let scripts = bundle.object(forInfoDictionaryKey: "SpaceUScripts") as? String else {
            fail("Incomplete game resources")
        }
        html = data
        let policy = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; " +
                     "script-src \(scripts); style-src 'unsafe-inline'; img-src data: blob:; font-src data:; " +
                     "media-src data: blob:; connect-src data: blob:; worker-src blob:"
        response = HTTPURLResponse(url: home, statusCode: 200, httpVersion: nil, headerFields: [
            "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": policy,
            "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"
        ])!
    }
    func webView(_ view: WKWebView, start task: WKURLSchemeTask) {
        guard task.request.url == home, task.request.httpMethod == "GET" else {
            task.didFailWithError(URLError(.unsupportedURL))
            return
        }
        task.didReceive(response)
        task.didReceive(html)
        task.didFinish()
    }
    func webView(_ view: WKWebView, stop task: WKURLSchemeTask) {}
}

@MainActor final class ImageSaver: NSObject, WKScriptMessageHandlerWithReply {
    private let checking: Bool
    init(checking: Bool) { self.checking = checking }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler reply: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url == home,
              let window = message.webView?.window, window.attachedSheet == nil,
              let request = message.body as? [String: String], request.count == 2,
              let name = request["name"], let value = request["data"],
              name.range(of: #"^SpaceU-[A-Za-z0-9_-]{1,96}\.(png|jpe?g)\z"#, options: .regularExpression) != nil,
              value.utf8.count <= 48 * 1024 * 1024 else {
            reply(nil, "Invalid image request")
            return
        }
        let type: UTType = name.hasSuffix(".png") ? .png : .jpeg
        let prefix = type == .png ? "data:image/png;base64," : "data:image/jpeg;base64,"
        guard value.hasPrefix(prefix), let data = Data(base64Encoded: String(value.dropFirst(prefix.count))),
              let source = CGImageSourceCreateWithData(data as CFData, nil),
              CGImageSourceGetType(source) as String? == type.identifier, CGImageSourceGetCount(source) == 1,
              CGImageSourceGetStatus(source) == .statusComplete,
              let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
              let width = props[kCGImagePropertyPixelWidth] as? Int, let height = props[kCGImagePropertyPixelHeight] as? Int,
              (1...8192).contains(width), (1...8192).contains(height), width * height <= 34_000_000 else {
            reply(nil, "Unsupported image")
            return
        }
        // A test window exercises the same decoder but always cancels before opening a panel.
        guard !checking, window.isKeyWindow else { reply(false, nil); return }
        let panel = NSSavePanel()
        panel.allowedContentTypes = [type]
        panel.nameFieldStringValue = name
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url else { reply(false, nil); return }
            do {
                try data.write(to: url, options: .atomic)
                reply(true, nil)
            } catch { reply(nil, "Unable to save image") }
        }
    }
}

// Ask the window's current screen for a frame slot. Keep at most one
// outstanding reply and stop the link when the game stops requesting frames.
@MainActor final class FlightClock: NSObject, WKScriptMessageHandlerWithReply {
    private var link: CADisplayLink?
    private var pending: ((Any?, String?) -> Void)?
    private var misses = 0
    private var nextSlot: CFTimeInterval = 0

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler reply: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url == home,
              let view = message.webView, let window = view.window, window.isVisible,
              window.occlusionState.contains(.visible), window.isKeyWindow,
              message.body as? String == "flight", pending == nil,
              !ProcessInfo.processInfo.isLowPowerModeEnabled else {
            reply(false, nil)
            return
        }
        pending = reply
        if link == nil {
            let display = view.displayLink(target: self, selector: #selector(refresh(_:)))
            let highRefresh = (window.screen?.maximumFramesPerSecond ?? 60) >= 120
            let rate: Float = highRefresh ? 120 : 60
            display.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: rate, preferred: rate)
            display.add(to: .main, forMode: .common)
            link = display
        }
    }
    @objc private func refresh(_ display: CADisplayLink) {
        // On ProMotion panels keep a 60 Hz cadence, even when the OS
        // chooses a different period between display callbacks.
        let now = display.targetTimestamp
        guard now + 0.001 >= nextSlot else { return }
        guard let callback = pending else {
            misses += 1
            if misses >= 6 { stop() }
            return
        }
        nextSlot = max(nextSlot, now - 0.008) + 1.0/60.0
        pending = nil
        misses = 0
        callback(true, nil)
    }
    func stop() {
        link?.invalidate()
        link = nil
        nextSlot = 0
        misses = 0
        let callback = pending
        pending = nil
        callback?(false, nil)
    }
}

@MainActor final class Shell: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate {
    let checking = CommandLine.arguments.contains("--verify-shell") || CommandLine.arguments.contains("--benchmark")
    private let gpu = MTLCreateSystemDefaultDevice()
    private var window: NSWindow!
    private var view: WKWebView!
    private let quality = NSMenu()
    private let modes = ["auto", "quality", "performance"]
    private var mode = "auto"
    private var loaded = false
    private var lastProfile = ""
    private var verifier: Verification?
    private let flightClock = FlightClock()
    private let chinese = Locale.preferredLanguages.first?.hasPrefix("zh") == true

    private func profile() -> String {
        let screen = window.screen ?? NSScreen.main
        let hz = screen?.maximumFramesPerSecond ?? 60
        let info = ProcessInfo.processInfo
        let thermal: String
        switch info.thermalState {
        case .nominal: thermal = "nominal"
        case .fair: thermal = "fair"
        case .serious: thermal = "serious"
        case .critical: thermal = "critical"
        @unknown default: thermal = "fair"
        }
        let tier: String
        if let device = gpu {
            let memory = device.recommendedMaxWorkingSetSize / (1024 * 1024)
            if (device.supportsFamily(.apple7) && memory >= 5120) || memory >= 8192 { tier = "high" }
            else if memory >= 2048 { tier = "balanced" }
            else { tier = "low" }
        } else { tier = "low" }
        let values: [String: Any] = ["platform": "mac", "gpuTier": tier, "refreshHz": hz > 0 ? hz : 60,
            "scale": window.backingScaleFactor, "lowPower": info.isLowPowerModeEnabled,
            "thermal": thermal, "mode": mode]
        let json = try! JSONSerialization.data(withJSONObject: values, options: .sortedKeys)
        return String(decoding: json, as: UTF8.self)
    }

    @objc private func refresh() {
        guard loaded else { return }
        let value = profile()
        guard value != lastProfile else { return }
        lastProfile = value
        view.evaluateJavaScript("""
            window.__SPACEU_HOST__=Object.freeze(\(value));
            window.dispatchEvent(new CustomEvent('spaceu-host',{detail:window.__SPACEU_HOST__}));
            """)
    }

    @objc private func choose(_ item: NSMenuItem) { setMode(modes[item.tag]) }
    private func setMode(_ value: String) {
        mode = value
        if !checking { UserDefaults.standard.set(mode, forKey: "SpaceUQuality") }
        for item in quality.items { item.state = modes[item.tag] == mode ? .on : .off }
        refresh()
    }
    private func makeMenu() {
        let bar = NSMenu()
        func submenu(_ name: String, _ menu: NSMenu = NSMenu()) -> NSMenu {
            menu.title = name
            bar.addItem(withTitle: name, action: nil, keyEquivalent: "").submenu = menu
            return menu
        }
        let app = submenu("SpaceU")
        app.addItem(withTitle: chinese ? "关于 SpaceU" : "About SpaceU", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: chinese ? "隐藏 SpaceU" : "Hide SpaceU", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: chinese ? "退出 SpaceU" : "Quit SpaceU", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = submenu(chinese ? "编辑" : "Edit")
        for (cn, en, action, key) in [("剪切","Cut","cut:","x"),("复制","Copy","copy:","c"),
                                      ("粘贴","Paste","paste:","v"),("全选","Select All","selectAll:","a")] {
            edit.addItem(withTitle: chinese ? cn : en, action: Selector(action), keyEquivalent: key)
        }
        _ = submenu(chinese ? "画质" : "Graphics", quality)
        let labels: [String] = chinese ? ["自动", "画质优先", "性能优先"] : ["Automatic", "Quality", "Performance"]
        for index in labels.indices {
            let item = quality.addItem(withTitle: labels[index], action: #selector(choose(_:)), keyEquivalent: "")
            item.tag = index
            item.target = self
        }
        let win = submenu(chinese ? "窗口" : "Window")
        win.addItem(withTitle: chinese ? "最小化" : "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        win.addItem(withTitle: chinese ? "关闭" : "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        win.addItem(withTitle: chinese ? "切换全屏" : "Toggle Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)),
                    keyEquivalent: "f").keyEquivalentModifierMask = [.command, .control]
        NSApp.mainMenu = bar
        if !checking, let saved = UserDefaults.standard.string(forKey: "SpaceUQuality"), modes.contains(saved) { mode = saved }
        setMode(mode)
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let bounds = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1440, height: 960)
        let width = min(1440, bounds.width * 0.94), height = min(900, bounds.height * 0.89)
        window = NSWindow(contentRect: NSMakeRect(0, 0, width, height),
            styleMask: [.titled, .resizable, .closable, .miniaturizable], backing: .buffered, defer: false)
        window.title = "SpaceU"
        window.backgroundColor = .black
        window.contentMinSize = NSSize(width: 720, height: 480)
        window.collectionBehavior = [.fullScreenPrimary]
        window.isReleasedWhenClosed = false
        window.center()
        makeMenu()
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(OfflinePage(), forURLScheme: "spaceu")
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.preferences.isElementFullscreenEnabled = true
        // This UUID identifies storage, not an installation or a player. Keep it stable on update.
        let store = WKWebsiteDataStore(forIdentifier: UUID(uuidString: "bdcad246-863d-438b-a8d7-1512813998ff")!)
        config.websiteDataStore = checking ? .nonPersistent() : store
        let scripts = config.userContentController
        scripts.addScriptMessageHandler(flightClock, contentWorld: .page, name: "displayTick")
        scripts.addScriptMessageHandler(ImageSaver(checking: checking), contentWorld: .page, name: "saveImage")
        let initScript = "window.__SPACEU_HOST__=Object.freeze(\(profile()));"
        scripts.addUserScript(WKUserScript(source: initScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if checking {
            if CommandLine.arguments.contains("--benchmark") && CommandLine.arguments.contains("--campaign") {
                scripts.addUserScript(WKUserScript(source: Campaign.seed, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            }
            let diagnosis = """
            window.addEventListener('securitypolicyviolation', e=>window.spaceuIssue='CSP '+e.violatedDirective);
            window.addEventListener('error', e=>window.spaceuIssue=(e.error?.name||'JS')+' at '+e.lineno+':'+e.colno);
            const error=console.error.bind(console)
            console.error=(...args)=>{ window.spaceuIssue=args[0]?.name||'game error'; error(...args) }
            """
            scripts.addUserScript(WKUserScript(source: diagnosis, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            scripts.addUserScript(WKUserScript(source: Verification.probe, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        }
        view = WKWebView(frame: window.contentView!.bounds, configuration: config)
        view.underPageBackgroundColor = .black
        view.navigationDelegate = self
        window.contentView = view
        window.delegate = self
        window.makeFirstResponder(view)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
        if CommandLine.arguments.contains("--benchmark") && CommandLine.arguments.contains("--fullscreen") {
            window.toggleFullScreen(nil)
        }
        if checking {
            verifier = Verification(view: view, store: store, change: { [weak self] in self?.setMode($0) })
        }
        for note in [Notification.Name.NSProcessInfoPowerStateDidChange, ProcessInfo.thermalStateDidChangeNotification,
                     NSApplication.didChangeScreenParametersNotification] {
            NotificationCenter.default.addObserver(forName: note, object: nil, queue: .main) { [weak self] _ in
                DispatchQueue.main.async { self?.refresh() }
            }
        }
        view.load(URLRequest(url: home))
    }

    func windowDidChangeScreen(_ note: Notification) { refresh() }
    func windowDidChangeBackingProperties(_ note: Notification) { refresh() }
    func windowWillClose(_ note: Notification) { flightClock.stop() }
    func windowDidResignKey(_ note: Notification) {
        flightClock.stop()
        if loaded { view.evaluateJavaScript("window.dispatchEvent(new Event('blur'))") }
    }
    func windowDidBecomeKey(_ note: Notification) {
        if loaded { view.evaluateJavaScript("window.dispatchEvent(new Event('focus'))") }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let local = action.request.url == home && action.targetFrame?.isMainFrame == true && action.request.httpMethod == "GET"
        decisionHandler(local ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loaded = true
        lastProfile = ""
        refresh()
        verifier?.start()
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { fail("Game document failed") }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { fail("Offline load failed") }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if checking { fail("Web content process terminated") }
        loaded = false
        webView.load(URLRequest(url: home))
    }
}

@main enum Launcher {
    @MainActor static func main() {
        let app = NSApplication.shared
        let shell = Shell()
        app.setActivationPolicy(.regular)
        app.delegate = shell
        withExtendedLifetime(shell) { app.run() }
    }
}

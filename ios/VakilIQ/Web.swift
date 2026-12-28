import SwiftUI
import WebKit
import SafariServices

/// The one web view of the app. It shows vakiliq.com without the website's own header, because the app has native ones.
@MainActor final class Web: NSObject, ObservableObject {
    static let shared = Web()
    static let site: URL = {
        #if DEBUG
        if let s = ProcessInfo.processInfo.environment["TEST_SITE"], let u = URL(string: s) { return u }
        if let i = CommandLine.arguments.firstIndex(of: "-site"), CommandLine.arguments.count > i + 1, let u = URL(string: CommandLine.arguments[i + 1]) { return u }
        #endif
        return URL(string: "https://vakiliq.com/")!
    }()

    @Published var title = "VakilIQ"
    @Published var route = ""
    @Published var canGoBack = false
    @Published var loading = true
    @Published var offline = false
    @Published var ask: Ask?
    @Published var notice: String?

    enum Ask: Identifiable {
        case ai, hidden
        var id: Int { self == .ai ? 0 : 1 }
    }

    let view: WKWebView
    private var watch: [NSKeyValueObservation] = []
    private var files: [ObjectIdentifier: URL] = [:]
    private var waiting: [CheckedContinuation<Bool, Never>] = []

    /// Pages for drafts, shown under the Case tools tab
    static let draftPages: Set<String> = ["case-study", "plaint", "application", "written-statement", "reply-notice", "cross-examination", "legal-opinion"]

    private static let script = """
    (() => {
      const post = m => webkit.messageHandlers.app.postMessage(m);
      window.print = () => post('print');
      // every request to the AI service waits here until the person has allowed it in the app, whichever page it comes from
      const send = window.fetch.bind(window);
      window.fetch = async (u, o) => {
        const to = new URL(u && u.url || u, location.href).pathname, how = String(o && o.method || u && u.method || 'GET').toUpperCase();
        if (how === 'POST' && to.endsWith('/functions/v1/ai-help') && !(await webkit.messageHandlers.mayUseAI.postMessage(''))) return new Response('{"error":"off"}', { status: 403, headers: { 'Content-Type': 'application/json' } });
        return send(u, o);
      };
      // speech is left to the keyboard's own microphone key
      for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) try { Object.defineProperty(window, k, { value: undefined }); } catch (e) { }
      const css = '.prev,header.top,#products,#pricing,#roadmap,#early,footer nav{display:none!important}html{-webkit-text-size-adjust:100%}input,select,textarea{font-size:16px!important}';
      const s = document.createElement('style'); s.textContent = css; document.documentElement.append(s);
    })();
    """

    override private init() {
        let c = WKWebViewConfiguration()
        c.allowsInlineMediaPlayback = true
        c.applicationNameForUserAgent = "VakilIQ-iOS/" + (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1")
        c.userContentController.addUserScript(WKUserScript(source: Self.script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        view = WKWebView(frame: .zero, configuration: c)
        super.init()
        c.userContentController.add(Relay(self), name: "app")
        c.userContentController.addScriptMessageHandler(AIRelay(self), contentWorld: .page, name: "mayUseAI")
        view.navigationDelegate = self; view.uiDelegate = self
        view.allowsBackForwardNavigationGestures = true
        view.isOpaque = false; view.backgroundColor = UIColor(Brand.paper); view.scrollView.backgroundColor = UIColor(Brand.paper)
        let pull = UIRefreshControl(); pull.addAction(UIAction { [weak self] _ in self?.reload(); pull.endRefreshing() }, for: .valueChanged)
        view.scrollView.refreshControl = pull
        watch = [
            view.observe(\.title) { [weak self] _, _ in Task { @MainActor in self?.sync() } },
            view.observe(\.url) { [weak self] _, _ in Task { @MainActor in self?.moved() } },
            view.observe(\.canGoBack) { [weak self] _, _ in Task { @MainActor in self?.sync() } },
            view.observe(\.isLoading) { [weak self] _, _ in Task { @MainActor in self?.sync() } }
        ]
        load("#/library")
    }

    // MARK: moving around

    private func load(_ hash: String) { view.load(URLRequest(url: URL(string: hash, relativeTo: Self.site)!.absoluteURL)) }
    func open(_ hash: String) {
        if offline || view.url == nil { offline = false; load(hash); return }
        view.callAsyncJavaScript("if (location.hash === h) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h", arguments: ["h": hash], in: nil, in: .page)
    }
    func reload() { offline = false; if view.url == nil { load(route.isEmpty ? "#/library" : "#/" + route) } else { view.reload() } }
    var page: String { route.split(separator: "/").first.map(String.init) ?? "" }
    func isIn(_ t: Tab) -> Bool {
        switch t {
        case .library: return ["library", "law", "search", "catalogue", "forms", "cpc-rules", "record", "old-new", "compare", "offences", "karnataka", "limitation"].contains(page)
        case .judgments: return ["judgments", "judgment", "case", "ilr", "page-images"].contains(page)
        case .plan: return ["case-plan", "case-flow", "case-route"].contains(page) || Self.draftPages.contains(page)
        default: return false
        }
    }

    private func sync() {
        let t = (view.title ?? "").components(separatedBy: " | ").first ?? ""
        title = t.isEmpty || t.hasPrefix("VakilIQ") ? "VakilIQ" : t
        canGoBack = view.canGoBack; loading = view.isLoading
    }
    private func moved() {
        let f = view.url?.fragment ?? ""
        route = f.hasPrefix("/") ? String(f.dropFirst()) : ""
        sync()
        if let id = trainingID, Hidden.has(id) { ask = .hidden; return }
    }
    /// Someone said no on a question about this page, so leave it
    func leave() { if view.canGoBack { view.goBack() } else { open("#/library") } }

    var trainingID: String? {
        let p = route.split(separator: "/").map(String.init)
        return p.count > 1 && ["training", "join"].contains(p[0]) && p[1] != "new" ? p[1] : nil
    }

    // MARK: things the native screens ask of the page

    func setLanguage(_ code: String) {
        view.callAsyncJavaScript("const s = document.querySelector('.langsel'); if (s) { s.value = l; s.dispatchEvent(new Event('change')); }", arguments: ["l": code], in: nil, in: .page)
    }

    struct DeskDate: Decodable { let name: String; let next: String; let court: String?; let no: String? }
    enum DeskError: Error { case signedOut, notReady }
    /// The dates that the signed-in person keeps in the desk on the website. Read from the page that is already open; nothing is sent anywhere.
    func deskDates() async throws -> [DeskDate] {
        let js = """
        if (typeof own === 'undefined') return 'wait';
        if (typeof ACC !== 'undefined' && ACC && !USER) return 'out';
        return JSON.stringify(own.list('matters').concat(own.list('dates')).filter(o => o.next && o.name).map(o => ({ name: String(o.name), next: String(o.next), court: o.court || null, no: o.no || null })));
        """
        guard let r = try? await view.callAsyncJavaScript(js, arguments: [:], in: nil, contentWorld: .page) as? String, r != "wait" else { throw DeskError.notReady }
        if r == "out" { throw DeskError.signedOut }
        return try JSONDecoder().decode([DeskDate].self, from: Data(r.utf8))
    }

    // MARK: paper

    var shareURL: URL { view.url ?? Self.site }

    /// The open page as an A4 PDF
    func pdf() -> Data {
        let r = UIPrintPageRenderer(); r.addPrintFormatter(view.viewPrintFormatter(), startingAtPageAt: 0)
        let a4 = CGRect(x: 0, y: 0, width: 595.2, height: 841.8)
        r.setValue(a4, forKey: "paperRect"); r.setValue(a4.insetBy(dx: 36, dy: 42), forKey: "printableRect")
        return UIGraphicsPDFRenderer(bounds: a4, format: { let f = UIGraphicsPDFRendererFormat(); f.documentInfo = [kCGPDFContextTitle as String: title, kCGPDFContextCreator as String: "VakilIQ"]; return f }()).pdfData { c in
            for i in 0..<max(1, r.numberOfPages) { c.beginPage(); if i < r.numberOfPages { r.drawPage(at: i, in: a4) } }
        }
    }
    func printPage() {
        let p = UIPrintInteractionController.shared, i = UIPrintInfo(dictionary: nil)
        i.jobName = title; i.outputType = .general; p.printInfo = i
        p.printFormatter = view.viewPrintFormatter(); p.present(animated: true)
    }
    func saveCopy() {
        do { try Saved.shared.add(title: title, pdf: pdf()); notice = "Saved. Open it from More, Saved copies, even without internet." } catch { notice = "This page could not be saved. Check that your iPhone has free space." }
    }

    /// Asks once, before anything is sent. A no holds only for that request, so the person can change their mind.
    fileprivate func mayUseAI() async -> Bool {
        if UserDefaults.standard.bool(forKey: "aiConsent") { return true }
        return await withCheckedContinuation { waiting.append($0); ask = .ai }
    }
    func answerAI(_ yes: Bool) {
        if yes { UserDefaults.standard.set(true, forKey: "aiConsent") }
        let w = waiting; waiting = []; w.forEach { $0.resume(returning: yes) }
    }

    fileprivate func message(_ m: String) { if m == "print" { printPage() } }

    static var top: UIViewController? {
        var v = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.windows.first { $0.windowLevel == .normal } }.first?.rootViewController
        while let n = v?.presentedViewController { v = n }
        return v
    }
    static func share(_ items: [Any]) {
        guard let top else { return }
        let s = UIActivityViewController(activityItems: items, applicationActivities: nil)
        s.popoverPresentationController?.sourceView = top.view
        s.popoverPresentationController?.sourceRect = CGRect(x: top.view.bounds.midX, y: 60, width: 1, height: 1)
        top.present(s, animated: true)
    }
    static func openOutside(_ u: URL) {
        if ["http", "https"].contains(u.scheme?.lowercased() ?? "") { top?.present(SFSafariViewController(url: u), animated: true) } else { UIApplication.shared.open(u) }
    }
}

/// The web view keeps its message handler alive, so it holds this instead of the model
private final class Relay: NSObject, WKScriptMessageHandler {
    weak var web: Web?
    init(_ w: Web) { web = w }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == Web.site.host, let s = m.body as? String else { return }
        web?.message(s)
    }
}

private final class AIRelay: NSObject, WKScriptMessageHandlerWithReply {
    weak var web: Web?
    init(_ w: Web) { web = w }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) async -> (Any?, String?) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == Web.site.host, let web else { return (false, nil) }
        return (await web.mayUseAI(), nil)
    }
}

extension Web: WKNavigationDelegate {
    private func ours(_ u: URL?) -> Bool { guard let u else { return false }; return (u.host == Self.site.host && u.port == Self.site.port) || ["about", "blob", "data"].contains(u.scheme ?? "") }

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        if a.shouldPerformDownload { return .download }
        guard let u = a.request.url else { return .cancel }
        if a.targetFrame?.isMainFrame == false { return .allow } // a video inside a lesson
        if ours(u) { return .allow }
        Self.openOutside(u); return .cancel
    }
    func webView(_ w: WKWebView, decidePolicyFor r: WKNavigationResponse) async -> WKNavigationResponsePolicy { r.canShowMIMEType ? .allow : .download }
    func webView(_ w: WKWebView, navigationAction: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func webView(_ w: WKWebView, navigationResponse: WKNavigationResponse, didBecome d: WKDownload) { d.delegate = self }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { failed(e) }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { Task { await Plan.shared.deliverWaiting() } }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { failed(e) }
    private func failed(_ e: Error) {
        let c = e as NSError
        // a cancelled load, and a load that became a download or left the app, are not failures
        if !(c.domain == NSURLErrorDomain && c.code == NSURLErrorCancelled) && !(c.domain == "WebKitErrorDomain" && c.code == 102) { offline = true }
        sync()
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
}

extension Web: WKDownloadDelegate {
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename n: String) async -> URL? {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let u = dir.appendingPathComponent(n); files[ObjectIdentifier(d)] = u; return u
    }
    func downloadDidFinish(_ d: WKDownload) { if let u = files.removeValue(forKey: ObjectIdentifier(d)) { Self.share([u]) } }
    func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) { files[ObjectIdentifier(d)] = nil; notice = "The file could not be downloaded. Try again." }
}

extension Web: WKUIDelegate {
    // links that ask for a new window, such as an official copy of an Act
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, u.scheme != "about" { Self.openOutside(u) }
        return nil
    }
    func webView(_ w: WKWebView, decideMediaCapturePermissionsFor o: WKSecurityOrigin, initiatedBy f: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        f.isMainFrame && o.host == Self.site.host ? .grant : .deny // iOS itself still asks the person first
    }
    private func dialog(_ m: String, _ buttons: [(String, UIAlertAction.Style, () -> Void)]) {
        guard let top = Self.top else { buttons.last?.2(); return }
        let a = UIAlertController(title: nil, message: m, preferredStyle: .alert)
        buttons.forEach { b in a.addAction(UIAlertAction(title: b.0, style: b.1) { _ in b.2() }) }
        top.present(a, animated: true)
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping @MainActor () -> Void) { dialog(m, [("OK", .default, done)]) }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping @MainActor (Bool) -> Void) { dialog(m, [("OK", .default, { done(true) }), ("Cancel", .cancel, { done(false) })]) }
}

/// Trainings that this person reported or chose not to see again
enum Hidden {
    static func has(_ id: String) -> Bool { all.contains(id) }
    static var all: [String] { get { UserDefaults.standard.stringArray(forKey: "hiddenTrainings") ?? [] } set { UserDefaults.standard.set(newValue, forKey: "hiddenTrainings") } }
}

struct WebHost: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView { Web.shared.view }
    func updateUIView(_ v: WKWebView, context: Context) { }
}

struct WebScreen: View {
    @ObservedObject var web: Web
    @State private var reporting = false
    @State private var buying = false
    var body: some View {
        NavigationStack {
            ZStack {
                WebHost().opacity(web.offline ? 0 : 1)
                if web.offline { OfflineView(retry: web.reload) } else if web.loading { ProgressView().controlSize(.large) }
            }
            // the website shows no price inside the app. Here the plan is sold through Apple instead.
            .safeAreaInset(edge: .bottom) {
                if web.page == "plan" && !web.offline { Button { buying = true } label: { Text("See the 30-day plan").bold().frame(maxWidth: .infinity).padding(.vertical, 6) }.buttonStyle(.borderedProminent).padding().background(Brand.paper) }
            }
            .sheet(isPresented: $buying) { NavigationStack { PlanView().toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { buying = false } } } }.tint(Brand.green) }
            .navigationTitle(web.title).navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Brand.paper, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    if web.canGoBack { Button { web.view.goBack() } label: { Image(systemName: "chevron.left") }.accessibilityLabel("Back") }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button { web.saveCopy() } label: { Label("Save a copy to read offline", systemImage: "arrow.down.doc") }
                        Button { Web.share([web.shareURL]) } label: { Label("Share link", systemImage: "square.and.arrow.up") }
                        Button { web.printPage() } label: { Label("Print", systemImage: "printer") }
                        Button { web.reload() } label: { Label("Reload", systemImage: "arrow.clockwise") }
                        Divider()
                        Button { Report.send(page: web.route) } label: { Label("Report a problem", systemImage: "exclamationmark.bubble") }
                        if web.trainingID != nil { Button(role: .destructive) { reporting = true } label: { Label("Report and hide this training", systemImage: "hand.raised") } }
                    } label: { Image(systemName: "ellipsis.circle") }.accessibilityLabel("Page options").disabled(web.offline)
                }
            }
        }
        .alert("Send your words to an AI service?", isPresented: asks(.ai)) {
            Button("Allow") { web.answerAI(true) }
            Button("Don’t allow", role: .cancel) { web.answerAI(false) }
        } message: { Text("What you typed on this page, and the words of any paper you added, go to AI Credits (aicredits.in) and Anthropic, who process them outside India. Leave out names and anything that identifies your client. Nothing is sent if you say no. You can change this in More.") }
        .alert("You have hidden this training", isPresented: asks(.hidden)) { Button("OK") { web.leave() } } message: { Text("You can show it again from More, Settings.") }
        .alert("Report and hide this training?", isPresented: $reporting) {
            Button("Report and hide", role: .destructive) { if let id = web.trainingID { Hidden.all.append(id); Report.send(page: web.route); web.open("#/training") } }
            Button("Cancel", role: .cancel) { }
        } message: { Text("It will not open on this iPhone again. An email to VakilIQ opens so that you can say what is wrong. We can remove the training or close the teacher’s account.") }
        .alert(web.notice ?? "", isPresented: Binding(get: { web.notice != nil }, set: { if !$0 { web.notice = nil } })) { Button("OK") { } }
    }
    private func asks(_ a: Web.Ask) -> Binding<Bool> { Binding(get: { web.ask == a }, set: { if !$0, web.ask == a { web.ask = nil } }) }
}

enum Report {
    @MainActor static func send(page: String) {
        var c = URLComponents(); c.scheme = "mailto"; c.path = Brand.support
        c.queryItems = [.init(name: "subject", value: "VakilIQ app: report"), .init(name: "body", value: "What is wrong?\n\n\n\nPage: " + (page.isEmpty ? "home" : page))]
        guard let u = c.url else { return }
        UIApplication.shared.open(u) { ok in if !ok { Web.shared.notice = "Write to \(Brand.support) and say what is wrong." } }
    }
}

struct OfflineView: View {
    var retry: () -> Void
    var body: some View {
        ContentUnavailableView {
            Label("No internet", systemImage: "wifi.slash")
        } description: { Text("The library needs the internet. Your hearings and saved copies still open.") } actions: {
            Button("Try again", action: retry).buttonStyle(.borderedProminent)
            Button("Open saved copies") { Nav.shared.select(.more) }
        }.background(Brand.paper)
    }
}

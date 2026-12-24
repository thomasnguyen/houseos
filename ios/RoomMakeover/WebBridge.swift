import SwiftUI
import WebKit

/// Web page -> app: webkit.messageHandlers.roomScanner.postMessage("scan")
/// App -> web page: window.receiveScan(json), true when the page takes it
@MainActor
final class WebBridge: NSObject, ObservableObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    @Published var problem: String?
    var onScan: (() -> Void)?
    var onUndelivered: ((String) -> Void)?
    private var home: URL?
    private var pending: String? // a scan the page has not taken yet: it outlives a reload
    private var tries = 0

    lazy var view: WKWebView = {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.userContentController.add(self, name: "roomScanner")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.uiDelegate = self
        view.scrollView.bounces = false
        view.isOpaque = false
        view.backgroundColor = .clear
        return view
    }()

    func load(_ url: URL) { home = url; if problem != nil { problem = nil }; view.load(URLRequest(url: url, timeoutInterval: 15)) }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.frameInfo.isMainFrame, HouseAddress.sameSite(message.frameInfo.request.url, home), message.body as? String == "scan" { onScan?() }
    }

    // MARK: handing a scan over

    func deliver(_ json: String) {
        pending = json
        tries = 0
        if !view.isLoading { hand() } // else didFinish does it
    }

    private func hand() {
        guard let json = pending, let home else { return }
        tries += 1
        guard tries <= 3 else { return giveUp("The page kept closing before it could open the scan.") }
        guard HouseAddress.sameSite(view.url, home) else { load(home); return }
        view.callAsyncJavaScript(Self.handOver, arguments: ["value": json], in: nil, in: .page) { [weak self] result in
            guard let self, self.pending != nil else { return }
            switch result {
            case .success(let answer as String) where answer == "taken": self.pending = nil
            case .success(let answer as String) where answer == "refused": self.giveUp("The page could not use this scan. It needs at least three walls that meet.")
            case .success: self.giveUp("The page at this address can't open a scan.")
            case .failure: if !self.view.isLoading { self.hand() } // the page went away meanwhile
            }
        }
    }
    private func giveUp(_ why: String) { pending = nil; onUndelivered?(why) }

    /// A site published before receiveScan came to the showroom still has the field for a scan file, so the scan goes in there.
    private static let handOver = """
    for (let i = 0; i < 30 && typeof window.receiveScan !== 'function'; i++) await new Promise((ok) => setTimeout(ok, 100));
    if (typeof window.receiveScan === 'function') return (await window.receiveScan(value)) ? 'taken' : 'refused';
    const field = document.getElementById('file');
    if (!field || field.type !== 'file') return 'cannot';
    const files = new DataTransfer();
    files.items.add(new File([value], 'iPhone scan.json', { type: 'application/json' }));
    field.files = files.files;
    field.dispatchEvent(new Event('change', { bubbles: true }));
    return 'taken';
    """

    // MARK: the page itself

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { hand() }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        if e.code == NSURLErrorCancelled || (e.domain == "WebKitErrorDomain" && e.code == 102) { return } // replaced by another load, or sent to Safari
        problem = error.localizedDescription
        if pending != nil { giveUp("The page didn't load.") }
    }
    /// Scanning takes a lot of memory, and iOS may close the page behind it.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { if let home { load(home) } }

    /// Other sites open in Safari, so none of them can ever ask this app for a scan.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, ["http", "https"].contains(url.scheme), action.targetFrame?.isMainFrame ?? true, !HouseAddress.sameSite(url, home) else { return decisionHandler(.allow) }
        UIApplication.shared.open(url)
        decisionHandler(.cancel)
    }
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if HouseAddress.sameSite(action.request.url, home) { webView.load(action.request) }
        return nil
    }
}

struct WebView: UIViewRepresentable {
    let bridge: WebBridge
    let url: URL
    func makeUIView(context: Context) -> WKWebView {
        Task { bridge.load(url) } // after this drawing pass: an address refused at once reports its problem straight away
        return bridge.view
    }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

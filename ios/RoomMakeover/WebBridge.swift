import SwiftUI
import WebKit

/// Web page -> app: webkit.messageHandlers.roomScanner.postMessage("scan")
/// App -> web page: window.receiveScan(json) or window.scanFailed(text)
@MainActor
final class WebBridge: NSObject, ObservableObject, WKScriptMessageHandler, WKNavigationDelegate {
    @Published var problem: String?
    var onScan: (() -> Void)?

    lazy var view: WKWebView = {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.userContentController.add(self, name: "roomScanner")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.scrollView.bounces = false
        return view
    }()

    func load(_ url: URL) { problem = nil; view.load(URLRequest(url: url)) }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.frameInfo.isMainFrame, message.body as? String == "scan" { onScan?() }
    }

    func deliver(_ json: String) { call("window.receiveScan(value)", json) }
    func fail(_ text: String) { call("window.scanFailed(value)", text) }

    private func call(_ script: String, _ value: String) {
        view.callAsyncJavaScript(script, arguments: ["value": value], in: nil, in: .page, completionHandler: { result in
            if case .failure(let error) = result { print("Web app call failed:", error) }
        })
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        problem = error.localizedDescription
    }
}

struct WebView: UIViewRepresentable {
    let bridge: WebBridge
    let url: URL
    func makeUIView(context: Context) -> WKWebView { bridge.load(url); return bridge.view }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

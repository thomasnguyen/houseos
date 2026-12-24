import WebKit
import XCTest
@testable import RoomMakeover

/// The real web app in the app's own web view. Needs a running site: TEST_RUNNER_HOUSEOS_URL=http://localhost:8787/?showroom xcodebuild test …
@MainActor
final class HandoverTests: XCTestCase {
    private func until(_ what: String, _ seconds: Double = 40, _ test: () async -> Bool) async throws {
        let end = Date().addingTimeInterval(seconds)
        while await !test() { if Date() > end { XCTFail("timed out: " + what); throw CancellationError() }; try await Task.sleep(for: .milliseconds(250)) }
    }

    func testScanOpensInThePage() async throws {
        guard let address = ProcessInfo.processInfo.environment["HOUSEOS_URL"] else { throw XCTSkip("no HOUSEOS_URL") }
        let web = WebBridge(), url = try XCTUnwrap(HouseAddress.url(address)), window = try XCTUnwrap((UIApplication.shared.connectedScenes.first as? UIWindowScene)?.windows.first)
        var undelivered: String?, asked = false
        web.onUndelivered = { undelivered = $0 }
        web.onScan = { asked = true }
        await WKWebsiteDataStore.default().removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) // no scan from an earlier run
        web.view.frame = window.bounds
        window.addSubview(web.view)
        defer { web.view.removeFromSuperview() }

        web.load(url)
        web.deliver(try RoomExport.json([Plan.living.captured(1), Plan.bedroom.captured(2), Plan.upstairs.captured(3)])) // before the page is there: it has to wait
        try await until("the house in the page") {
            (try? await web.view.evaluateJavaScript("(() => { const s = JSON.parse(localStorage.getItem('room-makeover-v2')); return s ? s.house.floors.map(f => f.rooms.map(r => r.name).join()).join('|') : '' })()") as? String) == "Living room,Bedroom|Bathroom"
        }
        XCTAssertNil(undelivered)
        if let shots = ProcessInfo.processInfo.environment["SHOTS"] {
            try await Task.sleep(for: .seconds(2))
            try await web.view.takeSnapshot(configuration: nil).pngData()?.write(to: URL(fileURLWithPath: shots).appending(path: "scan-opened-\(url.host!).png"))
        }

        if try await web.view.evaluateJavaScript("typeof window.receiveScan") as? String == "function" { // not in a site published before this app
            _ = try? await web.view.evaluateJavaScript("document.querySelector('[data-start=phone]').click()")
            try await until("the page's own scan button", 5) { asked }
            web.deliver(#"{"rooms":[]}"#)
            try await until("the refusal", 10) { undelivered != nil }
        }
    }
}

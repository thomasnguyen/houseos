import SwiftUI

@main
struct RoomMakeoverApp: App {
    var body: some Scene { WindowGroup { ContentView() } }
}

/// The web app fills the screen. Its "Scan with LiDAR" button opens the native scanner.
struct ContentView: View {
    @AppStorage("serverURL") private var server = ""
    @StateObject private var web = WebBridge()
    @State private var scanning = false
    @State private var draft = ""

    var body: some View {
        Group {
            if let url = URL(string: server), url.host != nil {
                WebView(bridge: web, url: url)
                    .ignoresSafeArea(.keyboard)
                    .overlay {
                        if let problem = web.problem {
                            VStack(spacing: 12) {
                                Text("Can't open the web app").font(.headline)
                                Text(problem).font(.subheadline).multilineTextAlignment(.center)
                                Button("Try again") { web.load(url) }.buttonStyle(.borderedProminent)
                                Button("Change address") { draft = server; server = ""; web.problem = nil }
                            }
                            .padding(24).background(.background, in: RoundedRectangle(cornerRadius: 16)).padding()
                        }
                    }
            } else {
                Form {
                    Section("Web app address") {
                        TextField("http://192.168.1.20:8787", text: $draft)
                            .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                        Button("Open") { server = draft.trimmingCharacters(in: .whitespaces) }
                            .disabled(URL(string: draft.trimmingCharacters(in: .whitespaces))?.host == nil)
                    }
                    Section { Text("Run “node server.js” on your computer. It prints the address to enter here.") }
                }
            }
        }
        .onAppear { web.onScan = { ScanView.isSupported ? (scanning = true) : web.fail("This device has no LiDAR sensor. Use photos or a video instead.") } }
        .fullScreenCover(isPresented: $scanning) {
            ScanView { result in
                scanning = false
                switch result {
                case .success(let json): web.deliver(json)
                case .failure(let error as ScanError) where error == .cancelled: break
                case .failure(let error): web.fail("The scan didn't finish: \(error.localizedDescription)")
                }
            }
            .ignoresSafeArea()
        }
    }
}

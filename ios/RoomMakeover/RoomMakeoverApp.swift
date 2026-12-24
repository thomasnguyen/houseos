import SwiftUI
import AVFoundation

@main
struct RoomMakeoverApp: App {
    var body: some Scene { WindowGroup { ContentView().preferredColorScheme(.dark).tint(Color(red: 0.96, green: 0.76, blue: 0.45)) } }
}

struct Notice { let title: String; let text: String; var settings = false }

/// The web app under a slim bar. The bar's Scan button, and the page's own, open the scanner.
struct ContentView: View {
    @AppStorage("serverURL") private var server = ""
    @StateObject private var web = WebBridge()
    @State private var scanning = false
    @State private var draft = HouseAddress.live
    @State private var notice: Notice?
    @State private var hasScan = LastScan.exists

    static let noLidar = "This device has no LiDAR sensor, so it can't measure a room. iPhone Pro models have one from the 12 Pro on, and iPad Pro models from 2020 on. You can still open the sample house, or a scan file."
    private let night = Color(red: 0.031, green: 0.035, blue: 0.055)

    var body: some View {
        Group {
            if let url = HouseAddress.url(server) { house(url) } else { first }
        }
        .onAppear {
            web.onScan = scan
            web.onUndelivered = { notice = Notice(title: "The scan didn't open", text: $0 + " It is kept in this app: use the menu at the top left to try again or to save the file.") }
        }
        .alert(notice?.title ?? "", isPresented: Binding(get: { notice != nil }, set: { if !$0 { notice = nil } }), presenting: notice) { n in
            if n.settings { Button("Open Settings") { if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) } } }
            Button("OK", role: .cancel) {}
        } message: { Text($0.text) }
        .fullScreenCover(isPresented: $scanning) {
            ScanView { result in
                scanning = false
                finished(result)
            }
            .ignoresSafeArea()
        }
    }

    private var first: some View {
        Form {
            Section {
                VStack(alignment: .leading, spacing: 8) {
                    Text("HouseOS").font(.largeTitle.bold())
                    Text("Scan your home, then move the furniture and try new pieces in it.").foregroundStyle(.secondary)
                }
                .padding(.vertical, 8)
            }
            .listRowBackground(Color.clear)
            Section {
                TextField(HouseAddress.live, text: $draft, axis: .vertical)
                    .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                Button("Open HouseOS") { server = draft }.fontWeight(.semibold).disabled(HouseAddress.url(draft) == nil)
                if draft != HouseAddress.live { Button("Use the live site") { draft = HouseAddress.live } }
            } header: { Text("Web address") } footer: {
                Text("This is the live site. To use your own computer instead, run “npm start” there and enter the address it prints for the iPhone app.")
            }
            Section("Scanning") {
                Label(ScanView.isSupported ? "This device can scan rooms." : Self.noLidar, systemImage: ScanView.isSupported ? "checkmark.circle" : "exclamationmark.triangle")
            }
        }
    }

    private func house(_ url: URL) -> some View {
        WebView(bridge: web, url: url)
            .ignoresSafeArea(.container, edges: .bottom)
            .ignoresSafeArea(.keyboard)
            .overlay {
                if let problem = web.problem {
                    VStack(spacing: 12) {
                        Text("Can't open HouseOS").font(.headline)
                        Text(problem).font(.subheadline).multilineTextAlignment(.center)
                        Button("Try again") { web.load(url) }.buttonStyle(.borderedProminent).foregroundStyle(.black)
                        Button("Change address", action: changeAddress)
                    }
                    .padding(24).background(.background, in: RoundedRectangle(cornerRadius: 16)).padding()
                }
            }
            .safeAreaInset(edge: .top, spacing: 0) {
                HStack {
                    Menu {
                        if hasScan {
                            Button("Open my last scan", systemImage: "house") { reopen() }
                            ShareLink("Save my last scan as a file", item: LastScan.url)
                        }
                        Button("Reload", systemImage: "arrow.clockwise") { web.load(url) }
                        Button("Change address", systemImage: "link", action: changeAddress)
                    } label: { Image(systemName: "ellipsis.circle").font(.title3).frame(width: 44, height: 44) }
                        .accessibilityLabel("Menu")
                    Spacer()
                    Button("Scan my home", systemImage: "viewfinder", action: scan).font(.subheadline.weight(.semibold)).frame(height: 44)
                }
                .padding(.horizontal, 12)
                .background(night)
            }
            .background(night)
    }

    private func changeAddress() { draft = server; server = ""; web.problem = nil }

    private func scan() {
        guard !scanning else { return }
        guard ScanView.isSupported else { notice = Notice(title: "This device can't scan", text: Self.noLidar); return }
        Task { @MainActor in
            if await AVCaptureDevice.requestAccess(for: .video) { scanning = true } // asks once, then answers from the setting
            else { notice = Notice(title: "The camera is off for HouseOS", text: "The scanner needs the camera as well as LiDAR. Turn it on in Settings.", settings: true) }
        }
    }

    private func finished(_ result: Result<HouseScan, Error>) {
        do {
            let scan = try result.get()
            let json = try RoomExport.json(scan.rooms)
            do { try LastScan.keep(json); hasScan = true } catch { print("The scan could not be kept:", error) }
            // Only a server on the person's own network is given the photos: the live site has no use for them.
            let own = HouseAddress.isLocal(HouseAddress.url(server)?.host ?? "")
            web.deliver(own ? try RoomExport.json(scan.rooms, photos: scan.photos) : json)
        } catch ScanError.cancelled {
        } catch { notice = Notice(title: "The scan didn't finish", text: error.localizedDescription) }
    }

    private func reopen() {
        do { web.deliver(try LastScan.read()) } catch { notice = Notice(title: "The last scan couldn't be read", text: error.localizedDescription) }
    }
}

/// The last finished scan, without its photos: a page that fails to load can't lose it.
enum LastScan {
    static let url = URL.documentsDirectory.appending(path: "HouseOS scan.json")
    static var exists: Bool { FileManager.default.fileExists(atPath: url.path) }
    static func keep(_ json: String) throws { try Data(json.utf8).write(to: url, options: [.atomic, .completeFileProtection]) }
    static func read() throws -> String { String(decoding: try Data(contentsOf: url), as: UTF8.self) }
}

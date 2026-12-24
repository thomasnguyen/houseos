import SwiftUI
import RoomPlan
import ARKit

enum ScanError: LocalizedError {
    case cancelled, noRooms
    var errorDescription: String? { self == .noRooms ? "No room was finished." : nil }
}

struct ScanView: UIViewControllerRepresentable {
    static var isSupported: Bool { RoomCaptureSession.isSupported }
    let done: (Result<HouseScan, Error>) -> Void
    func makeUIViewController(context: Context) -> ScanController { let c = ScanController(); c.done = done; return c }
    func updateUIViewController(_ controller: ScanController, context: Context) {}
}

/// Scans a house one room at a time. The AR session stays alive between rooms (and up the stairs),
/// so every room shares one coordinate space and StructureBuilder can merge them.
/// Not handled yet: relocalising after the app is backgrounded (see HANDOFF.md).
final class ScanController: UIViewController, RoomCaptureViewDelegate {
    private enum Step { case scanning, processing, review, merging }
    var done: ((Result<HouseScan, Error>) -> Void)?
    private let arSession = ARSession()
    private var capture: RoomCaptureView!
    private var step = Step.scanning { didSet { refresh() } }
    private var pending: CapturedRoom?
    private var rooms: [CapturedRoom] = []
    private var photos: [String] = []
    private var timer: Timer?
    private let images = CIContext()
    private let label = UILabel()
    private let main = UIButton(configuration: .borderedProminent())
    private let nextRoom = UIButton(configuration: .borderedProminent())
    private let cancel = UIButton(configuration: .bordered())

    override func viewDidLoad() {
        super.viewDidLoad()
        capture = RoomCaptureView(frame: view.bounds, arSession: arSession)
        capture.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        capture.delegate = self
        view.addSubview(capture)
        nextRoom.setTitle("Next room", for: .normal)
        main.addAction(UIAction { [weak self] _ in self?.mainTapped() }, for: .touchUpInside)
        nextRoom.addAction(UIAction { [weak self] _ in self?.keep(); self?.startRoom() }, for: .touchUpInside)
        cancel.addAction(UIAction { [weak self] _ in self?.cancelTapped() }, for: .touchUpInside)
        label.font = .preferredFont(forTextStyle: .headline)
        label.textColor = .white
        label.textAlignment = .center
        label.numberOfLines = 0
        let buttons = UIStackView(arrangedSubviews: [cancel, nextRoom, main])
        buttons.spacing = 12
        let bar = UIStackView(arrangedSubviews: [label, buttons])
        bar.axis = .vertical
        bar.alignment = .center
        bar.spacing = 12
        bar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bar)
        NSLayoutConstraint.activate([
            bar.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            bar.widthAnchor.constraint(lessThanOrEqualTo: view.widthAnchor, constant: -32),
            bar.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -16),
        ])
        refresh()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        UIApplication.shared.isIdleTimerDisabled = true
        startRoom()
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        timer?.invalidate()
        arSession.pause()
        UIApplication.shared.isIdleTimerDisabled = false
    }

    private func refresh() {
        guard isViewLoaded else { return }
        main.isEnabled = step == .scanning || step == .review
        nextRoom.isHidden = step != .review
        cancel.setTitle(step == .review ? "Redo room" : "Cancel", for: .normal)
        cancel.isEnabled = step != .merging
        switch step {
        case .scanning: main.setTitle("Finish room", for: .normal); label.text = "Room \(rooms.count + 1)"
        case .processing: main.setTitle("Measuring…", for: .normal)
        case .review: main.setTitle("House done", for: .normal); label.text = "Walk to the next room, or finish. Keep the app open."
        case .merging: main.setTitle("Joining rooms…", for: .normal); label.text = "\(rooms.count) rooms"
        }
    }

    private func startRoom() {
        pending = nil
        step = .scanning
        capture.captureSession.run(configuration: RoomCaptureSession.Configuration())
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 6, repeats: true) { [weak self] _ in self?.photo() }
    }

    private func keep() { if let pending { rooms.append(pending) }; pending = nil }

    private func mainTapped() {
        if step == .scanning {
            timer?.invalidate()
            step = .processing
            capture.captureSession.stop(pauseARSession: false)
        } else if step == .review {
            keep()
            merge()
        }
    }

    private func cancelTapped() {
        if step == .review { startRoom(); return }
        guard !rooms.isEmpty else { finish(.failure(ScanError.cancelled)); return }
        let ask = UIAlertController(title: "Stop scanning?", message: "Finished so far: \(rooms.count == 1 ? "1 room" : "\(rooms.count) rooms").", preferredStyle: .alert)
        ask.addAction(UIAlertAction(title: "Use the finished rooms", style: .default) { [weak self] _ in self?.timer?.invalidate(); self?.pending = nil; self?.merge() })
        ask.addAction(UIAlertAction(title: "Throw the scan away", style: .destructive) { [weak self] _ in self?.finish(.failure(ScanError.cancelled)) })
        ask.addAction(UIAlertAction(title: "Keep scanning", style: .cancel))
        present(ask, animated: true)
    }

    private func merge() {
        guard !rooms.isEmpty else { finish(.failure(ScanError.noRooms)); return }
        step = .merging
        let scanned = rooms, shots = photos
        Task { @MainActor in
            // If merging fails, the separate rooms still share coordinates, so send those.
            let merged = scanned.count > 1 ? try? await StructureBuilder(options: [.beautifyObjects]).capturedStructure(from: scanned) : nil
            let whole = merged?.rooms.count == scanned.count ? merged?.rooms : nil // it can also succeed with rooms missing, or none
            finish(.success(HouseScan(rooms: whole ?? scanned, photos: shots)))
        }
    }

    private func finish(_ r: Result<HouseScan, Error>) { let call = done; done = nil; call?(r) }

    private func photo() {
        guard photos.count < 4, let frame = arSession.currentFrame else { return }
        let image = CIImage(cvPixelBuffer: frame.capturedImage).oriented(.right)
        let small = image.transformed(by: CGAffineTransform(scaleX: 900 / image.extent.height, y: 900 / image.extent.height))
        guard let cg = images.createCGImage(small, from: small.extent), let jpeg = UIImage(cgImage: cg).jpegData(compressionQuality: 0.7) else { return }
        photos.append(jpeg.base64EncodedString())
    }

    func captureView(shouldPresent roomDataForProcessing: CapturedRoomData, error: Error?) -> Bool { done != nil }

    func captureView(didPresent processedResult: CapturedRoom, error: Error?) {
        if error != nil { startRoom(); label.text = "That room didn't scan. Try it again."; return }
        pending = processedResult
        step = .review
    }
}

import RoomPlan
import XCTest
@testable import RoomMakeover

/// Rooms somebody really scanned, one CapturedRoom JSON per file, through Apple's decoder and our export.
/// TEST_RUNNER_SCAN_DIR: a folder of them. TEST_RUNNER_SCAN_OUT: where the exported file goes. Never part of the repo unless its licence allows.
final class RealScanTests: XCTestCase {
    func testExport() async throws {
        let env = ProcessInfo.processInfo.environment
        guard let dir = env["SCAN_DIR"], let out = env["SCAN_OUT"] else { throw XCTSkip("no SCAN_DIR and SCAN_OUT") }
        let files = try XCTUnwrap(FileManager.default.enumerator(at: URL(fileURLWithPath: dir), includingPropertiesForKeys: nil)?.compactMap { $0 as? URL }.filter { $0.pathExtension == "json" }.sorted { $0.path < $1.path })
        let rooms = try files.map { try JSONDecoder().decode(CapturedRoom.self, from: Data(contentsOf: $0)) }
        XCTAssertFalse(rooms.isEmpty)
        try RoomExport.json(rooms).write(toFile: out, atomically: true, encoding: .utf8)
        for (f, r) in zip(files, rooms) { print("SCAN", f.deletingLastPathComponent().lastPathComponent, r.walls.count, r.doors.count, r.windows.count, r.openings.count, r.objects.count) }
        do {
            let joined = try await StructureBuilder(options: [.beautifyObjects]).capturedStructure(from: rooms)
            try RoomExport.json(joined.rooms).write(toFile: out + ".joined.json", atomically: true, encoding: .utf8)
            print("SCAN joined by StructureBuilder:", joined.rooms.count)
        } catch { print("SCAN StructureBuilder does not run here:", error) }
    }
}

import Foundation
import RoomPlan
import simd

/// What one visit to the scanner gives back.
struct HouseScan {
    let rooms: [CapturedRoom]
    let photos: [String] // base64 JPEG
}

/// Turns a scan into the JSON that web/core.js reads (fromStructure). Units are metres; transforms are column-major.
enum RoomExport {
    struct Part: Encodable { let id: String; let category: String; let dimensions: [Float]; let transform: [Float] }
    struct Floor: Encodable { let polygonCorners: [[Float]]; let transform: [Float] } // the room's outline, in the floor's own plane
    struct Room: Encodable { let identifier: String; let story: Int; let sections: [String]; let walls, doors, windows, openings, objects: [Part]; let floors: [Floor] }
    struct House: Encodable { let name: String; let rooms: [Room]; let photos: [String] }

    static func json(_ rooms: [CapturedRoom], photos: [String] = []) throws -> String {
        let house = House(name: "My house", rooms: rooms.map { room in
            Room(identifier: room.identifier.uuidString, story: room.story,
                 sections: room.sections.map(\.label.rawValue),
                 walls: parts(room.walls, "wall"), doors: parts(room.doors, "door"),
                 windows: parts(room.windows, "window"), openings: parts(room.openings, "opening"),
                 objects: usable(room.objects.map { Part(id: $0.identifier.uuidString, category: String(describing: $0.category), dimensions: list($0.dimensions), transform: list($0.transform)) }),
                 floors: room.floors.map { Floor(polygonCorners: $0.polygonCorners.map(list), transform: list($0.transform)) }.filter { ($0.polygonCorners.joined() + $0.transform).allSatisfy(\.isFinite) })
        }, photos: photos)
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        return String(decoding: try encoder.encode(house), as: UTF8.self)
    }
    private static func parts(_ surfaces: [CapturedRoom.Surface], _ name: String) -> [Part] {
        usable(surfaces.map { Part(id: $0.identifier.uuidString, category: name, dimensions: list($0.dimensions), transform: list($0.transform)) })
    }
    /// JSON has no "not a number", and one such part would lose the whole scan.
    private static func usable(_ parts: [Part]) -> [Part] { parts.filter { ($0.dimensions + $0.transform).allSatisfy(\.isFinite) } }
    private static func list(_ v: simd_float3) -> [Float] { [v.x, v.y, v.z] }
    private static func list(_ m: simd_float4x4) -> [Float] {
        [m.columns.0, m.columns.1, m.columns.2, m.columns.3].flatMap { [$0.x, $0.y, $0.z, $0.w] }
    }
}

import Foundation
import RoomPlan
import simd

/// Turns a scan into the JSON that web/core.js reads (fromStructure). Units are metres; transforms are column-major.
enum RoomExport {
    struct Part: Encodable { let id: String; let category: String; let dimensions: [Float]; let transform: [Float] }
    struct Room: Encodable { let identifier: String; let story: Int; let sections: [String]; let walls, doors, windows, openings, objects: [Part] }
    struct House: Encodable { let name: String; let rooms: [Room]; let photos: [String] }

    static func json(_ rooms: [CapturedRoom], photos: [String]) throws -> String {
        let house = House(name: "My house", rooms: rooms.map { room in
            Room(identifier: room.identifier.uuidString, story: room.story,
                 sections: room.sections.map { String(describing: $0.label) },
                 walls: room.walls.map { part($0, "wall") }, doors: room.doors.map { part($0, "door") },
                 windows: room.windows.map { part($0, "window") }, openings: room.openings.map { part($0, "opening") },
                 objects: room.objects.map { Part(id: $0.identifier.uuidString, category: String(describing: $0.category), dimensions: list($0.dimensions), transform: list($0.transform)) })
        }, photos: photos)
        return String(decoding: try JSONEncoder().encode(house), as: UTF8.self)
    }
    private static func part(_ s: CapturedRoom.Surface, _ name: String) -> Part {
        Part(id: s.identifier.uuidString, category: name, dimensions: list(s.dimensions), transform: list(s.transform))
    }
    private static func list(_ v: simd_float3) -> [Float] { [v.x, v.y, v.z] }
    private static func list(_ m: simd_float4x4) -> [Float] {
        [m.columns.0, m.columns.1, m.columns.2, m.columns.3].flatMap { [$0.x, $0.y, $0.z, $0.w] }
    }
}

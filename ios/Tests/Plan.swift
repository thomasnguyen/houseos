import Foundation
import RoomPlan

/// A room drawn on paper, and the same room as RoomPlan writes it: turned 23 degrees, away from the origin, walls in no order and
/// 2 cm short of the corners. Apple's own decoder reads that into a CapturedRoom, so the tests start from the real type.
struct Plan {
    struct Hole { var edge: Int, at: Double, w: Double, h = 2.03, sill = 0.0 } // at: metres from the wall's first corner to the middle
    struct Thing { var kind: String, x, z, deg, w, h, d: Double } // deg: 0 faces +z, 90 faces +x
    var label = "unidentified", story = 0
    var poly: [(Double, Double)]
    var doors: [Hole] = [], windows: [Hole] = [], openings: [Hole] = [], things: [Thing] = []
    static let height = 2.5, turn = 23 * Double.pi / 180

    func wall(_ i: Int) -> (a: (Double, Double), u: (Double, Double), len: Double) {
        let a = poly[i], b = poly[(i + 1) % poly.count], len = hypot(b.0 - a.0, b.1 - a.1)
        return (a, ((b.0 - a.0) / len, (b.1 - a.1) / len), len)
    }
    func middle(_ h: Hole) -> (Double, Double) { let w = wall(h.edge); return (w.a.0 + w.u.0 * h.at, w.a.1 + w.u.1 * h.at) }

    func captured(_ room: Int = 1, floor: Bool = true) throws -> CapturedRoom {
        var n = 0
        func id() -> String { n += 1; return String(format: "%08X-0000-4000-8000-%012X", room, n) }
        func place(_ x: Double, _ y: Double, _ z: Double, _ r: Double) -> [Double] {
            let c = cos(Self.turn), s = sin(Self.turn), t = r + Self.turn
            return [cos(t), 0, -sin(t), 0, 0, 1, 0, 0, sin(t), 0, cos(t), 0, x * c + z * s + 1.3, y + Double(story) * 2.8 - 1.4, -x * s + z * c - 2.1, 1]
        }
        func surface(_ category: [String: Any], _ i: Int, at: Double, y: Double, w: Double, h: Double) -> [String: Any] {
            let e = wall(i), flip = i % 2 == 1 ? Double.pi : 0 // RoomPlan does not run every wall the same way round
            return ["category": category, "confidence": ["high": [:] as [String: Any]], "completedEdges": [], "curve": NSNull(), "dimensions": [w, h, 0], "identifier": id(), "parentIdentifier": NSNull(), "polygonCorners": [], "story": story,
                    "transform": place(e.a.0 + e.u.0 * at, y, e.a.1 + e.u.1 * at, atan2(-e.u.1, e.u.0) + flip)]
        }
        func holes(_ list: [Hole], _ category: [String: Any]) -> [[String: Any]] { list.map { surface(category, $0.edge, at: $0.at, y: $0.sill + $0.h / 2, w: $0.w, h: $0.h) } }
        let empty = [String: Any](), walls = poly.indices.map { surface(["wall": empty], $0, at: wall($0).len / 2, y: Self.height / 2, w: wall($0).len - 0.04, h: Self.height) }
        // The floor lies in its own x and y, from its middle: Apple writes the corners there.
        let xs = poly.map(\.0), zs = poly.map(\.1), mx = (xs.min()! + xs.max()!) / 2, mz = (zs.min()! + zs.max()!) / 2, p = place(mx, 0, mz, 0)
        var ground = surface(["floor": empty], 0, at: 0, y: 0, w: xs.max()! - xs.min()!, h: zs.max()! - zs.min()!)
        ground["transform"] = Array(p[0..<4]) + [p[8], 0, p[10], 0, 0, -1, 0, 0] + p[12...]
        ground["polygonCorners"] = poly.map { [$0.0 - mx, $0.1 - mz, 0] }
        let json: [String: Any] = [
            "identifier": id(), "version": 2, "story": story,
            "walls": walls.enumerated().sorted { ($0.offset * 7 % 5, $0.offset) < ($1.offset * 7 % 5, $1.offset) }.map(\.element),
            "doors": holes(doors, ["door": ["isOpen": true]]), "windows": holes(windows, ["window": empty]), "openings": holes(openings, ["opening": empty]), "floors": floor ? [ground] : [],
            "objects": things.map { ["category": [$0.kind: empty], "confidence": ["medium": empty], "attributes": empty, "dimensions": [$0.w, $0.h, $0.d], "identifier": id(), "parentIdentifier": NSNull(), "story": story, "transform": place($0.x, $0.h / 2, $0.z, $0.deg * .pi / 180)] as [String: Any] },
            "sections": [["label": label, "center": [0, 0, 0], "story": story] as [String: Any]],
        ]
        return try JSONDecoder().decode(CapturedRoom.self, from: JSONSerialization.data(withJSONObject: json))
    }

    static let living = Plan(label: "livingRoom", poly: [(0, 0), (5.4, 0), (5.4, 4.4), (0, 4.4)],
        doors: [Hole(edge: 1, at: 1, w: 0.9)], windows: [Hole(edge: 0, at: 1.5, w: 1.4, h: 1.2, sill: 0.9)],
        things: [Thing(kind: "sofa", x: 2.6, z: 3.9, deg: 180, w: 2.1, h: 0.8, d: 0.92), Thing(kind: "television", x: 2.6, z: 0.1, deg: 0, w: 1.23, h: 0.71, d: 0.07), Thing(kind: "table", x: 2.6, z: 2.6, deg: 0, w: 1, h: 0.42, d: 0.55), Thing(kind: "chair", x: 0.8, z: 1.6, deg: 60, w: 0.8, h: 0.85, d: 0.8)])
    static let bedroom = Plan(label: "bedroom", poly: [(5.52, 0), (9.2, 0), (9.2, 4.4), (5.52, 4.4)], // its door is the living room's, seen from behind and not scanned again
        windows: [Hole(edge: 1, at: 2.2, w: 1.3, h: 1.2, sill: 0.9)], things: [Thing(kind: "bed", x: 7.6, z: 3.3, deg: 180, w: 1.62, h: 0.95, d: 2.1)])
    static let upstairs = Plan(label: "bathroom", story: 1, poly: [(0, 0), (3, 0), (3, 2.6), (0, 2.6)], doors: [Hole(edge: 2, at: 0.8, w: 0.8)],
        things: [Thing(kind: "toilet", x: 0.5, z: 0.4, deg: 0, w: 0.4, h: 0.75, d: 0.66), Thing(kind: "bathtub", x: 2.6, z: 1.3, deg: 270, w: 1.6, h: 0.55, d: 0.74)])
    /// An L with one wall cut off at 45 degrees.
    static let odd = Plan(poly: [(0, 0), (6, 0), (6, 2.5), (3.5, 2.5), (3.5, 5), (1, 5), (0, 4)],
        doors: [Hole(edge: 3, at: 1.5, w: 0.85)], windows: [Hole(edge: 5, at: 0.7, w: 0.8, h: 1.1, sill: 1)], openings: [Hole(edge: 0, at: 4.5, w: 1.6, h: 2.2)],
        things: [Thing(kind: "storage", x: 5.75, z: 1.2, deg: 270, w: 1.2, h: 1.9, d: 0.4), Thing(kind: "table", x: 1.6, z: 1.8, deg: 30, w: 1.5, h: 0.75, d: 0.8)])
}

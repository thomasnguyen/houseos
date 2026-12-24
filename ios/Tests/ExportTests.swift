import JavaScriptCore
import RoomPlan
import XCTest
@testable import RoomMakeover

/// CapturedRoom -> RoomExport -> the web app's own core.js, run here in JavaScriptCore, compared with the plan the room was drawn from.
final class ExportTests: XCTestCase {
    struct Opened: Decodable { let house: House?; let notes: [String]? }
    struct House: Decodable { let floors: [Floor] }
    struct Floor: Decodable { let rooms: [Room] }
    struct Room: Decodable { let name: String; let poly: [[Double]]; let height: Double; let openings: [Opening]; let items: [Item] }
    struct Opening: Decodable { let type: String; let edge: Int; let start, width, y, h: Double }
    struct Item: Decodable { let type, name: String; let x, z, rot, w, d, h: Double }

    private let repo = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    private func open(_ json: String) throws -> (floors: [Floor], notes: [String]) {
        let js = JSContext()!
        js.exceptionHandler = { _, e in XCTFail("core.js: \(e!)") }
        js.evaluateScript(try String(contentsOf: repo.appending(path: "web/core.js"), encoding: .utf8))
        js.setObject(json, forKeyedSubscript: "scan" as NSString)
        let text = try XCTUnwrap(js.evaluateScript("JSON.stringify(Core.readScan(scan))")?.toString())
        let r = try JSONDecoder().decode(Opened.self, from: Data(text.utf8))
        return (try XCTUnwrap(r.house, text).floors, r.notes ?? [])
    }

    private typealias Point = (x: Double, z: Double)
    /// core.js turns the house so its longest wall lies along x, and may end up half a turn round. Find that quarter turn, then
    /// hold every corner, door, window and piece to the plan under it. 4 cm: the gaps left at the corners are 2.
    private func compare(_ plans: [Plan], _ rooms: [Room], line: UInt = #line) {
        XCTAssertEqual(rooms.count, plans.count, line: line)
        func turned(_ p: (Double, Double), _ k: Int) -> Point { let a = Double(k) * .pi / 2; return (p.0 * cos(a) + p.1 * sin(a), -p.0 * sin(a) + p.1 * cos(a)) }
        func gap(_ a: Point, _ b: Point) -> Double { hypot(a.x - b.x, a.z - b.z) }
        let got = rooms.flatMap(\.poly).map { Point($0[0], $0[1]) }, low = Point(got.map(\.x).min()!, got.map(\.z).min()!)
        let doors = rooms.flatMap { r in r.openings.map { o -> Point in
            let a = r.poly[o.edge], b = r.poly[(o.edge + 1) % r.poly.count], t = (o.start + o.width / 2) / hypot(b[0] - a[0], b[1] - a[1])
            return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        } }
        let fits = (0..<4).map { k -> (k: Int, by: Point) in
            let all = plans.flatMap(\.poly).map { turned($0, k) }; return (k, (low.x - all.map(\.x).min()!, low.z - all.map(\.z).min()!))
        }.filter { f in // a plain rectangle also fits itself half a turn round, so the doors and windows have a say
            func lands(_ p: (Double, Double), on spots: [Point]) -> Bool { let q = turned(p, f.k); return spots.contains { gap($0, (q.x + f.by.x, q.z + f.by.z)) < 0.05 } }
            return plans.allSatisfy { p in p.poly.allSatisfy { lands($0, on: got) } && (p.doors + p.windows + p.openings).allSatisfy { lands(p.middle($0), on: doors) } }
        }
        XCTAssertEqual(fits.count, 1, line: line)
        guard let fit = fits.first else { return XCTFail("the walls and doors are not the plan's: \(rooms.map(\.poly))", line: line) }
        func at(_ p: (Double, Double)) -> Point { let q = turned(p, fit.k); return (q.x + fit.by.x, q.z + fit.by.z) }

        for plan in plans {
            let corners = plan.poly.map(at)
            guard let room = rooms.first(where: { r in r.poly.count == corners.count && corners.allSatisfy { c in r.poly.contains { gap(c, ($0[0], $0[1])) < 0.04 } } }) else { XCTFail("no room has the corners \(corners)", line: line); continue }
            XCTAssertEqual(room.height, Plan.height, accuracy: 0.01, line: line)
            for (type, holes) in [("door", plan.doors), ("window", plan.windows), ("opening", plan.openings)] {
                for h in holes {
                    let want = at(plan.middle(h)), near = room.openings.filter { o in
                        let a = room.poly[o.edge], b = room.poly[(o.edge + 1) % room.poly.count], len = hypot(b[0] - a[0], b[1] - a[1]), t = (o.start + o.width / 2) / len
                        return o.type == type && gap(want, (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) < 0.05
                    }
                    XCTAssertEqual(near.count, 1, "\(type) at \(want)", line: line)
                    guard let o = near.first else { continue }
                    XCTAssertEqual(o.width, h.w, accuracy: 0.01, line: line); XCTAssertEqual(o.h, h.h, accuracy: 0.01, line: line); XCTAssertEqual(o.y, h.sill, accuracy: 0.01, line: line)
                }
            }
            XCTAssertEqual(room.items.count, plan.things.count, line: line)
            for t in plan.things {
                let want = at((t.x, t.z))
                guard let i = room.items.first(where: { gap(want, ($0.x, $0.z)) < 0.05 }) else { XCTFail("no \(t.kind) at \(want)", line: line); continue }
                XCTAssertEqual(i.w, t.w, accuracy: 0.001, t.kind, line: line); XCTAssertEqual(i.d, t.d, accuracy: 0.001, t.kind, line: line); XCTAssertEqual(i.h, t.h, accuracy: 0.001, t.kind, line: line)
                XCTAssertEqual(cos(i.rot - t.deg * .pi / 180 - Double(fit.k) * .pi / 2), 1, accuracy: 0.0005, "\(t.kind) faces the wrong way", line: line)
            }
        }
    }

    func testOneRoom() throws {
        let (floors, _) = try open(RoomExport.json([Plan.living.captured()]))
        compare([.living], floors[0].rooms)
        XCTAssertEqual(floors[0].rooms[0].name, "Living room")
        XCTAssertEqual(floors[0].rooms[0].openings.count, 2)
        XCTAssertEqual(floors[0].rooms[0].items.map(\.type), ["sofa", "tv", "coffee table", "armchair"])
    }

    func testOddShape() throws {
        let (floors, _) = try open(RoomExport.json([Plan.odd.captured()]))
        compare([.odd], floors[0].rooms)
        XCTAssertEqual(floors[0].rooms[0].openings.count, 3)
    }

    /// RoomPlan's floor gives the outline. Without one, the walls are joined end to end.
    func testWithoutFloor() throws {
        for plan in [Plan.living, .odd] { compare([plan], try open(RoomExport.json([plan.captured(floor: false)])).floors[0].rooms) }
    }

    func testNoFurniture() throws {
        var bare = Plan.living
        bare.things = []
        let (floors, notes) = try open(RoomExport.json([bare.captured()]))
        compare([bare], floors[0].rooms)
        XCTAssertEqual(notes, ["This scan has no furniture. Ask for a change and a room gets furnished from the sample catalog."])
    }

    /// Two rooms side by side and one upstairs. The door scanned from the living room appears in the bedroom too, once.
    func testHouse() throws {
        let json = try RoomExport.json([Plan.upstairs.captured(3), Plan.living.captured(1), Plan.bedroom.captured(2)])
        let (floors, _) = try open(json)
        XCTAssertEqual(floors.map(\.rooms.count), [2, 1])
        compare([.living, .bedroom, .upstairs], floors.flatMap(\.rooms))
        XCTAssertEqual(floors[0].rooms.map { $0.openings.filter { $0.type == "door" }.count }, [1, 1])
        // npm test opens the same file. Delete it and run this again to write a new one.
        let kept = repo.appending(path: "test/iphone-scan.json")
        if !FileManager.default.fileExists(atPath: kept.path) { try json.write(to: kept, atomically: true, encoding: .utf8); XCTFail("wrote test/iphone-scan.json: run again") }
        func same(_ s: String) -> String { s.replacing(/"identifier":"[^"]*"/, with: "") } // Apple's decoder gives a room a new identifier each time
        XCTAssertEqual(same(json), same(try String(contentsOf: kept, encoding: .utf8)))
    }

    /// A scan does not say which side of a sofa is its front. One reported back to front is turned to stand with its back to the wall.
    func testSofaBackToFront() throws {
        var plan = Plan.living
        plan.things[0].deg = 0
        compare([.living], try open(RoomExport.json([plan.captured()])).floors[0].rooms)
    }

    func testEveryKindOfObject() throws {
        let kinds = CapturedRoom.Object.Category.allCases.map { String(describing: $0) }
        var plan = Plan.living
        plan.poly = [(0, 0), (9, 0), (9, 9), (0, 9)]
        plan.things = kinds.enumerated().map { .init(kind: $1, x: 1.5 + Double($0 % 4) * 2, z: 1.5 + Double($0 / 4) * 2, deg: 0, w: 0.7, h: 0.7, d: 0.7) }
        let items = try open(RoomExport.json([plan.captured()])).floors[0].rooms[0].items
        XCTAssertEqual(items.count, kinds.count)
        XCTAssertEqual(Set(items.map(\.name)), ["Sideboard", "Fridge", "Stove", "Bed", "Sink", "Washer/dryer", "Toilet", "Bathtub", "Oven", "Dishwasher", "Table", "Sofa", "Armchair", "Fireplace", "TV", "Stairs"])
    }

    func testPhotosOnlyWhenAsked() throws {
        let room = try Plan.living.captured()
        XCTAssertTrue(try RoomExport.json([room]).contains(#""photos":[]"#))
        XCTAssertTrue(try RoomExport.json([room], photos: ["abc"]).contains(#""photos":["abc"]"#))
    }
}

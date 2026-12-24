import XCTest
@testable import RoomMakeover

final class AddressTests: XCTestCase {
    func testAddresses() {
        for (typed, opens) in [
            (HouseAddress.live, HouseAddress.live),
            (" determined-okapi-225.convex.site ", HouseAddress.live),
            ("192.168.1.20:8787", "http://192.168.1.20:8787/?showroom"),
            ("http://localhost:8787/", "http://localhost:8787/?showroom"),
            ("https://example.com/?house=abc", "https://example.com/?house=abc"),
            ("http://example.com", nil), ("http://10.example.com", nil), ("https://a:b@example.com", nil), ("javascript:alert(1)", nil), ("file:///etc/hosts", nil), ("", nil),
        ] as [(String, String?)] { XCTAssertEqual(HouseAddress.url(typed)?.absoluteString, opens, typed) }
    }

    func testSameSite() {
        let live = URL(string: HouseAddress.live)
        XCTAssertTrue(HouseAddress.sameSite(live, URL(string: "https://determined-okapi-225.convex.site:443/workbench.html")))
        for other in ["http://determined-okapi-225.convex.site/", "https://convex.site/", "https://determined-okapi-225.convex.site.example.com/", "https://determined-okapi-225.convex.site:8443/"] { XCTAssertFalse(HouseAddress.sameSite(live, URL(string: other)), other) }
    }
}

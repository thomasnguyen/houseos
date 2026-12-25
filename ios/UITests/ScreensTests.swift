import XCTest

/// The screens a person sees without LiDAR. SHOTS: a folder for pictures. HOUSEOS_URL: the running site to open.
final class ScreensTests: XCTestCase {
    private let env = ProcessInfo.processInfo.environment
    private func shot(_ name: String) throws { if let dir = env["SHOTS"] { try XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: dir).appending(path: name + ".png")) } }

    func testFirstScreen() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-serverURL", ""]
        app.launch()
        XCTAssertTrue(app.buttons["Open HouseOS"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label CONTAINS 'no LiDAR sensor'")).firstMatch.exists)
        try shot("1-first-screen")
    }

    func testHouseAndNoLidar() throws {
        guard let url = env["HOUSEOS_URL"] else { throw XCTSkip("no HOUSEOS_URL") }
        let app = XCUIApplication()
        app.launchArguments = ["-serverURL", url]
        app.launch()
        XCTAssertTrue(app.webViews.buttons.firstMatch.waitForExistence(timeout: 30))
        sleep(8) // the house is drawn, and its opening has played
        try shot("2-house")
        let scan = app.buttons["Scan my home"]
        XCTAssertTrue(scan.waitForExistence(timeout: 15), "The scan control did not appear")
        scan.tap()
        let alert = app.alerts["This device can't scan"]
        guard alert.waitForExistence(timeout: 15) else {
            XCTFail("The no-LiDAR alert did not appear after tapping Scan. Accessibility hierarchy: \(app.debugDescription)")
            return
        }
        try shot("3-no-lidar")
        app.alerts.buttons["OK"].tap()
        app.buttons["Menu"].tap()
        XCTAssertTrue(app.buttons["Change address"].waitForExistence(timeout: 5))
        try shot("4-menu")
    }

    /// Nothing listens on this port.
    func testNoServer() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-serverURL", "http://localhost:8790/"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Can't open HouseOS"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.buttons["Change address"].exists)
        try shot("5-no-server")
    }
}

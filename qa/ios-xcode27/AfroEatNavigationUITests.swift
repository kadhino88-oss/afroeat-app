import XCTest

final class AfroEatNavigationUITests: XCTestCase {
    @MainActor func testColdStartsCartAndExplore() throws {
        continueAfterFailure = false
        // Fresh isolated simulator, not a personal device or existing session.
        let app = XCUIApplication(bundleIdentifier: "com.bkentreprise.afroeat")
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        func text(_ labels: [String]) -> XCUIElement {
            app.staticTexts.matching(NSPredicate(format: "label IN %@", labels)).firstMatch
        }
        // Limit approval to a single exact, app-specific URL handoff.
        // Unknown alerts are left untouched; the screenshot is retained on failure.
        func confirmDeepLinkIfPresent() -> Bool {
            let titles = [
                "Open in AfroEat?", "Open in “AfroEat”?", "Open in \"AfroEat\"?",
                "Ouvrir dans AfroEat ?", "Ouvrir dans « AfroEat » ?",
                "Ouvrir dans «\u{00a0}AfroEat\u{00a0}» ?"
            ]
            let titlePredicate = NSPredicate(format: "label IN[c] %@", titles)
            for owner in [springboard, app] {
                let candidates = owner.alerts.containing(.staticText, predicate: titlePredicate)
                guard candidates.count == 1 else { continue }
                let alert = candidates.firstMatch
                let opens = alert.buttons.matching(NSPredicate(format: "label IN %@", ["Open", "Ouvrir"]))
                let cancels = alert.buttons.matching(NSPredicate(format: "label IN %@", ["Cancel", "Annuler"]))
                guard alert.buttons.count == 2, opens.count == 1, cancels.count == 1,
                      opens.firstMatch.isHittable else { continue }
                opens.firstMatch.tap()
                return true
            }
            return false
        }
        func navigate(_ address: String, ready: () -> Bool) throws {
            let url = try XCTUnwrap(URL(string: address))
            app.open(url)
            let deadline = Date().addingTimeInterval(45)
            var confirmed = false
            repeat {
                if !confirmed { confirmed = confirmDeepLinkIfPresent() }
                if app.state == .runningForeground && !springboard.alerts.firstMatch.exists &&
                    !app.alerts.firstMatch.exists && ready() { return }
                RunLoop.current.run(until: Date().addingTimeInterval(0.5))
            } while Date() < deadline
            let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            attachment.name = "AfroEat navigation timeout"
            attachment.lifetime = .keepAlways
            add(attachment)
            XCTFail("Destination UI not verified: \(address)")
        }
        for _ in 0..<2 {
            app.terminate()
            app.launch()
            XCTAssertTrue(text(["Choose an area", "Choisir un espace"]).waitForExistence(timeout: 45), "Role selector missing")
            XCTAssertTrue(text(["Log in or sign up in the area that matches your activity.", "Connecte-toi ou inscris-toi dans le bloc qui correspond à ton activité."]).exists, "Role selector subtitle missing")
            XCTAssertEqual(app.state, .runningForeground)
        }
        try navigate("afroeat://cart") {
            text(["My cart", "Mon panier"]).exists && text(["Your cart is empty", "Ton panier est vide"]).exists
        }
        try navigate("afroeat://explore?q=poulet%20mafe") {
            let field = app.textFields.matching(NSPredicate(format: "label IN %@ OR placeholderValue IN %@", ["Search a dish, restaurant or cuisine...", "Rechercher un plat, un restaurant ou une cuisine..."], ["Search a dish, restaurant or cuisine...", "Rechercher un plat, un restaurant ou une cuisine..."])).firstMatch
            return field.exists && (field.value as? String) == "poulet mafe"
        }

        // Current source exposes radius controls as accessible buttons with
        // accessibilityState.selected. Assert actual selection, not OCR.
        for km in [5, 50] {
            let labels = ["Search within \(km) km", "Rechercher dans un rayon de \(km) km"]
            let button = app.buttons.matching(NSPredicate(format: "label IN %@", labels)).firstMatch
            for _ in 0..<6 where !button.isHittable {
                app.swipeUp()
            }
            XCTAssertTrue(button.waitForExistence(timeout: 15) && button.isHittable,
                          "Radius button missing: \(km)")
            button.tap()
            let selected = NSPredicate(format: "selected == true")
            let expectation = XCTNSPredicateExpectation(predicate: selected, object: button)
            XCTAssertEqual(XCTWaiter.wait(for: [expectation], timeout: 20), .completed,
                           "Radius selection not observed: \(km)")
        }
    }
}

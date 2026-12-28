import StoreKitTest
import XCTest

/// Walks through the app and takes the App Store pictures. The library pages come from the copy of the site that test/site.sh makes,
/// because the live library needs an account. testLiveSite opens the real website.
final class PhoneTests: XCTestCase {
    let app = XCUIApplication()
    override func setUp() { continueAfterFailure = false }
    private func start(_ site: String?, _ more: [String] = []) {
        app.launchArguments = (site.map { ["-site", $0] } ?? []) + ["-AppleLanguages", "(en-IN)", "-AppleLocale", "en_IN"] + more; app.launch()
        addUIInterruptionMonitor(withDescription: "notifications") { a in let b = a.buttons["Allow"]; if b.exists { b.tap(); return true }; return false }
    }
    private func picture(_ name: String) { let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
    private func text(_ s: String) -> XCUIElement { app.webViews.staticTexts.containing(NSPredicate(format: "label CONTAINS[c] %@", s)).firstMatch }
    private func wait(_ e: XCUIElement, _ what: String, _ t: TimeInterval = 40) { if !e.waitForExistence(timeout: t) { picture("FAIL " + what); XCTFail("Not shown: " + what) } }
    private func tab(_ n: String) { app.tabBars.buttons[n].firstMatch.tap() }

    private func add(_ name: String, _ court: String, _ no: String) {
        app.buttons["Add a hearing"].tap()
        let f = app.textFields["Case name"]; wait(f, "hearing form"); f.tap(); f.typeText(name)
        app.textFields["Court"].tap(); app.textFields["Court"].typeText(court)
        app.textFields["Case or CNR number"].tap(); app.textFields["Case or CNR number"].typeText(no)
    }

    func testLibraryHearingsAndCopies() {
        start("http://localhost:8123/index.html")
        wait(text("Often used"), "library"); picture("1-library")
        XCTAssertFalse(app.webViews.buttons["Menu"].exists, "the website's own header should be hidden")
        let q = app.webViews.searchFields.firstMatch; wait(q, "search box"); q.tap(); q.typeText("498A\n")
        wait(text("Results for"), "search results"); sleep(2); picture("2-search")
        let hit = app.webViews.links.containing(NSPredicate(format: "label CONTAINS[c] 'cruelty'")).firstMatch; wait(hit, "a result"); hit.tap()
        wait(app.buttons["Back"], "back button"); sleep(3); picture("3-section")

        app.buttons["Page options"].tap(); app.buttons["Save a copy to read offline"].tap()
        wait(app.alerts.firstMatch, "saved message", 20); XCTAssertTrue(app.alerts.firstMatch.label.hasPrefix("Saved."), app.alerts.firstMatch.label); app.alerts.buttons["OK"].tap()

        tab("Hearings"); wait(app.staticTexts["No coming hearings"], "empty hearings")
        add("Sample v. Example", "City Civil Court, Bengaluru", "OS 101/2026"); picture("5-hearing-form")
        app.buttons["Save"].tap(); sleep(2)
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Allow"]; if allow.waitForExistence(timeout: 8) { allow.tap() }
        for said in ["2 dates added.", "There are no new coming dates in your desk."] { // the second time, nothing is added twice
            app.buttons["Bring in dates from my desk"].tap(); wait(app.alerts.firstMatch, "desk message")
            XCTAssertEqual(app.alerts.firstMatch.label, said); app.alerts.buttons["OK"].tap()
        }
        wait(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'State v. Sample'")).firstMatch, "a hearing from the desk"); sleep(1); picture("4-hearings")

        tab("More"); wait(app.buttons["My account"], "more"); picture("6-more")
        app.buttons.containing(NSPredicate(format: "label CONTAINS 'Saved copies'")).firstMatch.tap()
        let copy = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Section 498A'")).firstMatch; wait(copy, "saved copy"); copy.tap()
        wait(app.staticTexts.containing(NSPredicate(format: "label CONTAINS 'The law may have changed'")).firstMatch, "copy"); sleep(2); picture("7-saved-copy")

        tab("Library"); tab("Library"); wait(text("Often used"), "library again")
        app.terminate(); start("http://localhost:8123/index.html"); tab("Hearings"); wait(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'State v. Sample'")).firstMatch, "hearing kept after closing")
    }

    func testQuestionBeforeAI() {
        start("http://localhost:8123/index.html"); wait(text("Often used"), "library")
        tab("More"); let c = app.buttons["Case study"].firstMatch; wait(c, "case study"); c.tap()
        let send = app.webViews.buttons["Prepare the brief"]; wait(send, "the test page"); send.tap()
        wait(app.alerts["Send your words to an AI service?"], "AI question"); picture("8-ai-question")
        app.alerts.buttons["Don’t allow"].tap(); wait(text("Answer 403"), "nothing sent after a no")
        send.tap(); wait(app.alerts["Send your words to an AI service?"], "asked again"); app.alerts.buttons["Allow"].tap(); wait(text("Answer 501"), "sent after a yes")
        send.tap(); XCTAssertFalse(app.alerts.firstMatch.waitForExistence(timeout: 4), "asked again after a yes")
    }

    func testBuyingThePlan() throws {
        // a pretend App Store with the plan in it, only for this test
        let shop = #"{"identifier":"8F1D2A10","nonRenewingSubscriptions":[{"displayPrice":"499","familyShareable":false,"internalID":"6A0E1C22","localizations":[{"description":"VakilIQ for 30 days","displayName":"VakilIQ, 30 days","locale":"en_US"}],"productID":"in.vrisama.vakiliq.days30","referenceName":"30 days","type":"NonRenewingSubscription"}],"products":[],"settings":{"_locale":"en_US","_storefront":"IND"},"subscriptionGroups":[],"version":{"major":3,"minor":0}}"#
        let f = FileManager.default.temporaryDirectory.appendingPathComponent("Shop.storekit"); try shop.write(to: f, atomically: true, encoding: .utf8)
        let store = try SKTestSession(contentsOf: f); store.resetToDefaultState(); store.clearTransactions(); store.disableDialogs = true
        start("http://localhost:8123/index.html?plan=1")
        let see = app.buttons["See the 30-day plan"]; wait(see, "plan button"); picture("12-plan-page"); see.tap()
        let buy = app.buttons.containing(NSPredicate(format: "label BEGINSWITH 'Buy 30 days for'")).firstMatch; wait(buy, "price"); XCTAssertTrue(buy.label.contains("499"), buy.label); picture("13-plan"); buy.tap()
        wait(app.alerts.firstMatch, "answer after paying"); XCTAssertEqual(app.alerts.firstMatch.label, "Payment received. 30 days were added to your account."); app.alerts.buttons["OK"].tap()
        wait(app.staticTexts["Your paid days end in 30 days."].firstMatch, "days added"); picture("14-paid")
        XCTAssertEqual(store.allTransactions().count, 1)
    }

    func testNoInternet() {
        start("http://localhost:8199/index.html"); wait(app.staticTexts["No internet"], "offline screen"); picture("9-offline")
    }

    func testLiveSite() {
        start(nil); wait(text("Sign in to open the law library"), "live sign-in", 120); picture("10-live-signin")
        tab("More"); let p = app.buttons["Privacy"].firstMatch; if !p.isHittable { app.swipeUp() }; p.tap(); wait(text("What we keep"), "live privacy page", 90); picture("11-live-privacy")
        wait(text("The iPhone app"), "the iPhone part of Privacy", 20); XCTAssertFalse(app.webViews.links["Price"].exists, "prices must not show in the app")
        tab("More"); app.swipeDown(); app.buttons["Training"].firstMatch.tap(); wait(text("Sign in"), "training asks to sign in")
    }
}

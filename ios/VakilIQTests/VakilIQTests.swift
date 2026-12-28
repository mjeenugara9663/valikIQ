import StoreKit
import StoreKitTest
import XCTest
@testable import VakilIQ

@MainActor final class VakilIQTests: XCTestCase {
    private var cal: Calendar { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "Asia/Kolkata")!; return c }
    private func at(_ d: Int, _ h: Int, _ m: Int = 0) -> Date { cal.date(from: DateComponents(year: 2027, month: 3, day: d, hour: h, minute: m))! }
    private func temp() -> URL { FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString) }

    func testRemindersEveningBeforeAndMorning() {
        var h = Hearing(); h.name = "A v. B"; h.date = at(10, 11)
        let p = Reminders.plan([h], now: at(1, 9), calendar: cal)
        XCTAssertEqual(p.map(\.at), [at(9, 18), at(10, 8)])
        XCTAssertEqual(p.map(\.title), ["Tomorrow: A v. B", "Today: A v. B"])
    }
    func testRemindersInThePastAreLeftOutAndSwitchesCount() {
        var h = Hearing(); h.name = "A"; h.date = at(10, 11)
        XCTAssertEqual(Reminders.plan([h], now: at(9, 19), calendar: cal).map(\.at), [at(10, 8)])
        XCTAssertTrue(Reminders.plan([h], now: at(10, 9), calendar: cal).isEmpty)
        h.remindMorning = false
        XCTAssertEqual(Reminders.plan([h], now: at(1, 9), calendar: cal).map(\.at), [at(9, 18)])
    }
    func testNoMoreThanSixtyAndSoonestFirst() {
        let l = (0..<50).map { i -> Hearing in var h = Hearing(); h.name = "\(i)"; h.date = cal.date(byAdding: .day, value: 50 - i, to: at(1, 11))!; return h }
        let p = Reminders.plan(l, now: at(1, 9), calendar: cal)
        XCTAssertEqual(p.count, 60); XCTAssertEqual(p.first?.at, at(1, 18)); XCTAssertEqual(p, p.sorted { $0.at < $1.at })
    }
    func testDeskDatesAreNotAddedTwiceAndAreKept() {
        let f = temp(), s = Hearings(file: f, reminds: false)
        let d = [Web.DeskDate(name: "X v. Y", next: "2099-01-05", court: "City Civil Court", no: "OS 1/2026"), Web.DeskDate(name: "Old", next: "2020-01-05", court: nil, no: nil), Web.DeskDate(name: "Bad", next: "soon", court: nil, no: nil)]
        XCTAssertEqual(s.bring(d), 1); XCTAssertEqual(s.bring(d), 0)
        XCTAssertEqual(Hearings(file: f, reminds: false).next.map(\.court), ["City Civil Court"])
        XCTAssertFalse(s.failed)
    }
    func testSavedCopies() throws {
        let dir = temp(), s = Saved(dir: dir)
        try s.add(title: "Section 35", pdf: Data("x".utf8)); let c = s.list[0]
        XCTAssertEqual(Saved(dir: dir).list.map(\.title), ["Section 35"])
        s.remove(c); XCTAssertFalse(FileManager.default.fileExists(atPath: s.url(c).path)); XCTAssertTrue(Saved(dir: dir).list.isEmpty)
    }
    /// Buys the plan in a pretend App Store, with the page of test/site.sh that acts as an account without days
    func testBuyingThePlanAddsDaysOnce() async throws {
        let store = try SKTestSession(contentsOf: URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../test/Shop.storekit").standardizedFileURL)
        store.resetToDefaultState(); store.clearTransactions(); store.disableDialogs = true
        let found = try await Product.products(for: [Plan.id]); XCTAssertEqual(found.map(\.price), [499])
        let plan = Plan.shared
        for _ in 0..<60 { await plan.look(); if plan.account?.state == "ended" { break }; try await Task.sleep(for: .seconds(2)) }
        XCTAssertEqual(plan.account?.state, "ended", "the page did not open: \(Web.site)")
        await plan.buy(); XCTAssertEqual(plan.note, "Payment received. 30 days were added to your account."); XCTAssertEqual(plan.account?.state, "paid")
        var left = 0; for await _ in StoreKit.Transaction.unfinished { left += 1 }; XCTAssertEqual(left, 0)
        XCTAssertEqual(store.allTransactions().count, 1)
    }
}

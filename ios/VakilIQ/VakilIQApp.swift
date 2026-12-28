import SwiftUI
import UserNotifications

@main
struct VakilIQApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    var body: some Scene { WindowGroup { RootView() } }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }
    // show a reminder even when the app is open
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions { [.banner, .sound, .list] }
    // tapping a reminder opens the hearings
    @MainActor func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async { Nav.shared.tab = .hearings }
}

enum Brand {
    static let green = Color(red: 16 / 255, green: 63 / 255, blue: 54 / 255)
    static let paper = Color(red: 252 / 255, green: 250 / 255, blue: 243 / 255)
    static let orange = Color(red: 197 / 255, green: 101 / 255, blue: 48 / 255)
    static let support = "support@vakiliq.com"
}

enum Tab: Int, CaseIterable {
    case library, judgments, plan, hearings, more
    var title: String { ["Library", "Judgments", "Case tools", "Hearings", "More"][rawValue] }
    var icon: String { ["books.vertical", "building.columns", "list.bullet.clipboard", "calendar", "ellipsis.circle"][rawValue] }
    /// The page of the website that this tab shows. Hearings and More are native screens.
    var route: String? { ["#/library", "#/judgments", "#/case-plan", nil, nil][rawValue] }
}

@MainActor final class Nav: ObservableObject {
    static let shared = Nav()
    @Published var tab: Tab = .library
    /// True while a page opened from More covers the More screen
    @Published var moreShowsPage = false
    func select(_ t: Tab) {
        let again = t == tab
        tab = t; moreShowsPage = false
        guard let r = t.route else { return }
        if again || !Web.shared.isIn(t) { Web.shared.open(r) }
    }
    func openFromMore(_ route: String) { tab = .more; moreShowsPage = true; Web.shared.open(route) }
}

struct RootView: View {
    @StateObject private var nav = Nav.shared
    @StateObject private var web = Web.shared
    @Environment(\.scenePhase) private var phase
    private var showsWeb: Bool { nav.tab.route != nil || (nav.tab == .more && nav.moreShowsPage) }
    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                // the web page stays alive behind the native screens, so nobody loses their place
                WebScreen(web: web).opacity(showsWeb ? 1 : 0).accessibilityHidden(!showsWeb).allowsHitTesting(showsWeb)
                if nav.tab == .hearings { HearingsView() }
                if nav.tab == .more && !nav.moreShowsPage { MoreView() }
            }
            TabBar(selected: nav.tab) { nav.select($0) }.fixedSize(horizontal: false, vertical: true)
        }
        .background(Brand.paper.ignoresSafeArea())
        .tint(Brand.green)
        .onAppear { Lock.shared.start(); Plan.shared.start() }
        .onChange(of: phase) { _, p in Lock.shared.phase(p) }
    }
}

struct TabBar: UIViewRepresentable {
    var selected: Tab
    var pick: (Tab) -> Void
    func makeCoordinator() -> C { C() }
    func makeUIView(context: Context) -> UITabBar {
        let b = UITabBar(); b.delegate = context.coordinator
        b.items = Tab.allCases.map { UITabBarItem(title: $0.title, image: UIImage(systemName: $0.icon), tag: $0.rawValue) }
        b.tintColor = UIColor(Brand.green)
        return b
    }
    func updateUIView(_ b: UITabBar, context: Context) { context.coordinator.pick = pick; b.selectedItem = b.items?[selected.rawValue] }
    final class C: NSObject, UITabBarDelegate {
        var pick: ((Tab) -> Void)?
        func tabBar(_ b: UITabBar, didSelect item: UITabBarItem) { if let t = Tab(rawValue: item.tag) { pick?(t) } }
    }
}

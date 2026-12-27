import SwiftUI
import LocalAuthentication

/// Covers the whole app, sheets too, until the person proves who they are. Off until it is turned on in More.
@MainActor final class Lock: ObservableObject {
    static let shared = Lock()
    @Published private(set) var asking = false
    private var window: UIWindow?
    private var locked = false
    private var on: Bool { UserDefaults.standard.bool(forKey: "lock") }

    func start() { guard on, !locked else { return }; locked = true; cover(); Task { await unlock() } }
    func phase(_ p: ScenePhase) {
        guard on else { return }
        switch p {
        case .background: locked = true; cover()
        case .inactive: if !asking { cover() } // hides client names in the app switcher
        case .active: if locked { Task { await unlock() } } else { uncover() }
        @unknown default: break
        }
    }
    func unlock() async {
        guard !asking else { return }
        if await prove("Open VakilIQ") { locked = false; uncover() }
    }
    /// Face ID, Touch ID or the iPhone's passcode
    func prove(_ why: String) async -> Bool {
        asking = true; defer { asking = false }
        return (try? await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: why)) ?? false
    }
    private func cover() {
        guard window == nil, let s = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first else { return }
        let w = UIWindow(windowScene: s); w.windowLevel = .alert + 1
        w.rootViewController = UIHostingController(rootView: LockView()); w.isHidden = false; window = w
    }
    private func uncover() { window?.isHidden = true; window = nil }
}

struct LockView: View {
    @ObservedObject private var lock = Lock.shared
    var body: some View {
        VStack(spacing: 22) {
            Image(systemName: "lock.fill").font(.system(size: 44))
            Text("VakilIQ is locked").font(.title2.weight(.semibold))
            Button("Unlock") { Task { await lock.unlock() } }.buttonStyle(.borderedProminent).tint(Brand.orange).disabled(lock.asking)
        }.foregroundStyle(Brand.paper).frame(maxWidth: .infinity, maxHeight: .infinity).background(Brand.green.ignoresSafeArea())
    }
}

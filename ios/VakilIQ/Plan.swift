import StoreKit
import SwiftUI

/// The 30-day plan, sold through Apple. The account on the website keeps the days: the app sends Apple's signed purchase to our server,
/// which checks the signature and adds the days. A purchase is marked as finished only after that, so none is lost.
@MainActor final class Plan: ObservableObject {
    static let shared = Plan()
    static let id = "in.vrisama.vakiliq.days30" // the same name is in supabase/functions/apple and in App Store Connect

    struct Account: Decodable, Equatable { var state: String; var line = ""; var email = "" }
    @Published private(set) var product: Product?
    @Published private(set) var account: Account?
    @Published private(set) var looking = false
    @Published private(set) var busy = false
    @Published var note: String?
    private var listener: Task<Void, Never>?
    private var sending: Set<UInt64> = []

    /// Purchases that arrive later, such as one that a parent approved or one made just before the app closed
    func start() {
        guard listener == nil else { return }
        listener = Task { for await v in StoreKit.Transaction.updates { _ = await deliver(v) } }
    }
    func look() async {
        looking = true; defer { looking = false }
        if product == nil { product = (try? await Product.products(for: [Self.id]))?.first }
        account = await Self.ask(Self.statusJS, [:]).flatMap { try? JSONDecoder().decode(Account.self, from: Data($0.utf8)) }
    }

    func buy() async {
        guard let product, !busy else { return }
        busy = true; defer { busy = false }
        // a purchase that is paid for but not counted yet goes first, so that nobody pays twice
        switch await deliverWaiting() {
        case .added: note = Self.opened; return
        case .no(let why): note = Self.words(why); return
        case .nothing: break
        }
        let r = await Self.call("start", nil)
        guard let who = r.who.flatMap(UUID.init(uuidString:)) else { note = Self.words(r.error ?? "network"); return }
        do {
            switch try await product.purchase(options: [.appAccountToken(who)]) {
            case .success(let v):
                switch await deliver(v) {
                case .no("network"), .no("server"), .no("database"): note = "Apple took the payment, but we could not reach VakilIQ. Your days will be added when you open the app with internet. Do not pay again."
                case .no(let why): note = Self.words(why)
                default: note = Self.opened
                }
            case .pending: note = "Apple is waiting for approval. Your days are added after that."
            case .userCancelled: break
            @unknown default: break
            }
        } catch { note = "The App Store could not complete the purchase. Try again later." }
    }
    func findPurchases() async {
        guard !busy else { return }
        busy = true; defer { busy = false }
        try? await AppStore.sync()
        var last = Sent.nothing
        for await v in StoreKit.Transaction.all where v.unsafePayloadValue.productID == Self.id && v.unsafePayloadValue.revocationDate == nil {
            let s = await deliver(v); if last != .added, s != .nothing { last = s }
        }
        switch last { case .added: note = Self.opened; case .no(let why): note = Self.words(why); case .nothing: note = "Every purchase we found is already counted." }
    }

    enum Sent: Equatable { case added, nothing, no(String) }
    @discardableResult func deliverWaiting() async -> Sent {
        var last = Sent.nothing
        for await v in StoreKit.Transaction.unfinished { let s = await deliver(v); if last != .added, s != .nothing { last = s } }
        return last
    }
    private func deliver(_ v: VerificationResult<StoreKit.Transaction>) async -> Sent {
        let t = v.unsafePayloadValue // our server checks Apple's signature itself
        guard t.productID == Self.id, !sending.contains(t.id) else { return .nothing }
        sending.insert(t.id); defer { sending.remove(t.id) }
        if t.revocationDate != nil { await t.finish(); return .nothing }
        let r = await Self.call("bought", v.jwsRepresentation)
        if let e = r.error { if e == "refunded" { await t.finish() }; return .no(e) }
        guard let added = r.added else { return .no("server") }
        await t.finish(); await look(); return added ? .added : .nothing
    }

    // MARK: our server, through the page that is signed in

    private struct Reply: Decodable { var who: String?; var added: Bool?; var error: String? }
    private static func call(_ step: String, _ purchase: String?) async -> Reply {
        guard let s = await ask(callJS, ["step": step, "purchase": purchase ?? ""]) else { return Reply(error: "network") }
        return (try? JSONDecoder().decode(Reply.self, from: Data(s.utf8))) ?? Reply(error: "server")
    }
    private static func ask(_ js: String, _ a: [String: Any]) async -> String? {
        try? await Web.shared.view.callAsyncJavaScript(js, arguments: a, in: nil, contentWorld: .page) as? String
    }
    private static let statusJS = """
    if (typeof SB === 'undefined') return null;
    if (!USER) return JSON.stringify({ state: 'out', line: '', email: '' });
    await loadPlan(); return JSON.stringify({ state: PLAN ? (planOver() ? 'ended' : PLAN.state) : '', line: planLine(), email: USER.email || '' });
    """
    private static let callJS = """
    if (typeof SB === 'undefined' || !SB) return JSON.stringify({ error: 'signin' });
    const { data } = await SB.auth.getSession(); if (!data.session) return JSON.stringify({ error: 'signin' });
    let r; try { r = await fetch(SITE.supabaseUrl + '/functions/v1/apple', { method: 'POST', headers: { Authorization: 'Bearer ' + data.session.access_token, apikey: SITE.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify(step === 'bought' ? { step, purchase } : { step }) }); } catch (e) { return JSON.stringify({ error: 'network' }); }
    const j = await r.json().catch(() => null); if (!r.ok || !j) return JSON.stringify({ error: j && typeof j.error === 'string' ? j.error : 'server' });
    if (j.added) { await loadPlan(); showPlan(); if (location.hash.startsWith('#/plan')) V.plan(); }
    return JSON.stringify(j);
    """
    private static let opened = "Payment received. 30 days were added to your account."
    private static func words(_ e: String) -> String {
        switch e {
        case "network": "We could not reach VakilIQ. Check your internet and try again."
        case "signin": "Sign in to your VakilIQ account first."
        case "nobody": "Confirm your email first, then try again."
        case "other": "This purchase belongs to another VakilIQ account. Sign in to the account that you used when you paid."
        case "refunded": "Apple has refunded this purchase, so its days were taken back."
        case "pretend": "This is a test purchase. It does not add days to this account."
        default: "VakilIQ is busy. Try again in a few minutes. If you have paid, your payment is safe."
        }
    }
}

struct PlanView: View {
    @ObservedObject private var plan = Plan.shared
    @Environment(\.dismiss) private var close
    private func open(_ route: String) { close(); Nav.shared.openFromMore(route) }
    var body: some View {
        List {
            if let a = plan.account, a.state != "out" {
                Section("Your account") {
                    Text(a.email)
                    Text(a.state == "admin" ? "You are an admin. Your account has no end date." : a.line.isEmpty ? "We could not check your plan." : a.line)
                }
            }
            if plan.account?.state == "out" {
                Section { Text("Sign in to see your plan or to buy one."); Button("Sign in") { open("#/signin") } }
            } else if plan.account?.state != "admin" {
                Section {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("VakilIQ for 30 days").font(.title3.bold())
                        if let p = plan.product { Text(p.displayPrice).font(.title2) }
                        Text("Law library, case diary, clients and fees, and 20 AI drafts. For one person. It works on the website too.")
                        Text("It does not renew by itself. If you still have days left, the 30 days are added after them.").foregroundStyle(.secondary)
                    }.padding(.vertical, 6)
                    if let p = plan.product, plan.account != nil {
                        Button { Task { await plan.buy() } } label: { HStack { Spacer(); if plan.busy { ProgressView().tint(.white) } else { Text("Buy 30 days for \(p.displayPrice)").bold() }; Spacer() }.padding(.vertical, 6) }
                            .buttonStyle(.borderedProminent).disabled(plan.busy)
                    } else if plan.looking { HStack { Spacer(); ProgressView(); Spacer() } } else {
                        Text("The plan cannot be bought right now. Check your internet.")
                        Button("Try again") { Task { await plan.look() } }
                    }
                }
                Section {
                    Button("Find a purchase I already made") { Task { await plan.findPurchases() } }.disabled(plan.busy)
                    Button("Terms") { open("#/terms") }
                    Button("Privacy") { open("#/privacy") }
                } footer: { Text("Apple takes the payment. Apple also decides on refunds, and takes requests at reportaproblem.apple.com.") }
            }
        }
        .scrollContentBackground(.hidden).background(Brand.paper).navigationTitle("Your plan").navigationBarTitleDisplayMode(.inline)
        .task { await plan.look(); await plan.deliverWaiting() }
        .alert(plan.note ?? "", isPresented: Binding(get: { plan.note != nil }, set: { if !$0 { plan.note = nil } })) { Button("OK") { } }
    }
}

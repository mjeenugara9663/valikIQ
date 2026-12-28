import SwiftUI
import PDFKit

struct MoreView: View {
    @AppStorage("lock") private var lock = false
    @AppStorage("aiConsent") private var ai = false
    @AppStorage("lang") private var lang = "en"
    @StateObject private var saved = Saved.shared
    @State private var wiping = false
    @State private var note: String?
    var body: some View {
        NavigationStack {
            List {
                Section {
                    page("My account", "person.crop.circle", "#/account")
                    NavigationLink { PlanView() } label: { Label("Your plan", systemImage: "checkmark.rectangle") }
                    page("My cases", "folder", "#/my-cases")
                    page("My desk", "tray.full", "#demo")
                    NavigationLink { SavedView() } label: { HStack { Label("Saved copies", systemImage: "arrow.down.doc"); Spacer(); Text("\(saved.list.count)").foregroundStyle(.secondary) } }
                }
                Section("Law") {
                    page("Old to new law", "arrow.left.arrow.right", "#/old-new")
                    page("Karnataka", "map", "#/karnataka")
                    page("Arrest, bail and court", "scalemass", "#/offences")
                    page("Time limits", "hourglass", "#/limitation")
                    page("Court forms", "doc.text", "#/forms")
                }
                Section("Work") {
                    page("Drafts", "square.and.pencil", "#/drafts")
                    page("Case study", "text.magnifyingglass", "#/case-study")
                    page("Training", "play.rectangle", "#/training")
                }
                Section {
                    Toggle(isOn: Binding(get: { lock }, set: { on in Task { if await Lock.shared.prove("Turn the app lock \(on ? "on" : "off")") { lock = on } else if on { note = "Set a passcode on your iPhone first, then try again." } } })) { Label("Lock with Face ID", systemImage: "faceid") }
                    Picker(selection: Binding(get: { lang }, set: { lang = $0; Web.shared.setLanguage($0) })) { Text("English").tag("en"); Text("ಕನ್ನಡ").tag("kn"); Text("हिन्दी").tag("hi") } label: { Label("Language of the pages", systemImage: "globe") }
                    Toggle(isOn: $ai) { Label("Allow AI drafts", systemImage: "sparkles") }
                    if !Hidden.all.isEmpty { Button { Hidden.all = []; note = "Hidden trainings can be opened again." } label: { Label("Show hidden trainings", systemImage: "eye") } }
                    Button(role: .destructive) { wiping = true } label: { Label("Delete hearings and copies from this iPhone", systemImage: "trash").foregroundStyle(.red) }
                } header: { Text("Settings") } footer: { Text("AI drafts send the words you type or add to AI Credits and Anthropic, outside India, when you press the button on a page that uses AI.") }
                Section {
                    page("Sources and limits", "checkmark.seal", "#/sources")
                    page("Privacy", "hand.raised", "#/privacy")
                    page("Terms", "doc.plaintext", "#/terms")
                    Button { Report.send(page: "More") } label: { Label("Contact and support", systemImage: "envelope") }
                    page("Delete my account", "person.crop.circle.badge.xmark", "#/account")
                } header: { Text("About") } footer: {
                    Text("VakilIQ is a research aid, not legal advice. AI drafts can be wrong, so an advocate must check each one. VakilIQ is independent of every government, court and Bar Council.\n\nVersion \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")")
                }
            }
            .scrollContentBackground(.hidden).background(Brand.paper).navigationTitle("More")
            .confirmationDialog("Delete every hearing and saved copy on this iPhone? This cannot be undone.", isPresented: $wiping, titleVisibility: .visible) { Button("Delete", role: .destructive) { Hearings.shared.removeAll(); Saved.shared.removeAll() } }
            .alert(note ?? "", isPresented: Binding(get: { note != nil }, set: { if !$0 { note = nil } })) { Button("OK") { } }
        }
    }
    private func page(_ t: String, _ icon: String, _ route: String) -> some View {
        Button { Nav.shared.openFromMore(route) } label: { HStack { Label(t, systemImage: icon); Spacer(); Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary) }.contentShape(Rectangle()) }.foregroundStyle(.primary)
    }
}

struct SavedCopy: Codable, Identifiable, Equatable { var id = UUID(); var title: String; var at = Date.now }

/// Pages kept as PDF files on this iPhone, encrypted by iOS while it is locked
@MainActor final class Saved: ObservableObject {
    static let shared = Saved()
    @Published private(set) var list: [SavedCopy] = []
    private let dir: URL
    private var index: URL { dir.appendingPathComponent("index.json") }
    init(dir: URL = URL.applicationSupportDirectory.appendingPathComponent("copies")) {
        self.dir = dir
        if let d = try? Data(contentsOf: index), let l = try? JSONDecoder().decode([SavedCopy].self, from: d) { list = l }
    }
    func url(_ c: SavedCopy) -> URL { dir.appendingPathComponent(c.id.uuidString + ".pdf") }
    func add(title: String, pdf: Data) throws {
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let c = SavedCopy(title: title); try pdf.write(to: url(c), options: [.atomic, .completeFileProtection])
        list.insert(c, at: 0); try write()
    }
    func remove(_ c: SavedCopy) { try? FileManager.default.removeItem(at: url(c)); list.removeAll { $0 == c }; try? write() }
    func removeAll() { list.forEach { try? FileManager.default.removeItem(at: url($0)) }; list = []; try? write() }
    private func write() throws { try JSONEncoder().encode(list).write(to: index, options: [.atomic, .completeFileProtection]) }
}

struct SavedView: View {
    @StateObject private var saved = Saved.shared
    @State private var find = ""
    private var shown: [SavedCopy] { find.isEmpty ? saved.list : saved.list.filter { $0.title.localizedCaseInsensitiveContains(find) } }
    var body: some View {
        List {
            ForEach(shown) { c in
                NavigationLink { CopyView(copy: c) } label: {
                    VStack(alignment: .leading, spacing: 3) { Text(c.title).font(.headline); Text("Saved " + c.at.formatted(date: .abbreviated, time: .omitted)).font(.subheadline).foregroundStyle(.secondary) }
                }
            }.onDelete { i in i.map { shown[$0] }.forEach(saved.remove) }
        }
        .overlay { if saved.list.isEmpty { ContentUnavailableView("No saved copies", systemImage: "arrow.down.doc", description: Text("Open a section or a judgment, press the page options button at the top, and choose “Save a copy to read offline”.")) } }
        .searchable(text: $find, prompt: "Find a saved copy")
        .scrollContentBackground(.hidden).background(Brand.paper).navigationTitle("Saved copies")
    }
}

struct CopyView: View {
    var copy: SavedCopy
    var body: some View {
        PDFPage(url: Saved.shared.url(copy)).ignoresSafeArea(edges: .bottom)
            .safeAreaInset(edge: .top) { Text("Copy saved on " + copy.at.formatted(date: .long, time: .omitted) + ". The law may have changed since.").font(.footnote).frame(maxWidth: .infinity).padding(8).background(Brand.paper) }
            .navigationTitle(copy.title).navigationBarTitleDisplayMode(.inline)
            .toolbar { ShareLink(item: Saved.shared.url(copy)) }
    }
}

struct PDFPage: UIViewRepresentable {
    var url: URL
    func makeUIView(context: Context) -> PDFView { let v = PDFView(); v.autoScales = true; v.backgroundColor = UIColor(Brand.paper); v.document = PDFDocument(url: url); return v }
    func updateUIView(_ v: PDFView, context: Context) { }
}

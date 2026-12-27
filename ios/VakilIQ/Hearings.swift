import SwiftUI
import UserNotifications

struct Hearing: Codable, Identifiable, Equatable {
    var id = UUID()
    var name = ""
    var court = ""
    var number = ""
    var notes = ""
    /// The day and the time. Without a set time, only the day counts.
    var date = Calendar.current.date(bySettingHour: 10, minute: 30, second: 0, of: Calendar.current.date(byAdding: .day, value: 1, to: .now)!)!
    var hasTime = true
    var remindEvening = true
    var remindMorning = true
    /// Set when it was brought in from the desk, so that it is not added twice
    var desk: String?
    var isPast: Bool { date < Calendar.current.startOfDay(for: .now) }
}

/// Hearings are kept only on this iPhone, encrypted by iOS while it is locked.
@MainActor final class Hearings: ObservableObject {
    static let shared = Hearings()
    @Published private(set) var list: [Hearing] = []
    @Published var failed = false
    private let file: URL
    private let reminds: Bool
    init(file: URL = URL.applicationSupportDirectory.appendingPathComponent("hearings.json"), reminds: Bool = true) {
        self.file = file; self.reminds = reminds
        if let d = try? Data(contentsOf: file), let l = try? JSONDecoder().decode([Hearing].self, from: d) { list = l }
    }
    var next: [Hearing] { list.filter { !$0.isPast }.sorted { $0.date < $1.date } }
    var past: [Hearing] { list.filter(\.isPast).sorted { $0.date > $1.date } }
    func save(_ h: Hearing) { if let i = list.firstIndex(where: { $0.id == h.id }) { list[i] = h } else { list.append(h) }; write() }
    func remove(_ h: Hearing) { list.removeAll { $0.id == h.id }; write() }
    func removeAll() { list = []; write() }

    /// Adds the desk's coming dates that are not here yet. Returns how many were added.
    func bring(_ dates: [Web.DeskDate]) -> Int {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        var n = 0
        for d in dates {
            let key = d.name + "|" + d.next
            guard let day = f.date(from: d.next), day >= Calendar.current.startOfDay(for: .now), !list.contains(where: { $0.desk == key }) else { continue }
            var h = Hearing(); h.name = d.name; h.court = d.court ?? ""; h.number = d.no ?? ""; h.date = day; h.hasTime = false; h.desk = key
            list.append(h); n += 1
        }
        if n > 0 { write() }
        return n
    }

    private func write() {
        do {
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(list).write(to: file, options: [.atomic, .completeFileProtection]); failed = false
        } catch { failed = true }
        if reminds { Task { await Reminders.refresh(list) } }
    }
}

enum Reminders {
    struct Item: Equatable { let id: String; let at: Date; let title: String; let body: String }
    /// Six in the evening before, and eight on the morning of the hearing. iOS keeps at most 64, so the soonest 60 are set.
    static func plan(_ list: [Hearing], now: Date = .now, calendar c: Calendar = .current) -> [Item] {
        list.flatMap { h -> [Item] in
            let day = c.startOfDay(for: h.date), place = h.court.isEmpty ? "" : " " + h.court + "."
            let time = h.hasTime ? " at " + h.date.formatted(date: .omitted, time: .shortened) : ""
            var r: [Item] = []
            if h.remindEvening, let e = c.date(byAdding: .day, value: -1, to: day).flatMap({ c.date(bySettingHour: 18, minute: 0, second: 0, of: $0) }) { r.append(Item(id: h.id.uuidString + "-e", at: e, title: "Tomorrow: " + h.name, body: "Hearing tomorrow" + time + "." + place)) }
            if h.remindMorning, let m = c.date(bySettingHour: 8, minute: 0, second: 0, of: day) { r.append(Item(id: h.id.uuidString + "-m", at: m, title: "Today: " + h.name, body: "Hearing today" + time + "." + place)) }
            return r
        }.filter { $0.at > now }.sorted { $0.at < $1.at }.prefix(60).map { $0 }
    }
    static func refresh(_ list: [Hearing]) async {
        let c = UNUserNotificationCenter.current(); let items = plan(list)
        c.removeAllPendingNotificationRequests()
        guard !items.isEmpty, await allowed(ask: true) else { return }
        for i in items {
            let n = UNMutableNotificationContent(); n.title = i.title; n.body = i.body; n.sound = .default
            let when = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: i.at)
            try? await c.add(UNNotificationRequest(identifier: i.id, content: n, trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false)))
        }
    }
    static func allowed(ask: Bool) async -> Bool {
        let c = UNUserNotificationCenter.current()
        switch await c.notificationSettings().authorizationStatus {
        case .authorized, .provisional, .ephemeral: return true
        case .notDetermined: return ask ? (try? await c.requestAuthorization(options: [.alert, .sound])) ?? false : false
        default: return false
        }
    }
}

struct HearingsView: View {
    @StateObject private var store = Hearings.shared
    @State private var editing: Hearing?
    @State private var note: String?
    @State private var remindersOff = false
    @Environment(\.scenePhase) private var phase
    var body: some View {
        NavigationStack {
            List {
                if store.failed { Label("The last change could not be saved. Check that your iPhone has free space.", systemImage: "exclamationmark.triangle").foregroundStyle(Brand.orange) }
                if remindersOff && !store.next.isEmpty {
                    Section {
                        Label("Reminders are off for VakilIQ, so you will not be told about these dates.", systemImage: "bell.slash")
                        Button("Turn on in Settings") { UIApplication.shared.open(URL(string: UIApplication.openNotificationSettingsURLString)!) }
                    }
                }
                if store.next.isEmpty {
                    Section { VStack(alignment: .leading, spacing: 8) {
                        Text("No coming hearings").font(.headline)
                        Text("Add a date and your iPhone reminds you the evening before and that morning.").foregroundStyle(.secondary)
                    }.padding(.vertical, 6) }
                } else { Section("Coming up") { ForEach(store.next) { row($0) }.onDelete { i in i.map { store.next[$0] }.forEach(store.remove) } } }
                Section {
                    Button { bring() } label: { Label("Bring in dates from my desk", systemImage: "tray.and.arrow.down") }
                } footer: { Text("Copies the coming dates you keep in your VakilIQ desk. Hearings are kept only on this iPhone. Always check the date on the court’s own cause list.") }
                if !store.past.isEmpty { Section("Past") { ForEach(store.past) { row($0) }.onDelete { i in i.map { store.past[$0] }.forEach(store.remove) } } }
            }
            .scrollContentBackground(.hidden).background(Brand.paper)
            .navigationTitle("Hearings")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button { editing = Hearing() } label: { Image(systemName: "plus") }.accessibilityLabel("Add a hearing") } }
            .sheet(item: $editing) { HearingForm(h: $0, isNew: !store.list.contains($0)) }
            .alert(note ?? "", isPresented: Binding(get: { note != nil }, set: { if !$0 { note = nil } })) { Button("OK") { } }
            .task(id: store.list) { await check() }
            .onChange(of: phase) { _, p in if p == .active { Task { await check() } } }
        }
    }
    private func check() async { remindersOff = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .denied }
    private func row(_ h: Hearing) -> some View {
        Button { editing = h } label: {
            HStack(alignment: .top, spacing: 14) {
                VStack(spacing: 0) {
                    Text(h.date.formatted(.dateTime.day())).font(.title2.weight(.semibold))
                    Text(h.date.formatted(.dateTime.month(.abbreviated))).font(.caption)
                }.foregroundStyle(h.isPast ? Color.secondary : Brand.orange).frame(width: 44)
                VStack(alignment: .leading, spacing: 3) {
                    Text(h.name).font(.headline).foregroundStyle(.primary)
                    let s = [h.hasTime ? h.date.formatted(date: .omitted, time: .shortened) : "", h.court, h.number].filter { !$0.isEmpty }.joined(separator: ", ")
                    if !s.isEmpty { Text(s).font(.subheadline).foregroundStyle(.secondary) }
                }
            }
            .contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityElement(children: .combine)
    }
    private func bring() {
        Task {
            do {
                let n = store.bring(try await Web.shared.deskDates())
                note = n == 0 ? "There are no new coming dates in your desk." : n == 1 ? "1 date added." : "\(n) dates added."
            } catch Web.DeskError.signedOut { note = "Sign in first, under More, My account." } catch { note = "Your desk is not open yet. Check your internet and try again." }
        }
    }
}

struct HearingForm: View {
    @State var h: Hearing
    var isNew: Bool
    @Environment(\.dismiss) private var dismiss
    @FocusState private var focus: Bool
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Case name", text: $h.name).focused($focus)
                    TextField("Court", text: $h.court)
                    TextField("Case or CNR number", text: $h.number)
                }
                Section {
                    DatePicker("Date", selection: $h.date, displayedComponents: h.hasTime ? [.date, .hourAndMinute] : .date)
                    Toggle("Set a time", isOn: $h.hasTime)
                }
                Section("Remind me") {
                    Toggle("The evening before, 6 pm", isOn: $h.remindEvening)
                    Toggle("That morning, 8 am", isOn: $h.remindMorning)
                }
                Section("Notes") { TextField("What to carry, what to ask for", text: $h.notes, axis: .vertical).lineLimit(3...8) }
                if !isNew { Button("Delete this hearing", role: .destructive) { Hearings.shared.remove(h); dismiss() } }
            }
            .navigationTitle(isNew ? "Add a hearing" : "Hearing").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { Hearings.shared.save(h); dismiss() }.disabled(h.name.trimmingCharacters(in: .whitespaces).isEmpty) }
            }
            .onAppear { focus = isNew }
        }.tint(Brand.green)
    }
}

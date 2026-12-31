// Top-ups: extra AI drafts or case plans, paid by Razorpay. A copy of the pay function with its own list of links. Makes a payment link for the signed-in person, and later asks Razorpay itself whether that link was paid.
// Nothing the browser says about a payment is trusted. The Razorpay keys are read from the project's secrets and are never sent out or logged.
const env = (k: string, d = "") => Deno.env.get(k) || d;
const DBURL = env("SUPABASE_URL"), SERVICE = JSON.parse(env("SUPABASE_SECRET_KEYS", "{}")).default || "", SITES = env("SITE_ORIGIN", "https://vakiliq.com,https://vakiliq.vrisama.in").split(",").map((s) => s.trim()).filter(Boolean), API = "https://api.razorpay.com/v1";
const ID = env("RAZORPAY_KEY_ID").trim(), SECRET = env("RAZORPAY_KEY_SECRET").trim();
// How many a top-up gives and its price are in the table private.ai_terms.
const NAME: Record<string, string> = { draft: "extra AI drafts", plan: "extra AI case plans" };
const siteOf = (req: Request) => { const o = req.headers.get("Origin") || ""; return SITES.includes(o) ? o : SITES[0]; }; // the real site first, then the test site
const HEAD = { "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Vary": "Origin", "Content-Type": "application/json", "Cache-Control": "no-store" };
const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: HEAD });
class Stop extends Error { constructor(public code: string, public status = 400) { super(code); } }

const rpc = async (fn: string, args: unknown) => {
  const r = await fetch(`${DBURL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SERVICE, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Stop(j?.code === "P0001" ? j.message : "database", j?.code === "P0001" ? 403 : 502);
  return j;
};
const person = async (req: Request) => {
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer \S+$/.test(auth)) throw new Stop("signin", 401);
  const r = await fetch(`${DBURL}/auth/v1/user`, { headers: { apikey: SERVICE, Authorization: auth } });
  const u = r.ok ? await r.json() : null;
  if (!u?.id || u.is_anonymous) throw new Stop("signin", 401);
  return u.id as string;
};
const razor = async (path: string, body?: unknown) => {
  const r = await fetch(API + path, { method: body ? "POST" : "GET", signal: AbortSignal.timeout(15_000), headers: { Authorization: "Basic " + btoa(`${ID}:${SECRET}`), "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }).catch(() => { throw new Stop("razorpay", 502); });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) { console.error("Razorpay answered", r.status, j?.error?.code || "", String(j?.error?.description || "").slice(0, 200)); throw new Stop(r.status === 401 ? "paykey" : "razorpay", 502); }
  return j;
};
type Link = { id: string; url: string; kind: string; qty: number; paise: number; fresh: boolean };
// Asks Razorpay about each open link of this person. Returns true if one has been paid.
async function check(who: string, links: Link[]) {
  let paid = ""; const open: Link[] = [];
  for (const l of links) {
    const p = await razor(`/payment_links/${l.id}`);
    if (p.status === "paid" && p.currency === "INR" && p.amount === l.paise && p.amount_paid >= l.paise && p.notes?.user === who && p.notes?.topup === l.kind) {
      const list = Array.isArray(p.payments) ? p.payments : p.payments ? [p.payments] : [];
      await rpc("topup_done", { link: l.id, payment: String(list.find((x: Record<string, unknown>) => x?.status === "captured")?.payment_id || l.id) }); paid = l.kind;
    } else if (p.status === "expired" || p.status === "cancelled") await rpc("topup_closed", { link: l.id });
    else open.push(l);
  }
  return { paid, open };
}
// Test keys take pretend payments, which would open real accounts for nothing. So only live keys are used. This names a missing secret, never its value.
function missing() {
  const why = ID.startsWith("rzp_test_") ? "live key, this is a test key" : !ID ? "RAZORPAY_KEY_ID" : !SECRET ? "RAZORPAY_KEY_SECRET" : !ID.startsWith("rzp_live_") ? "RAZORPAY_KEY_ID does not start with rzp_live_" : "";
  if (why) console.error("Razorpay keys:", why, "Names saved:", Object.keys(Deno.env.toObject()).filter((k) => /r[az]+o?r?p/i.test(k)).map((k) => JSON.stringify(k.slice(0, 22))).join(" ") || "none like it");
  return why;
}
// Asks Razorpay whether it accepts the keys, at most once in a minute. Reads nothing about any payment.
let seen = { at: 0, why: "" };
async function ready() {
  const none = missing(); if (none) return none;
  if (Date.now() - seen.at > 60_000) seen = { at: Date.now(), why: await razor("/payments?count=1").then(() => "", (e) => e instanceof Stop ? e.code : "razorpay") };
  return seen.why;
}
Deno.serve(async (req) => { const r = await answer(req); r.headers.set("Access-Control-Allow-Origin", siteOf(req)); return r; });
async function answer(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: HEAD });
  try {
    if (req.method === "GET") { const why = await ready(); return say(200, { ready: !why, why }); }
    if (req.method !== "POST") throw new Stop("method", 405);
    const none = missing(); if (none) return say(503, { error: "nokey", missing: none });
    const who = await person(req), b = await req.json().catch(() => null), me = await rpc("topup_open", { who });
    if (b?.step !== "start" && b?.step !== "check") throw new Stop("step");
    const { paid, open } = await check(who, me.links);
    if (b.step === "check" || paid) return say(200, { paid });
    const kind = b.kind === "plan" ? "plan" : b.kind === "draft" ? "draft" : "", pack = me.packs[kind]; if (!pack) throw new Stop("step");
    if (me.may !== "yes") throw new Stop(me.may, 403);
    const again = open.find((l) => l.fresh && l.kind === kind && l.qty === pack.qty && l.paise === pack.paise); if (again) return say(200, { url: again.url });
    if (me.today >= 10) throw new Stop("tries", 429);
    const what = `VakilIQ top-up, ${pack.qty} ${NAME[kind]}`;
    const p = await razor("/payment_links/", { amount: pack.paise, currency: "INR", accept_partial: false, description: what, expire_by: Math.floor(Date.now() / 1000) + 86_400, reference_id: crypto.randomUUID(), customer: { name: me.name || "Advocate", email: me.email }, notify: { sms: false, email: false }, reminder_enable: false, notes: { user: who, topup: kind, what }, callback_url: siteOf(req) + "/", callback_method: "get" });
    if (!/^plink_/.test(p.id) || !/^https:\/\//.test(p.short_url)) throw new Stop("razorpay", 502);
    await rpc("topup_new", { who, link: p.id, link_url: p.short_url, what: kind, how_many: pack.qty, amount: pack.paise });
    return say(200, { url: p.short_url });
  } catch (e) {
    if (e instanceof Stop) return say(e.status, { error: e.code });
    console.error("Top-up failed", e instanceof Error ? e.message : ""); return say(500, { error: "razorpay" });
  }
}

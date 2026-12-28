// The 30-day plan bought inside the iPhone app. The app sends the purchase that Apple signed, and Apple itself sends word of a refund.
// Nothing the app says is trusted unless Apple's signature is on it. No key or secret of Apple is needed here.
// Turn off "Verify JWT" for this function: Apple's own messages carry no sign-in. People are checked below.
import { signedByApple } from "./signed.ts";
const env = (k: string, d = "") => Deno.env.get(k) || d;
const DBURL = env("SUPABASE_URL"), SERVICE = JSON.parse(env("SUPABASE_SECRET_KEYS", "{}")).default || "", SITES = env("SITE_ORIGIN", "https://vakiliq.com,https://vakiliq.vrisama.in").split(",").map((s) => s.trim()).filter(Boolean);
const APP = "in.vrisama.vakiliq", PLAN = "in.vrisama.vakiliq.days30"; // the same names are in ios/VakilIQ/Plan.swift and in App Store Connect
// TestFlight and Apple's reviewer pay with pretend money. Only the accounts named in this secret (emails, with commas) get days for that.
const TESTERS = env("APPLE_TEST_ACCOUNTS").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const HEAD = { "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin", "Content-Type": "application/json", "Cache-Control": "no-store" };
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
Deno.serve(async (req) => { const r = await answer(req), o = req.headers.get("Origin") || ""; r.headers.set("Access-Control-Allow-Origin", SITES.includes(o) ? o : SITES[0]); return r; });
async function answer(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: HEAD });
  try {
    if (req.method !== "POST") throw new Stop("method", 405);
    const b = await req.json().catch(() => null);
    if (b?.signedPayload) return await fromApple(b.signedPayload);
    const who = await person(req), me = await rpc("pay_open", { who }), tester = TESTERS.includes(String(me.email).toLowerCase());
    if (b?.step === "start") return say(200, { who }); // the app asks this before it lets anyone pay
    if (b?.step !== "bought") throw new Stop("step");
    const t = await signedByApple(b.purchase);
    if (!t || t.bundleId !== APP || t.productId !== PLAN || !/^\d{1,40}$/.test(String(t.transactionId))) throw new Stop("purchase");
    if (t.environment !== "Production" && !(t.environment === "Sandbox" && tester)) throw new Stop("pretend", 403);
    if (String(t.appAccountToken || "").toLowerCase() !== who.toLowerCase()) throw new Stop("other", 403);
    if (t.revocationDate) throw new Stop("refunded", 403);
    return say(200, { added: await rpc("apple_done", { who, sale: String(t.transactionId), pretend: t.environment !== "Production" }) });
  } catch (e) {
    if (e instanceof Stop) return say(e.status, { error: e.code });
    console.error("Apple purchase failed", e instanceof Error ? e.message : ""); return say(500, { error: "server" });
  }
}
// App Store Server Notifications, version 2. Only refunds matter here: the app itself brings each purchase. Any answer but 200 makes Apple try again later.
async function fromApple(text: unknown) {
  const n = await signedByApple(text), d = n?.data as Record<string, unknown> | undefined;
  if (!n) throw new Stop("notapple", 403);
  if ((n.notificationType !== "REFUND" && n.notificationType !== "REVOKE") || d?.bundleId !== APP) return say(200, {});
  const t = await signedByApple(d.signedTransactionInfo);
  if (!t) throw new Stop("notapple", 403);
  if (t.productId === PLAN && /^\d{1,40}$/.test(String(t.transactionId))) await rpc("apple_back", { sale: String(t.transactionId) });
  return say(200, {});
}

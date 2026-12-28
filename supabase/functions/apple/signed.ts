// Reads a text signed by the App Store (a JWS), after checking that Apple really signed it.
// The text carries three certificates: Apple's root, one below it, and the one that signed. The root is recognised by its fingerprint.
import * as x509 from "npm:@peculiar/x509@1.14.0";
x509.cryptoProvider.set(crypto);
export const APPLE_ROOT = "63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179"; // Apple Root CA - G3, SHA-256
const LEAF = "1.2.840.113635.100.6.11.1", MIDDLE = "1.2.840.113635.100.6.2.1"; // Apple's marks for App Store signing certificates
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const json = (s: string) => JSON.parse(new TextDecoder().decode(bytes(s)));

export async function signedByApple(text: unknown, root = APPLE_ROOT): Promise<Record<string, unknown> | null> {
  try {
    if (typeof text !== "string" || text.length > 60_000) return null;
    const [h, p, s, more] = text.split("."); if (!s || more !== undefined) return null;
    const head = json(h), body = json(p);
    if (head.alg !== "ES256" || !Array.isArray(head.x5c) || head.x5c.length !== 3) return null;
    const [leaf, middle, top] = head.x5c.map((c: string) => new x509.X509Certificate(bytes(c)));
    if (hex(await crypto.subtle.digest("SHA-256", top.rawData)) !== root) return null;
    if (!leaf.getExtension(LEAF) || !middle.getExtension(MIDDLE)) return null;
    if (!middle.getExtension(x509.BasicConstraintsExtension)?.ca) return null;
    const at = new Date(Number(body.signedDate)); // a purchase can arrive long after it was signed, so the certificates must be valid on that day
    if (isNaN(+at) || +at > Date.now() + 300_000) return null;
    for (const c of [leaf, middle, top]) if (at < c.notBefore || at > c.notAfter) return null;
    if (leaf.issuer !== middle.subject || middle.issuer !== top.subject) return null;
    if (!(await leaf.verify({ publicKey: middle.publicKey, signatureOnly: true })) || !(await middle.verify({ publicKey: top.publicKey, signatureOnly: true }))) return null;
    const key = await crypto.subtle.importKey("spki", leaf.publicKey.rawData, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, bytes(s), new TextEncoder().encode(`${h}.${p}`)) ? body : null;
  } catch { return null; }
}

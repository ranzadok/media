// תגיד · store-verify (קובץ אחד להדבקה בלוח הבקרה של Supabase)
import { SignJWT, importPKCS8 } from "npm:jose@5";
import { createClient } from "npm:@supabase/supabase-js@2";

// תגיד · עזרים משותפים ל-Grow
const GROW_BASE = Deno.env.get("GROW_BASE") ?? "https://sandbox.meshulam.co.il/api/light/server/1.0";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Grow שולחת לפעמים form-data עם מפתחות כמו data[customFields][cField1], ולפעמים JSON. הופכים הכול לאובייקט שטוח.
async function readBody(req: Request): Promise<Record<string, string>> {
  const ct = req.headers.get("content-type") ?? "";
  const flat: Record<string, string> = {};
  const walk = (o: unknown, prefix = "") => {
    if (o && typeof o === "object") for (const [k, v] of Object.entries(o as Record<string, unknown>)) walk(v, prefix ? `${prefix}[${k}]` : k);
    else if (prefix) flat[prefix] = o == null ? "" : String(o);
  };
  if (ct.includes("application/json")) walk(await req.json().catch(() => ({})));
  else { const fd = await req.formData().catch(() => null); if (fd) for (const [k, v] of fd.entries()) flat[k] = String(v); }
  return flat;
}
// מחפש ערך לפי שם שדה, בכל רמה (data[x], data[customFields][x], x)
function pick(f: Record<string, string>, ...names: string[]): string {
  for (const n of names) for (const [k, v] of Object.entries(f)) {
    if (v === "" ) continue;
    if (k === n || k.endsWith(`[${n}]`)) return v;
  }
  return "";
}
async function growPost(path: string, params: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") fd.append(k, v);
  const r = await fetch(`${GROW_BASE}/${path}`, { method: "POST", body: fd });
  const text = await r.text();
  try { return JSON.parse(text); } catch { return { raw: text, httpStatus: r.status }; }
}

// מה ההודעה מ-Grow אומרת: תשלום ראשון / תוספת / חיוב חודשי / חיוב שנכשל
function classify(f: Record<string, string>) {
  const business = pick(f, "cField1") || null;
  const meta = pick(f, "cField2");
  const regular = pick(f, "directDebitId", "recurringDebitId", "regular_payment_id", "regularPaymentId") || null;
  const tx = pick(f, "transactionId", "transactionCode", "asmachta") || null;
  const amount = Number(pick(f, "sum", "paymentSum") || 0);
  const failed = !!pick(f, "error_message", "charges_attempts") && !pick(f, "transactionId", "transactionCode");
  const okStatus = (pick(f, "status") || "1") === "1" && !pick(f, "err");
  let kind = "renewal", plan: string | null = null, period: string | null = null;
  if (failed) kind = "failed";
  else if (business && meta) { const [k, p, per] = meta.split("_"); kind = k === "extra" ? "extra" : "first"; plan = p !== "x" ? p : null; period = per || "m"; }
  return { business, regular, tx, amount, kind, plan, period, ignore: !okStatus && kind !== "failed" };
}

// תגיד · אימות רכישות בתוך האפליקציה מול אפל וגוגל
// כל אימות נעשה בפנייה ישירה לשרתי אפל/גוגל עם מפתח שלנו, כך שאי אפשר לזייף רכישה מהטלפון.

const BUNDLE = "studio.ryk.tagid";
const env = (k: string) => Deno.env.get(k) ?? "";
const b64urlJson = (part: string) => JSON.parse(new TextDecoder().decode(
  Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=")), c => c.charCodeAt(0))));
const jwsPayload = (jws: string) => b64urlJson(jws.split(".")[1] ?? "");

type StoreTx = { store: "apple" | "google"; productId: string; originalId: string; txId: string;
  expires: Date | null; active: boolean; account: string | null; amount: number | null; raw: unknown };

// ---------- Apple: App Store Server API ----------
async function appleToken() {
  const key = await importPKCS8(env("APPLE_IAP_KEY").replace(/\\n/g, "\n"), "ES256");
  return await new SignJWT({ bid: BUNDLE })
    .setProtectedHeader({ alg: "ES256", kid: env("APPLE_IAP_KEY_ID"), typ: "JWT" })
    .setIssuer(env("APPLE_ISSUER_ID")).setIssuedAt().setExpirationTime("15m").setAudience("appstoreconnect-v1")
    .sign(key);
}
async function appleTransaction(transactionId: string): Promise<StoreTx> {
  const token = await appleToken();
  let res: Response | null = null;
  for (const host of ["https://api.storekit.itunes.apple.com", "https://api.storekit-sandbox.itunes.apple.com"]) {
    res = await fetch(`${host}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status !== 404) break;   // לא נמצא בייצור? כנראה רכישת בדיקה (sandbox)
  }
  if (!res || !res.ok) throw new Error(`apple_${res?.status}`);
  const t = jwsPayload((await res.json()).signedTransactionInfo);
  if (t.bundleId !== BUNDLE) throw new Error("apple_wrong_bundle");
  const expires = t.expiresDate ? new Date(Number(t.expiresDate)) : null;
  return { store: "apple", productId: t.productId, originalId: String(t.originalTransactionId), txId: String(t.transactionId),
    expires, active: !t.revocationDate && !!expires && expires.getTime() > Date.now(),
    account: t.appAccountToken ?? null, amount: t.price != null ? Number(t.price) / 1000 : null, raw: t };
}

// ---------- Google: Play Developer API ----------
async function googleAccessToken() {
  const sa = JSON.parse(env("GOOGLE_SA_JSON") || "{}");
  const key = await importPKCS8(sa.private_key, "RS256");
  const jwt = await new SignJWT({ scope: "https://www.googleapis.com/auth/androidpublisher" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" }).setIssuer(sa.client_email).setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt().setExpirationTime("15m").sign(key);
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) });
  if (!r.ok) throw new Error(`google_auth_${r.status}`);
  return (await r.json()).access_token as string;
}
async function googleSubscription(purchaseToken: string): Promise<StoreTx> {
  const at = await googleAccessToken();
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${BUNDLE}/purchases`;
  const r = await fetch(`${base}/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`, { headers: { Authorization: `Bearer ${at}` } });
  if (!r.ok) throw new Error(`google_${r.status}`);
  const s = await r.json();
  const li = (s.lineItems ?? [])[0] ?? {};
  const expires = li.expiryTime ? new Date(li.expiryTime) : null;
  const state = String(s.subscriptionState ?? "");
  const active = ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED"].includes(state)
    && !!expires && expires.getTime() > Date.now();   // בוטל = לא יתחדש, אבל פעיל עד סוף התקופה
  // גוגל מבטלת רכישה שלא אושרה תוך 3 ימים
  if (s.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING" && li.productId) {
    await fetch(`${base}/subscriptions/${li.productId}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`,
      { method: "POST", headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
  }
  return { store: "google", productId: li.productId, originalId: purchaseToken,
    txId: `${purchaseToken.slice(-24)}:${li.expiryTime ?? ""}`, expires, active,
    account: s.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null, amount: null, raw: s };
}

// שומר את התוצאה במסד הנתונים
async function applyStore(sb: any, business: string | null, t: StoreTx) {
  const { data, error } = await sb.rpc("apply_store", {
    p_business: business, p_store: t.store, p_product: t.productId, p_original: t.originalId, p_tx: t.txId,
    p_expires: t.expires ? t.expires.toISOString() : null, p_active: t.active, p_amount: t.amount, p_raw: t.raw as any,
  });
  if (error) throw new Error(error.message);
  return data;
}
// תגיד · אחרי רכישה באפליקציה: מאמת מול אפל/גוגל ופותח את המסלול

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user: u } } = await user.auth.getUser();
    if (!u) return json({ error: "not_signed_in" }, 401);
    const body = await req.json().catch(() => ({}));
    const t = body.store === "google"
      ? await googleSubscription(String(body.purchaseToken ?? ""))
      : await appleTransaction(String(body.transactionId ?? ""));
    // הרכישה חייבת להיות של המשתמש הזה (appAccountToken / obfuscatedAccountId = מזהה המשתמש)
    if (t.account && t.account.toLowerCase() !== u.id.toLowerCase()) return json({ error: "other_account" }, 403);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const r = await applyStore(admin, u.id, t);
    return json({ ok: true, active: t.active, result: r });
  } catch (e) {
    console.error("store-verify", e);
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});

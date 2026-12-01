// תגיד · אימות רכישות בתוך האפליקציה מול אפל וגוגל
// כל אימות נעשה בפנייה ישירה לשרתי אפל/גוגל עם מפתח שלנו, כך שאי אפשר לזייף רכישה מהטלפון.
import { SignJWT, importPKCS8 } from "npm:jose@5";

const BUNDLE = "studio.ryk.tagid";
const env = (k: string) => Deno.env.get(k) ?? "";
const b64urlJson = (part: string) => JSON.parse(new TextDecoder().decode(
  Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=")), c => c.charCodeAt(0))));
export { json } from "./grow.ts";
export const jwsPayload = (jws: string) => b64urlJson(jws.split(".")[1] ?? "");

export type StoreTx = { store: "apple" | "google"; productId: string; originalId: string; txId: string;
  expires: Date | null; active: boolean; account: string | null; amount: number | null; raw: unknown };

// ---------- Apple: App Store Server API ----------
async function appleToken() {
  const key = await importPKCS8(env("APPLE_IAP_KEY").replace(/\\n/g, "\n"), "ES256");
  return await new SignJWT({ bid: BUNDLE })
    .setProtectedHeader({ alg: "ES256", kid: env("APPLE_IAP_KEY_ID"), typ: "JWT" })
    .setIssuer(env("APPLE_ISSUER_ID")).setIssuedAt().setExpirationTime("15m").setAudience("appstoreconnect-v1")
    .sign(key);
}
export async function appleTransaction(transactionId: string): Promise<StoreTx> {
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
export async function googleSubscription(purchaseToken: string): Promise<StoreTx> {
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
export async function applyStore(sb: any, business: string | null, t: StoreTx) {
  const { data, error } = await sb.rpc("apply_store", {
    p_business: business, p_store: t.store, p_product: t.productId, p_original: t.originalId, p_tx: t.txId,
    p_expires: t.expires ? t.expires.toISOString() : null, p_active: t.active, p_amount: t.amount, p_raw: t.raw as any,
  });
  if (error) throw new Error(error.message);
  return data;
}

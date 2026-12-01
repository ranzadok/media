// תגיד · חיבורים: לוגיקה טהורה (בלי Supabase), כדי שאפשר לבדוק אותה לבד.
// שני ספקים: morning (מסמכים) ו-grow (קישור תשלום). תגיד לא מפיקה מסמך מס בעצמה ולא מחזיקה כסף.

export type Line = { name: string; qty: number; unit: number };
export type Quote = { number: string; client: string; phone?: string; email?: string; lines: Line[]; discountPct?: number; vatExempt?: boolean };
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const r2 = (n: number) => Math.round(n * 100) / 100;
export const VAT = 0.18;

// ---- בדיקת קלט: לא סומכים על מה שמגיע מהאפליקציה ----
export function cleanQuote(q: unknown): Quote | null {
  const o = (q ?? {}) as Record<string, unknown>;
  const number = String(o.number ?? "").trim().slice(0, 40);
  const client = String(o.client ?? "").trim().slice(0, 120);
  const raw = Array.isArray(o.lines) ? o.lines : [];
  const lines: Line[] = [];
  for (const l of raw.slice(0, 60)) {
    const x = (l ?? {}) as Record<string, unknown>;
    const name = String(x.name ?? "").trim().slice(0, 200), qty = Number(x.qty), unit = Number(x.unit);
    if (!name || !(qty > 0) || !(unit >= 0) || !isFinite(qty) || !isFinite(unit)) return null;
    lines.push({ name, qty: r2(qty), unit: r2(unit) });
  }
  if (!number || !client || !lines.length) return null;
  const d = Number(o.discountPct ?? 0);
  const phone = String(o.phone ?? "").replace(/[^\d+]/g, "").slice(0, 20) || undefined;
  const email = String(o.email ?? "").trim().slice(0, 120);
  return { number, client, phone, email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : undefined, lines, discountPct: d > 0 && d <= 100 ? r2(d) : 0, vatExempt: !!o.vatExempt };
}
export function totals(q: Quote) {
  const gross = r2(q.lines.reduce((s, l) => s + l.unit * l.qty, 0));
  const sum = r2(gross * (1 - (q.discountPct ?? 0) / 100));
  const vat = q.vatExempt ? 0 : r2(sum * VAT);
  return { gross, sum, vat, total: r2(sum + vat) };
}

// ---- הצפנת המפתחות של בעל המקצוע (AES-GCM, מפתח מהסביבה) ----
async function key(secret: string) {
  if (!secret || secret.length < 24) throw new Error("INTEGRATIONS_KEY חסר או קצר מדי");
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", h, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function seal(secret: string, data: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret), new TextEncoder().encode(JSON.stringify(data))));
  return `v1.${b64(iv)}.${b64(ct)}`;
}
export async function open<T>(secret: string, sealed: string): Promise<T> {
  const [v, iv, ct] = sealed.split(".");
  if (v !== "v1" || !iv || !ct) throw new Error("bad sealed value");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await key(secret), unb64(ct));
  return JSON.parse(new TextDecoder().decode(pt)) as T;
}

// ---- מורנינג ----
export type MorningCreds = { id: string; secret: string };
// סוגי מסמכים במורנינג: 300 חשבון עסקה (דרישת תשלום), 305 חשבונית מס
export const MORNING_TYPE = { request: 300, invoice: 305 } as const;
export type MorningKind = keyof typeof MORNING_TYPE;

export async function morningToken(base: string, c: MorningCreds, f: Fetch = fetch): Promise<string> {
  const r = await f(`${base}/account/token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id, secret: c.secret }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.token) throw new ProviderError("morning_auth", j.errorMessage ?? `HTTP ${r.status}`);
  return String(j.token);
}
export async function morningBusiness(base: string, token: string, f: Fetch = fetch): Promise<string> {
  const r = await f(`${base}/businesses/me`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  return r.ok ? String(j.name ?? "") : "";
}
// הופך הצעה של תגיד למסמך של מורנינג. המחירים בתגיד הם לפני מע״מ.
export function morningPayload(q: Quote, kind: MorningKind, today = new Date()) {
  const d = (q.discountPct ?? 0) / 100;
  return {
    description: `הצעה ${q.number}`,
    type: MORNING_TYPE[kind],
    date: today.toISOString().slice(0, 10),
    lang: "he",
    currency: "ILS",
    vatType: 0,                    // לפי סוג העסק במורנינג (פטור / מורשה)
    discount: d > 0 ? { amount: q.discountPct, type: "percentage" } : undefined,
    client: { name: q.client, phone: q.phone, emails: q.email ? [q.email] : undefined, add: true },
    income: q.lines.map(l => ({ description: l.name, quantity: l.qty, price: l.unit, currency: "ILS", vatType: 0 })),
    remarks: "הופק מתגיד",
  };
}
export async function morningCreate(base: string, token: string, payload: unknown, f: Fetch = fetch) {
  const r = await f(`${base}/documents`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new ProviderError("morning_doc", j.errorMessage ?? `HTTP ${r.status}`, j.errorCode);
  return { id: String(j.id), number: j.number != null ? String(j.number) : "", url: String(j.url?.he ?? j.url?.origin ?? "") };
}

// ---- Grow ----
export type GrowCreds = { userId: string; pageCode: string };
export function growParams(c: GrowCreds, q: Quote, o: { sum: number; fullName: string; phone: string; successUrl: string; cancelUrl: string; notifyUrl: string; platformKey?: string; ref: string }) {
  const p: Record<string, string> = {
    pageCode: c.pageCode, userId: c.userId, sum: o.sum.toFixed(2),
    description: `הצעה ${q.number}`.slice(0, 100),
    successUrl: o.successUrl, cancelUrl: o.cancelUrl, notifyUrl: o.notifyUrl,
    "pageField[fullName]": o.fullName, "pageField[phone]": o.phone,
    cField1: o.ref,
  };
  if (q.email) p["pageField[email]"] = q.email;
  if (o.platformKey) p.apiKey = o.platformKey;
  return p;
}
export async function growCreate(base: string, params: Record<string, string>, f: Fetch = fetch) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(params)) fd.append(k, v);
  const r = await f(`${base}/createPaymentProcess`, { method: "POST", body: fd });
  const text = await r.text();
  let j: Record<string, any> = {};
  try { j = JSON.parse(text); } catch { /* לא JSON */ }
  const url = j?.data?.url ?? j?.url;
  if (!url) throw new ProviderError("grow_link", j?.err?.message ?? j?.err ?? `HTTP ${r.status}`);
  return { url: String(url), processId: String(j?.data?.processId ?? "") };
}

export class ProviderError extends Error {
  constructor(public reason: string, public detail: unknown, public code?: unknown) { super(String(reason)); }
}

import { createClient } from "npm:@supabase/supabase-js@2";

// ---- עזרים משותפים ----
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

// ---- הפונקציה ----
// תגיד · Grow מודיעה על תשלומים. מפעיל, מאריך או עוצר מסלולים.
// נפרס עם --no-verify-jwt (Grow לא שולחת טוקן). מאומת לפי סוד בכתובת או webhookKey.

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const f = await readBody(req);
  const secret = Deno.env.get("GROW_WEBHOOK_SECRET") ?? "";
  const key = pick(f, "webhookKey", "webhook_key");
  const growKey = Deno.env.get("GROW_WEBHOOK_KEY") ?? "";
  if (!(secret && url.searchParams.get("k") === secret) && !(growKey && key === growKey)) return json({ ok: false }, 401);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const c = classify(f);
  const { regular, tx, amount, kind, plan, period, ignore } = c;
  let business = c.business;
  if (!business && !regular) { // חיוב בלי מזהה הוראת קבע: מזהים לפי מייל או טלפון של המשלם
    const email = pick(f, "payerEmail", "email"), phone = pick(f, "payerPhone", "phone").replace(/\D/g, "");
    if (email) business = (await db.from("businesses").select("id").eq("email", email).maybeSingle()).data?.id ?? null;
    if (!business && phone) business = (await db.from("businesses").select("id").eq("phone", phone).maybeSingle()).data?.id ?? null;
  }
  if (ignore) return json({ ok: true, ignored: "status" });

  // אישור קבלה ל-Grow (לא משנה את העסקה; בלי זה Grow שולחת שוב)
  if (kind === "first" || kind === "extra") {
    const pageCode = kind === "first" && period === "m" ? Deno.env.get("GROW_PAGE_CODE_RECURRING") : Deno.env.get("GROW_PAGE_CODE_REGULAR");
    growPost("approveTransaction", { pageCode: pageCode ?? "", ...f }).catch(() => {});
  }

  const { data, error } = await db.rpc("apply_payment", {
    p_business: business, p_kind: kind, p_plan: plan, p_period: period,
    p_amount: amount, p_tx: tx, p_regular_id: regular, p_raw: f,
  });
  if (error) {
    // עסק לא מזוהה בחיוב חוזר: שומרים לבדיקה ידנית ולא מפילים את Grow
    await db.from("payments").insert({ kind: kind === "failed" ? "failed" : "renewal", amount, grow_transaction: tx, raw: { ...f, _error: error.message } }).then(() => {}, () => {});
    return json({ ok: true, stored: "unmatched" });
  }
  return json({ ok: true, data });
});

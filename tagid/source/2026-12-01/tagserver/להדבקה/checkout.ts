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
// תגיד · יצירת דף תשלום ב-Grow עבור עסק מחובר
// קלט: { plan: "basic"|"pro"|"biz", period: "m"|"y" } או { extra: true }, ובנוסף fullName ו-phone (Grow דורשת)

const SITE = Deno.env.get("TAGID_SITE") ?? "https://tagid.co.il";
const FN_BASE = `${Deno.env.get("SUPABASE_URL")}/functions/v1`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user: u } } = await user.auth.getUser();
    if (!u) return json({ ok: false, reason: "not_signed_in" }, 401);

    const body = await req.json().catch(() => ({}));
    const fullName = String(body.fullName ?? "").trim();
    const phone = String(body.phone ?? "").replace(/\D/g, "");
    if (fullName.split(/\s+/).length < 2) return json({ ok: false, reason: "full_name" }, 400);
    if (!/^05\d{8}$/.test(phone)) return json({ ok: false, reason: "phone" }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    let sum = 0, description = "", pageCode = "", kind = "first", plan = "", period = "m";
    if (body.extra) {
      sum = 29; description = "Tagid extra 10 quotes"; pageCode = Deno.env.get("GROW_PAGE_CODE_REGULAR")!; kind = "extra";
    } else {
      plan = String(body.plan); period = body.period === "y" ? "y" : "m";
      const { data: p } = await admin.from("plans").select("*").eq("id", plan).single();
      if (!p || plan === "free") return json({ ok: false, reason: "plan" }, 400);
      sum = Number(period === "y" ? p.price_y : p.price_m);
      description = `Tagid ${plan} ${period === "y" ? "yearly" : "monthly"}`;
      // חודשי = הוראת קבע ש-Grow מנהלת. שנתי = תשלום אחד לשנה.
      pageCode = period === "m" ? Deno.env.get("GROW_PAGE_CODE_RECURRING")! : Deno.env.get("GROW_PAGE_CODE_REGULAR")!;
    }
    await admin.from("businesses").update({ name: body.bizName ?? undefined, phone }).eq("id", u.id);

    const res = await growPost("createPaymentProcess", {
      pageCode, userId: Deno.env.get("GROW_USER_ID")!,
      sum: sum.toFixed(2), description,
      successUrl: `${SITE}/app/?paid=1`, cancelUrl: `${SITE}/app/?paid=0`,
      notifyUrl: `${FN_BASE}/grow-webhook?k=${Deno.env.get("GROW_WEBHOOK_SECRET")}`,
      "pageField[fullName]": fullName, "pageField[phone]": phone, "pageField[email]": u.email ?? "",
      cField1: u.id, cField2: `${kind}_${plan || "x"}_${period}`,
    });
    const url = res?.data?.url ?? res?.url;
    if (!url) return json({ ok: false, reason: "grow", detail: res?.err ?? res }, 502);
    return json({ ok: true, url });
  } catch (e) {
    return json({ ok: false, reason: "error", detail: String(e) }, 500);
  }
});

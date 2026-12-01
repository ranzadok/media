// תגיד · עזרים משותפים ל-Grow
export const GROW_BASE = Deno.env.get("GROW_BASE") ?? "https://sandbox.meshulam.co.il/api/light/server/1.0";
export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Grow שולחת לפעמים form-data עם מפתחות כמו data[customFields][cField1], ולפעמים JSON. הופכים הכול לאובייקט שטוח.
export async function readBody(req: Request): Promise<Record<string, string>> {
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
export function pick(f: Record<string, string>, ...names: string[]): string {
  for (const n of names) for (const [k, v] of Object.entries(f)) {
    if (v === "" ) continue;
    if (k === n || k.endsWith(`[${n}]`)) return v;
  }
  return "";
}
export async function growPost(path: string, params: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") fd.append(k, v);
  const r = await fetch(`${GROW_BASE}/${path}`, { method: "POST", body: fd });
  const text = await r.text();
  try { return JSON.parse(text); } catch { return { raw: text, httpStatus: r.status }; }
}

// מה ההודעה מ-Grow אומרת: תשלום ראשון / תוספת / חיוב חודשי / חיוב שנכשל
export function classify(f: Record<string, string>) {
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

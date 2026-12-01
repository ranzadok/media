// תגיד · Grow מודיעה על תשלומים. מפעיל, מאריך או עוצר מסלולים.
// נפרס עם --no-verify-jwt (Grow לא שולחת טוקן). מאומת לפי סוד בכתובת או webhookKey.
import { createClient } from "npm:@supabase/supabase-js@2";
import { readBody, pick, growPost, json, classify } from "../_shared/grow.ts";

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

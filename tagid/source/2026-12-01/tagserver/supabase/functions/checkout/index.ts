// תגיד · יצירת דף תשלום ב-Grow עבור עסק מחובר
// קלט: { plan: "basic"|"pro"|"biz", period: "m"|"y" } או { extra: true }, ובנוסף fullName ו-phone (Grow דורשת)
import { createClient } from "npm:@supabase/supabase-js@2";
import { cors, json, growPost } from "../_shared/grow.ts";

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

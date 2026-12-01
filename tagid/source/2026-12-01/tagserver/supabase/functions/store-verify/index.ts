// תגיד · אחרי רכישה באפליקציה: מאמת מול אפל/גוגל ופותח את המסלול
import { createClient } from "npm:@supabase/supabase-js@2";
import { cors, json } from "../_shared/grow.ts";
import { appleTransaction, googleSubscription, applyStore } from "../_shared/store.ts";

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

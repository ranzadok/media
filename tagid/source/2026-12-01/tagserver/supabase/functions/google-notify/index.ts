// תגיד · הודעות מגוגל פליי (Real-time developer notifications דרך Pub/Sub)
import { createClient } from "npm:@supabase/supabase-js@2";
import { json, googleSubscription, applyStore } from "../_shared/store.ts";

Deno.serve(async (req) => {
  const k = new URL(req.url).searchParams.get("k");
  if (!k || k !== Deno.env.get("GOOGLE_NOTIFY_SECRET")) return json({ error: "forbidden" }, 403);
  try {
    const body = await req.json();
    const msg = JSON.parse(atob(body?.message?.data ?? "") || "{}");
    const token = msg?.subscriptionNotification?.purchaseToken;
    if (!token) return json({ ok: true, ignored: true });
    const t = await googleSubscription(token);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    await applyStore(admin, t.account, t);
    return json({ ok: true });
  } catch (e) {
    console.error("google-notify", e);
    return json({ ok: false }, 200);
  }
});

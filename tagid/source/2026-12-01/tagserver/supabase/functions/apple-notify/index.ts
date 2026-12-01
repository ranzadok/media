// תגיד · הודעות מאפל (App Store Server Notifications V2): חידוש, ביטול, החזר כספי
// לא סומכים על תוכן ההודעה: לוקחים ממנה רק את מספר העסקה ושואלים את אפל ישירות.
import { createClient } from "npm:@supabase/supabase-js@2";
import { json, jwsPayload, appleTransaction, applyStore } from "../_shared/store.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: true });
  try {
    const { signedPayload } = await req.json();
    const n = jwsPayload(String(signedPayload ?? ""));
    const info = n?.data?.signedTransactionInfo ? jwsPayload(n.data.signedTransactionInfo) : null;
    if (!info?.transactionId) return json({ ok: true, ignored: n?.notificationType ?? "none" });
    const t = await appleTransaction(String(info.transactionId));
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    await applyStore(admin, t.account, t);
    return json({ ok: true });
  } catch (e) {
    console.error("apple-notify", e);
    return json({ ok: false }, 200);   // 200 כדי שאפל לא ינסו שוב בלי סוף על הודעה שלא שייכת אלינו
  }
});

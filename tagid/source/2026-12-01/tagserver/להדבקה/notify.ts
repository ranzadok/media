// תגיד · מייל לבעל העסק כשהלקוח פתח את ההצעה או אישר אותה
// נקרא מדף ההצעה של הלקוח (בלי חשבון): { qi, qt, event: "open" | "approve" }
// כל אירוע נשלח פעם אחת לכל הצעה. סוד נדרש: RESEND_API_KEY. רשות: NOTIFY_FROM
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const FROM = Deno.env.get("NOTIFY_FROM") ?? "תגיד <noreply@tagid.co.il>";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (n: unknown) => Number(n || 0).toLocaleString("he-IL", { maximumFractionDigits: 2 }) + " ₪";
const page = (title: string, lines: string[]) => `<div dir="rtl" style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#10131A">
<h2 style="margin:0 0 10px">${title}</h2>${lines.map(l => `<p style="margin:0 0 8px">${l}</p>`).join("")}
<p style="color:#5D6270;font-size:13px;margin:16px 0 0">נשלח מתגיד, כי ההצעה נשלחה מהחשבון שלכם.</p></div>`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b = await req.json().catch(() => ({}));
    const qi = String(b.qi ?? ""), qt = String(b.qt ?? ""), event = String(b.event ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(qi) || !/^[0-9a-f]{16,64}$/i.test(qt) || !["open", "approve"].includes(event)) return json({ ok: false, reason: "input" }, 400);
    const key = Deno.env.get("RESEND_API_KEY");
    if (!key) return json({ ok: false, reason: "not_configured" });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: q } = await db.from("quote_links").select("*").eq("id", qi).eq("token", qt).maybeSingle();
    if (!q) return json({ ok: false, reason: "not_found" }, 404);

    let ap: Record<string, unknown> | null = null;
    if (event === "approve") {
      ap = (await db.from("approvals").select("client_name,deposit,paid_claim").eq("quote_id", qi).maybeSingle()).data;
      if (!ap) return json({ ok: false, reason: "no_approval" });
    } else if (!q.opened_at) return json({ ok: false, reason: "not_opened" });

    // תפיסה אטומית: רק קריאה אחת שולחת
    const col = event === "open" ? "notified_open" : "notified_approve";
    const { data: got } = await db.from("quote_links").update({ [col]: true }).eq("id", qi).eq(col, false).select("id");
    if (!got || !got.length) return json({ ok: true, skipped: true });
    const release = () => db.from("quote_links").update({ [col]: false }).eq("id", qi);

    const { data: u } = await db.auth.admin.getUserById(q.business_id);
    const to = u?.user?.email;
    if (!to) { await release(); return json({ ok: false, reason: "no_email" }); }

    const n = esc(q.number), total = q.total != null ? ` על סך ${money(q.total)}` : "";
    let subject: string, html: string;
    if (event === "open") {
      subject = `הלקוח פתח את הצעה ${q.number}`;
      html = page(`הלקוח פתח את ההצעה ✓`, [`הצעה מס׳ ${n}${total} נפתחה עכשיו אצל הלקוח.`, `זה רגע טוב להתקשר או לשלוח הודעה קצרה.`]);
    } else {
      const who = esc(ap!.client_name), dep = Number(ap!.deposit || 0);
      subject = `${String(ap!.client_name)} אישר/ה את הצעה ${q.number}`;
      html = page(`ההצעה אושרה ונחתמה ✓`, [`${who} אישר/ה וחתם/ה על הצעה מס׳ ${n}${total}.`,
        dep > 0 ? (ap!.paid_claim ? `הלקוח סימן ששילם מקדמה של ${money(dep)}. כדאי לוודא שהכסף אכן נכנס.` : `המקדמה לאישור: ${money(dep)}. הלקוח עוד לא סימן תשלום.`) : `אפשר לתאם את מועד העבודה.`]);
    }
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: FROM, to: [to], subject, html }) });
    if (!r.ok) { await release(); return json({ ok: false, reason: "send", status: r.status }, 502); }
    return json({ ok: true });
  } catch (e) {
    return json({ ok: false, reason: "error", detail: String(e) }, 500);
  }
});

// תגיד · העוזר האישי של בעל העסק
// קלט: { text, quotes:[{number,client,city}], items:[{id,name}] }  (האפליקציה שולחת רק שמות, בלי מחירים)
// פלט: { ok, intent:{ type, say, quote_number, item_id, qty, remind_text, remind_at } }
// העוזר רק מבין מה ביקשו. את הפעולה, את המחיר ואת השליחה עושה האפליקציה, אחרי אישור של בעל העסק.
// סודות נדרשים: ANTHROPIC_API_KEY. רשות: TAGID_AI_MODEL.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const MODEL = Deno.env.get("TAGID_AI_MODEL") ?? "claude-haiku-5-5";  // זול פי 20 מ-Sonnet; אפשר להחליף בסוד TAGID_AI_MODEL
const DAY_LIMIT = 30;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user: u } } = await user.auth.getUser();
    if (!u) return json({ ok: false, reason: "not_signed_in" }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: s } = await admin.from("subscriptions").select("premium").eq("business_id", u.id).maybeSingle();
    if (!s?.premium) return json({ ok: false, reason: "premium" }, 403);

    const body = await req.json().catch(() => ({}));
    const text = String(body.text ?? "").trim().slice(0, 400);
    if (text.length < 2) return json({ ok: false, reason: "text" }, 400);
    const quotes = (Array.isArray(body.quotes) ? body.quotes : []).slice(0, 40).map((q: Record<string, unknown>) => ({ number: String(q.number ?? "").slice(0, 10), client: String(q.client ?? "").slice(0, 40), city: String(q.city ?? "").slice(0, 30) }));
    const items = (Array.isArray(body.items) ? body.items : []).slice(0, 150).map((i: Record<string, unknown>) => ({ id: String(i.id ?? "").slice(0, 20), name: String(i.name ?? "").slice(0, 60) }));
    const { data: allowed } = await admin.rpc("ai_bump", { p_business: u.id, p_kind: "assistant", p_limit: DAY_LIMIT });
    if (!allowed) return json({ ok: false, reason: "busy" }, 429);

    const now = new Date();
    const system = `אתה מבין בקשות קצרות של בעל עסק עצמאי בישראל ומחזיר אותן כפעולה אחת. אתה לא מבצע דבר ולא מזכיר מחירים.
עכשיו: ${now.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", weekday: "long", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} (שעון ישראל).
ההצעות הפתוחות (מספר: לקוח, עיר):
${quotes.map((q: { number: string; client: string; city: string }) => `${q.number}: ${q.client}${q.city ? ", " + q.city : ""}`).join("\n") || "(אין)"}
המחירון (מזהה: שם):
${items.map((i: { id: string; name: string }) => `${i.id}: ${i.name}`).join("\n") || "(ריק)"}
סוגי פעולה:
- agenda: שאלה על מה יש היום, מה מחכה, מי לא ענה.
- add_item: להוסיף פריט להצעה של לקוח. חובה quote_number מהרשימה ו-item_id מהמחירון. אם הלקוח או הפריט לא ברשימות, החזר unknown והסבר ב-say מה חסר.
- remind: תזכורת. remind_text קצר, ו-remind_at בפורמט 2026-11-23T10:00 (שעון ישראל). אם לא נאמרה שעה, 09:00.
- unknown: כל דבר אחר. ב-say כתוב משפט אחד מה לא הבנת.
say: משפט אחד קצר בעברית שמתאר מה הבנת, בלי מחירים.`;
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 400, system, messages: [{ role: "user", content: text }],
        tools: [{ name: "intent", description: "הפעולה שבעל העסק ביקש", input_schema: { type: "object", properties: {
          type: { type: "string", enum: ["agenda", "add_item", "remind", "unknown"] }, say: { type: "string" },
          quote_number: { type: "string" }, item_id: { type: "string" }, qty: { type: "number" },
          remind_text: { type: "string" }, remind_at: { type: "string" } }, required: ["type", "say"] } }],
        tool_choice: { type: "tool", name: "intent" } }),
    });
    if (!res.ok) return json({ ok: false, reason: "ai" }, 502);
    const out = await res.json();
    const use = (out.content ?? []).find((c: { type: string }) => c.type === "tool_use");
    if (!use) return json({ ok: false, reason: "ai" }, 502);
    const i = use.input as Record<string, unknown>;
    // מאמתים מול הרשימות שנשלחו: מזהה שלא קיים הופך ל"לא הבנתי"
    let type = String(i.type);
    if (type === "add_item" && !(quotes.some((q: { number: string }) => q.number === String(i.quote_number)) && items.some((x: { id: string }) => x.id === String(i.item_id)))) type = "unknown";
    if (type === "remind" && (!i.remind_text || isNaN(new Date(`${String(i.remind_at ?? "").slice(0, 16)}:00+02:00`).getTime()))) type = "unknown";
    return json({ ok: true, intent: {
      type, say: String(i.say ?? "").replace(/\d[\d,.]*\s*(₪|ש["״']?ח|שקל)/g, "").slice(0, 200),
      quote_number: type === "add_item" ? String(i.quote_number) : null, item_id: type === "add_item" ? String(i.item_id) : null,
      qty: Math.min(999, Math.max(1, Math.round(Number(i.qty) || 1))),
      remind_text: type === "remind" ? String(i.remind_text).slice(0, 120) : null, remind_at: type === "remind" ? String(i.remind_at).slice(0, 16) : null } });
  } catch (e) {
    return json({ ok: false, reason: "error", detail: String(e) }, 500);
  }
});

// תגיד · איש המכירות והצעת מחיר מהירה (הצד של הלקוח, בלי חשבון)
// פעולות: { action:"info", b } · { action:"quote", b, name, phone, text } · { action:"chat", lead, token, message }
// הכלל שלא נשבר: מחיר מגיע רק מהמחירון של בעל העסק. החשבון נעשה כאן בקוד, לא ב-AI.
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
const VAT_RATE = 0.18;
const DAY_LIMIT = 60;      // קריאות AI ביום לעסק (הצעות + הודעות)
const CHAT_LIMIT = 30;      // הודעות לקוח בפנייה אחת
const r2 = (n: number) => Math.round(n * 100) / 100;
const money = (n: number) => `${r2(n).toLocaleString("he-IL")} ₪`;

type Item = { id: string; name: string; price: number | null };
type Line = { id: string; name: string; qty: number; unit: number };

// קריאה ל-AI שמחזירה תמיד אובייקט במבנה שביקשנו (כלי כפוי)
async function ai(system: string, messages: { role: "user" | "assistant"; content: string }[], tool: { name: string; description: string; input_schema: unknown }) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: 700, system, messages, tools: [tool], tool_choice: { type: "tool", name: tool.name } }),
  });
  if (!res.ok) throw new Error(`ai_${res.status}`);
  const out = await res.json();
  const use = (out.content ?? []).find((c: { type: string }) => c.type === "tool_use");
  if (!use) throw new Error("ai_no_tool");
  return use.input as Record<string, unknown>;
}

function totals(lines: Line[], discount: number, vatExempt: boolean) {
  const gross = lines.reduce((s, l) => s + l.unit * l.qty, 0);
  const sum = r2(gross * (1 - discount / 100));
  const vat = vatExempt ? 0 : r2(sum * VAT_RATE);
  return { sum, vat, total: r2(sum + vat) };
}

// מספרים שמותר לאיש המכירות להגיד: רק מה שבמחירון ומה שחושב כאן
function allowedNumbers(items: Item[], lead: Record<string, unknown>) {
  const ok = new Set<number>();
  for (const i of items) if (i.price) ok.add(r2(i.price));
  for (const l of (lead.items as Line[]) ?? []) { ok.add(r2(l.unit)); ok.add(r2(l.unit * l.qty)); }
  for (const k of ["sum", "vat", "total"]) ok.add(r2(Number(lead[k] ?? 0)));
  return ok;
}
// אם בתשובה מופיע סכום כסף שלא נמצא ברשימה המותרת, התשובה נפסלת
function inventsPrice(text: string, ok: Set<number>) {
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(?:₪|ש["״']?ח|שקל)|(?:₪)\s*(\d[\d,]*(?:\.\d+)?)/g;
  for (const m of text.matchAll(re)) {
    const n = r2(Number((m[1] ?? m[2]).replace(/,/g, "")));
    if (!ok.has(n)) return true;
  }
  return false;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // טוען עסק ובודק שהפיצ'ר דולק אצלו
    const loadBiz = async (where: { public_id?: string; id?: string }) => {
      let q = admin.from("businesses").select("id,name,phone,data,public_id");
      q = where.id ? q.eq("id", where.id) : q.eq("public_id", String(where.public_id ?? ""));
      const { data: b } = await q.maybeSingle();
      if (!b) return null;
      const { data: s } = await admin.from("subscriptions").select("premium").eq("business_id", b.id).maybeSingle();
      const d = (b.data ?? {}) as Record<string, unknown>;
      const sales = (d.sales ?? {}) as Record<string, unknown>;
      if (!s?.premium || !sales.on) return null;
      const items: Item[] = ((d.pl as Item[]) ?? []).filter((p) => p && p.name).map((p) => ({ id: String(p.id), name: String(p.name), price: Number(p.price) > 0 ? Number(p.price) : null }));
      return { id: b.id as string, name: String(d.biz ?? b.name ?? ""), phone: String(d.bizPhone ?? b.phone ?? ""), vatExempt: !!d.vatExempt, sales, items };
    };

    // ---------- פרטי העסק לדף ----------
    if (body.action === "info") {
      const biz = await loadBiz({ public_id: body.b });
      if (!biz) return json({ ok: false, reason: "off" });
      return json({ ok: true, biz: biz.name, vatExempt: biz.vatExempt });
    }

    // ---------- הצעת מחיר מהירה ----------
    if (body.action === "quote") {
      const biz = await loadBiz({ public_id: body.b });
      if (!biz) return json({ ok: false, reason: "off" });
      const name = String(body.name ?? "").trim().slice(0, 60);
      const phone = String(body.phone ?? "").replace(/\D/g, "");
      const text = String(body.text ?? "").trim().slice(0, 800);
      if (name.length < 2) return json({ ok: false, reason: "name" }, 400);
      if (!/^0\d{8,9}$/.test(phone)) return json({ ok: false, reason: "phone" }, 400);
      if (text.length < 4) return json({ ok: false, reason: "text" }, 400);
      const { data: allowed } = await admin.rpc("ai_bump", { p_business: biz.id, p_kind: "sales", p_limit: DAY_LIMIT });
      if (!allowed) return json({ ok: false, reason: "busy" }, 429);

      const priced = biz.items.filter((i) => i.price);
      let lines: Line[] = [], unknown: string[] = [];
      try {
        const out = await ai(
          `אתה מתאים בקשה של לקוח לפריטים במחירון של עסק. אתה לא קובע מחירים ולא מזכיר מחירים.
המחירון (מזהה: שם):
${priced.map((i) => `${i.id}: ${i.name}`).join("\n") || "(ריק)"}
כללים: בחר רק פריטים שהלקוח ביקש במפורש ושמופיעים במחירון. כמות ברירת מחדל 1. כל דבר שהלקוח ביקש ואין לו פריט מתאים, כתוב ב-unknown במילים של הלקוח. אל תנחש ואל תוסיף עבודות.`,
          [{ role: "user", content: text }],
          { name: "match", description: "התאמת הבקשה לפריטי המחירון", input_schema: { type: "object", properties: {
            items: { type: "array", items: { type: "object", properties: { id: { type: "string" }, qty: { type: "number" } }, required: ["id", "qty"] } },
            unknown: { type: "array", items: { type: "string" } } }, required: ["items", "unknown"] } },
        );
        for (const it of (out.items as { id: string; qty: number }[]) ?? []) {
          const p = priced.find((x) => x.id === String(it.id));     // רק מזהה שקיים במחירון ויש לו מחיר
          if (!p) continue;
          const qty = Math.min(999, Math.max(1, Math.round(Number(it.qty) || 1)));
          const ex = lines.find((l) => l.id === p.id);
          if (ex) ex.qty = Math.min(999, ex.qty + qty); else lines.push({ id: p.id, name: p.name, qty, unit: p.price! });
        }
        unknown = ((out.unknown as string[]) ?? []).map((u) => String(u).slice(0, 80)).slice(0, 8);
      } catch (_) { lines = []; unknown = []; }   // ה-AI נפל: שומרים את הפנייה בלי הערכה, בעל העסק יחזור ללקוח

      const t = totals(lines, 0, biz.vatExempt);
      const { data: lead, error } = await admin.from("leads").insert({
        business_id: biz.id, client_name: name, phone, request: text, items: lines, unknown, ...t,
        status: lines.length ? "new" : "handoff",
      }).select("id,token").single();
      if (error) return json({ ok: false, reason: "error" }, 500);
      return json({ ok: true, lead: lead.id, token: lead.token, biz: biz.name, lines, unknown, ...t, vatExempt: biz.vatExempt });
    }

    // ---------- שיחה עם איש המכירות ----------
    if (body.action === "chat") {
      const message = String(body.message ?? "").trim().slice(0, 500);
      if (!message) return json({ ok: false, reason: "empty" }, 400);
      const { data: lead } = await admin.from("leads").select("*").eq("id", String(body.lead ?? "")).eq("token", String(body.token ?? "")).maybeSingle();
      if (!lead) return json({ ok: false, reason: "not_found" }, 404);
      const biz = await loadBiz({ id: lead.business_id });
      if (!biz) return json({ ok: false, reason: "off" });
      const msgs = (lead.messages ?? []) as { r: string; t: string; at: string }[];
      if (msgs.filter((m) => m.r === "c").length >= CHAT_LIMIT) return json({ ok: true, reply: `כדי להמשיך, ${biz.name} יחזרו אליך בטלפון.`, lead: pub(lead) });
      const { data: allowed } = await admin.rpc("ai_bump", { p_business: biz.id, p_kind: "sales", p_limit: DAY_LIMIT });
      if (!allowed) return json({ ok: false, reason: "busy" }, 429);

      const maxDisc = Math.min(50, Math.max(0, Number(biz.sales.maxDisc ?? 0)));
      const handoff = `העברתי את זה ל${biz.name}. יחזרו אליך בהקדם.`;
      const now = new Date();
      const system = `אתה עוזר AI שעונה ללקוחות בשם העסק "${biz.name}". אתה מנומס, קצר וענייני, בעברית פשוטה. עד שלושה משפטים.
היום: ${now.toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem", weekday: "long", year: "numeric", month: "numeric", day: "numeric" })}.
הלקוח: ${lead.client_name}. מה שביקש: ${lead.request}
ההערכה שקיבל: ${(lead.items as Line[]).map((l) => `${l.name} ×${l.qty} (${money(l.unit)} ליחידה)`).join(", ") || "אין"}. סה״כ ${money(Number(lead.total))}${biz.vatExempt ? "" : " כולל מע״מ"}.
המחירון של העסק: ${biz.items.filter((i) => i.price).map((i) => `${i.name} ${money(i.price!)}`).join("; ") || "ריק"}.
שעות וזמינות (מבעל העסק): ${String(biz.sales.hours ?? "").slice(0, 300) || "לא צוין"}.
מידע נוסף מבעל העסק: ${String(biz.sales.faq ?? "").slice(0, 1500) || "אין"}.
כללים שאסור לשבור:
1. אל תגיד שום מחיר או סכום שלא מופיע למעלה. אל תחשב סכומים חדשים.
2. אל תבטיח דבר שלא כתוב במידע מבעל העסק (אחריות, זמני הגעה, זמינות).
3. לקוח מבקש הנחה: action=discount עם האחוז שביקש (אם לא נקב באחוז, שאל כמה). אל תאשר ואל תסרב בעצמך.
4. לקוח רוצה לקבוע פגישה או מועד: action=meeting עם meeting_iso (תאריך ושעה, שעון ישראל, בפורמט 2026-11-23T10:00). אם חסר יום או שעה, שאל.
5. שאלה שאין לך עליה תשובה במידע למעלה, תלונה, או בקשה לדבר עם אדם: action=handoff.
6. אחרת action=none וענה מהמידע שלמעלה בלבד.
7. אם שואלים, אמור בפשטות שאתה עוזר AI של העסק.`;
      const history = msgs.slice(-12).map((m) => ({ role: m.r === "c" ? "user" as const : "assistant" as const, content: m.t }));
      let reply = handoff, patch: Record<string, unknown> = {};
      try {
        const out = await ai(system, [...history, { role: "user", content: message }], {
          name: "reply", description: "התשובה ללקוח והפעולה", input_schema: { type: "object", properties: {
            text: { type: "string" }, action: { type: "string", enum: ["none", "discount", "meeting", "handoff"] },
            discount_pct: { type: "number" }, meeting_iso: { type: "string" } }, required: ["text", "action"] } });
        const action = String(out.action);
        if (action === "discount" && Number(out.discount_pct) > 0) {
          const pct = Math.min(90, Math.round(Number(out.discount_pct)));
          if (pct <= maxDisc && (lead.items as Line[]).length) {       // בתוך הגבול שבעל העסק קבע: מאשרים ומחשבים כאן
            const t = totals(lead.items as Line[], pct, biz.vatExempt);
            patch = { discount: pct, discount_ask: null, ...t };
            reply = `אישרתי לך ${pct}% הנחה. הסכום המעודכן: ${money(t.total)}${biz.vatExempt ? "" : " כולל מע״מ"}.`;
          } else {
            patch = { discount_ask: pct, status: "discount" };
            reply = `הנחה כזאת צריכה אישור של ${biz.name}. העברתי את הבקשה, ויחזרו אליך.`;
          }
        } else if (action === "meeting" && out.meeting_iso) {
          const when = ilTime(String(out.meeting_iso));
          const ok = !isNaN(when.getTime()) && when.getTime() > now.getTime() && when.getTime() < now.getTime() + 60 * 86400000;
          if (ok) {
            patch = { meeting_at: when.toISOString(), meeting_ok: false, status: "meeting" };
            reply = `רשמתי בקשה לפגישה ב${when.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", weekday: "long", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}. ${biz.name} יאשרו לך את המועד.`;
          } else reply = "באיזה יום ושעה נוח לך?";
        } else if (action === "handoff") {
          patch = { status: lead.status === "new" ? "handoff" : lead.status };
          reply = handoff;
        } else {
          const text = String(out.text ?? "").trim().slice(0, 600);
          if (!text || inventsPrice(text, allowedNumbers(biz.items, lead))) { patch = { status: lead.status === "new" ? "handoff" : lead.status }; reply = handoff; }
          else reply = text;
        }
      } catch (_) { reply = handoff; patch = { status: lead.status === "new" ? "handoff" : lead.status }; }

      const at = now.toISOString();
      const messages = [...msgs, { r: "c", t: message, at }, { r: "a", t: reply, at }].slice(-80);
      const { data: upd } = await admin.from("leads").update({ ...patch, messages, seen: false, updated_at: at }).eq("id", lead.id).select("*").single();
      return json({ ok: true, reply, lead: pub(upd ?? lead) });
    }

    return json({ ok: false, reason: "action" }, 400);
  } catch (e) {
    return json({ ok: false, reason: "error", detail: String(e) }, 500);
  }
});

// שעה שנאמרה בשעון ישראל -> רגע מדויק (מטפל גם בשעון קיץ)
function ilTime(local: string) {
  const base = local.slice(0, 16);
  for (const off of ["+02:00", "+03:00"]) {
    const d = new Date(`${base}:00${off}`);
    if (isNaN(d.getTime())) return d;
    const hh = d.toLocaleString("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", hour12: false });
    if (hh.slice(0, 2) === base.slice(11, 13)) return d;
  }
  return new Date(`${base}:00+02:00`);
}

// מה שמותר להחזיר לדף של הלקוח
function pub(l: Record<string, unknown>) {
  return { lines: l.items, unknown: l.unknown, sum: l.sum, vat: l.vat, total: l.total, discount: l.discount, status: l.status };
}

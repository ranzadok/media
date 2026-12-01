// תגיד · בוט וואטסאפ (WhatsApp Cloud API). תשתית בלבד: כבוי עד שמגדירים WA_ENABLED=1.
// מטא קוראת לכתובת הזו: GET לאימות ה-webhook, POST לכל הודעה.
// סודות: WA_ENABLED, WA_VERIFY_TOKEN, WA_APP_SECRET, WA_TOKEN, WA_PHONE_ID,
//        STT_URL, STT_KEY, STT_MODEL (תמלול בממשק תואם OpenAI, למשל Whisper), TAGID_APP (כתובת האפליקציה)
// עלות: כל הודעה ותמלול עולים כסף לפי המחירון של מטא ושל ספק התמלול. לא מפעילים בלי אישור של רן.
import { createClient } from "npm:@supabase/supabase-js@2";
import { validSignature, messagesOf, linkCode, draftLink, T, type WaIn } from "./core.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const GRAPH = "https://graph.facebook.com/v21.0";
const admin = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

async function reply(to: string, text: string) {
  const r = await fetch(`${GRAPH}/${env("WA_PHONE_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WA_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: text, preview_url: true } }),
  });
  if (!r.ok) console.error("wa send", r.status, await r.text());
}

// מורידים את ההקלטה ממטא ומתמללים. מחזיר "" כשאין תמלול.
async function transcribe(mediaId: string, mime: string): Promise<string> {
  if (!env("STT_URL") || !env("STT_KEY")) return "";
  const meta = await fetch(`${GRAPH}/${mediaId}`, { headers: { Authorization: `Bearer ${env("WA_TOKEN")}` } });
  if (!meta.ok) return "";
  const { url } = await meta.json();
  const media = await fetch(url, { headers: { Authorization: `Bearer ${env("WA_TOKEN")}` } });
  if (!media.ok) return "";
  const blob = await media.blob();
  if (blob.size > 16 * 1024 * 1024) return "";
  const fd = new FormData();
  fd.append("file", new File([blob], "voice.ogg", { type: mime.split(";")[0] || "audio/ogg" }));
  fd.append("model", env("STT_MODEL") || "whisper-1");
  fd.append("language", "he");
  const r = await fetch(env("STT_URL"), { method: "POST", headers: { Authorization: `Bearer ${env("STT_KEY")}` }, body: fd });
  if (!r.ok) { console.error("stt", r.status, await r.text()); return ""; }
  return String((await r.json()).text ?? "").trim();
}

async function handle(m: WaIn) {
  const db = admin();
  const { data: link } = await db.from("wa_links").select("business_id").eq("wa_phone", m.from).maybeSingle();

  if (!link) {
    const code = m.kind === "text" ? linkCode(m.text) : null;
    if (!code) return reply(m.from, T.notLinked);
    const { data: row } = await db.from("wa_links").select("business_id,code_expires").eq("code", code).maybeSingle();
    if (!row || new Date(row.code_expires) < new Date()) return reply(m.from, T.badCode);
    await db.from("wa_links").update({ wa_phone: m.from, linked_at: new Date().toISOString(), code: null }).eq("business_id", row.business_id);
    return reply(m.from, T.linked);
  }

  if (m.kind === "other") return reply(m.from, T.other);
  const transcript = m.kind === "text" ? m.text : await transcribe(m.mediaId, m.mime);
  if (!transcript) return reply(m.from, T.noSpeech);

  const { data: d, error } = await db.from("wa_drafts")
    .insert({ business_id: link.business_id, wa_msg_id: m.id, kind: m.kind, transcript })
    .select("id").single();
  if (error) { if (error.code === "23505") return; throw error; } // אותה הודעה הגיעה פעמיים
  return reply(m.from, T.ready(draftLink(env("TAGID_APP") || "https://tagid-join.netlify.app", d.id)));
}

Deno.serve(async (req) => {
  if (env("WA_ENABLED") !== "1") return new Response("off", { status: 503 });
  const url = new URL(req.url);

  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe" && env("WA_VERIFY_TOKEN") && url.searchParams.get("hub.verify_token") === env("WA_VERIFY_TOKEN");
    return ok ? new Response(url.searchParams.get("hub.challenge") ?? "") : new Response("forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("method", { status: 405 });

  const raw = await req.text();
  if (!(await validSignature(env("WA_APP_SECRET"), raw, req.headers.get("x-hub-signature-256")))) return new Response("bad sig", { status: 401 });
  let body: unknown; try { body = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }

  // מטא מצפה ל-200 מהר. מטפלים בהודעות ברקע.
  const work = Promise.all(messagesOf(body).map((m) => handle(m).catch((e) => console.error("wa handle", e))));
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime; if (rt?.waitUntil) rt.waitUntil(work); else await work;
  return new Response("ok");
});

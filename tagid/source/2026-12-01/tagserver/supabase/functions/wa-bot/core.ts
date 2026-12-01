// תגיד · בוט וואטסאפ: חלקים טהורים (בלי רשת), כדי שאפשר לבדוק אותם

export type WaIn =
  | { kind: "text"; id: string; from: string; text: string }
  | { kind: "audio"; id: string; from: string; mediaId: string; mime: string }
  | { kind: "other"; id: string; from: string };

// בדיקת חתימה של מטא: X-Hub-Signature-256 = sha256=HMAC(app_secret, raw body)
export async function validSignature(secret: string, raw: string, header: string | null): Promise<boolean> {
  if (!secret || !header || !header.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  const got = header.slice(7).toLowerCase();
  if (got.length !== hex.length) return false;
  let d = 0; for (let i = 0; i < hex.length; i++) d |= hex.charCodeAt(i) ^ got.charCodeAt(i);
  return d === 0;
}

// שליפת ההודעות מגוף ה-webhook של WhatsApp Cloud API
export function messagesOf(body: any): WaIn[] {
  const out: WaIn[] = [];
  for (const e of body?.entry ?? []) for (const c of e?.changes ?? []) {
    for (const m of c?.value?.messages ?? []) {
      const base = { id: String(m.id ?? ""), from: String(m.from ?? "").replace(/\D/g, "") };
      if (!base.id || !base.from) continue;
      if (m.type === "text" && typeof m.text?.body === "string") out.push({ kind: "text", ...base, text: m.text.body.trim().slice(0, 2000) });
      else if (m.type === "audio" && m.audio?.id) out.push({ kind: "audio", ...base, mediaId: String(m.audio.id), mime: String(m.audio.mime_type ?? "audio/ogg") });
      else out.push({ kind: "other", ...base });
    }
  }
  return out;
}

// "קוד 123456" או רק "123456"
export function linkCode(text: string): string | null {
  const m = text.replace(/[‎‏]/g, "").trim().match(/^(?:קוד\s*)?(\d{6})$/);
  return m ? m[1] : null;
}

export const draftLink = (site: string, id: string) => `${site.replace(/\/$/, "")}/app/#wa=${id}`;

// נוסחי התשובות של הבוט. בלי מספרים מומצאים, בלי AI, קצר.
export const T = {
  notLinked: "היי, כאן תגיד 👋\nכדי שאוכל להכין לך הצעות מכאן, פותחים באפליקציה \"העסק שלי\" › \"לחבר וואטסאפ\" ושולחים לי את הקוד בן 6 הספרות.",
  linked: "מחובר ✓ מעכשיו שולחים לי הודעה קולית על העבודה, ואני מחזיר קישור להצעה מוכנה.",
  badCode: "הקוד לא תקין או שפג תוקפו. יוצרים קוד חדש באפליקציה ושולחים שוב.",
  other: "אני מבין כרגע הודעה קולית או טקסט. ספרו לי מה העבודה, למי ובכמה.",
  ready: (link: string) => `רשמתי ✓\nההצעה מחכה לך כאן, בודקים ושולחים ללקוח:\n${link}`,
  noSpeech: "לא הצלחתי לשמוע מה נאמר. אפשר לנסות שוב, או לכתוב בטקסט.",
};

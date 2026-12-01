import { validSignature, messagesOf, linkCode, draftLink } from "./core.ts";
const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };

async function sign(secret: string, raw: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  return "sha256=" + [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.test("signature", async () => {
  const raw = '{"a":1}', h = await sign("s3cret", raw);
  eq(await validSignature("s3cret", raw, h), true, "good");
  eq(await validSignature("s3cret", raw + " ", h), false, "body changed");
  eq(await validSignature("other", raw, h), false, "wrong secret");
  eq(await validSignature("s3cret", raw, null), false, "no header");
  eq(await validSignature("", raw, h), false, "no secret configured");
});

Deno.test("messagesOf", () => {
  const body = { entry: [{ changes: [{ value: { messages: [
    { id: "w1", from: "972521234567", type: "text", text: { body: "  החלפת ברז למשה  " } },
    { id: "w2", from: "972521234567", type: "audio", audio: { id: "m9", mime_type: "audio/ogg; codecs=opus" } },
    { id: "w3", from: "972521234567", type: "image", image: { id: "i1" } },
    { from: "972" , type: "text", text: { body: "no id" } },
  ] } }] }] };
  const m = messagesOf(body);
  eq(m.length, 3, "count");
  eq(m[0], { kind: "text", id: "w1", from: "972521234567", text: "החלפת ברז למשה" }, "text");
  eq(m[1], { kind: "audio", id: "w2", from: "972521234567", mediaId: "m9", mime: "audio/ogg; codecs=opus" }, "audio");
  eq(m[2].kind, "other", "image");
  eq(messagesOf({}), [], "empty");
  eq(messagesOf({ entry: [{ changes: [{ value: { statuses: [{}] } }] }] }), [], "status only");
});

Deno.test("linkCode", () => {
  eq(linkCode("123456"), "123456", "plain");
  eq(linkCode("קוד 654321"), "654321", "with word");
  eq(linkCode("‏123456 "), "123456", "rtl mark");
  eq(linkCode("12345"), null, "short");
  eq(linkCode("החלפת ברז 350"), null, "a job, not a code");
});

Deno.test("draftLink", () => {
  eq(draftLink("https://tagid.co.il/", "abc"), "https://tagid.co.il/app/#wa=abc", "link");
});

import { cleanQuote, totals, seal, open, morningToken, morningPayload, morningCreate, growParams, growCreate, ProviderError } from "./core.ts";
const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
const res = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const Q = { number: "1042", client: "דני כהן", phone: "052-1234567", email: "d@x.co", lines: [{ name: "החלפת ברז מטבח", qty: 1, unit: 350 }, { name: "ניאגרה", qty: 2, unit: 900 }] };

Deno.test("cleanQuote + totals", () => {
  const q = cleanQuote(Q)!; eq(q.phone, "0521234567", "phone");
  eq(totals(q), { gross: 2150, sum: 2150, vat: 387, total: 2537 }, "totals");
  eq(totals(cleanQuote({ ...Q, discountPct: 10 })!), { gross: 2150, sum: 1935, vat: 348.3, total: 2283.3 }, "discount");
  eq(totals(cleanQuote({ ...Q, vatExempt: true })!).total, 2150, "exempt");
  eq(cleanQuote({ ...Q, lines: [] }), null, "no lines");
  eq(cleanQuote({ ...Q, lines: [{ name: "x", qty: -1, unit: 5 }] }), null, "neg qty");
  eq(cleanQuote({ ...Q, lines: [{ name: "x", qty: 1, unit: "abc" }] }), null, "nan");
  eq(cleanQuote({ ...Q, client: "" }), null, "no client");
  eq(cleanQuote({ ...Q, email: "bad" })!.email, undefined, "bad email dropped");
});
Deno.test("seal/open", async () => {
  const k = "a-long-enough-secret-key-1234567";
  const s = await seal(k, { id: "abc", secret: "xyz" });
  if (s.includes("xyz")) throw new Error("plaintext leaked");
  eq(await open(k, s), { id: "abc", secret: "xyz" }, "roundtrip");
  let bad = false; try { await open("another-long-secret-key-7654321", s); } catch { bad = true }
  if (!bad) throw new Error("wrong key opened it");
  bad = false; try { await seal("short", {}); } catch { bad = true }
  if (!bad) throw new Error("short key accepted");
});
Deno.test("morning", async () => {
  const calls: [string, RequestInit | undefined][] = [];
  const f = (u: string, i?: RequestInit) => { calls.push([u, i]); return Promise.resolve(u.endsWith("/account/token") ? res({ token: "T" }) : res({ id: "D1", number: 20031, url: { he: "https://m/doc" } })); };
  eq(await morningToken("https://b", { id: "i", secret: "s" }, f), "T", "token");
  const p = morningPayload(cleanQuote({ ...Q, discountPct: 10 })!, "request", new Date("2026-11-21T10:00:00Z"));
  eq(p.type, 300, "type"); eq(p.date, "2026-11-21", "date"); eq(p.income.length, 2, "rows"); eq(p.income[1], { description: "ניאגרה", quantity: 2, price: 900, currency: "ILS", vatType: 0 }, "row");
  eq(p.discount, { amount: 10, type: "percentage" }, "discount"); eq(morningPayload(cleanQuote(Q)!, "invoice").type, 305, "invoice type");
  eq(await morningCreate("https://b", "T", p, f), { id: "D1", number: "20031", url: "https://m/doc" }, "create");
  eq((calls[1][1]!.headers as Record<string, string>).Authorization, "Bearer T", "auth header");
  let err: ProviderError | null = null;
  try { await morningToken("https://b", { id: "i", secret: "s" }, () => Promise.resolve(res({ errorCode: 401, errorMessage: "bad key" }, 401))); } catch (e) { err = e as ProviderError; }
  eq([err?.reason, err?.detail], ["morning_auth", "bad key"], "auth error");
});
Deno.test("grow", async () => {
  const q = cleanQuote(Q)!;
  const p = growParams({ userId: "u123456", pageCode: "p123456" }, q, { sum: 500, fullName: q.client, phone: q.phone!, successUrl: "s", cancelUrl: "c", notifyUrl: "n", ref: "R1" });
  eq([p.sum, p.cField1, p["pageField[phone]"], p.apiKey], ["500.00", "R1", "0521234567", undefined], "params");
  eq(growParams({ userId: "u", pageCode: "p" }, q, { sum: 1, fullName: "a b", phone: "0", successUrl: "", cancelUrl: "", notifyUrl: "", ref: "r", platformKey: "PK" }).apiKey, "PK", "platform key");
  eq(await growCreate("https://g", p, () => Promise.resolve(res({ status: 1, data: { url: "https://pay", processId: 77 } }))), { url: "https://pay", processId: "77" }, "create");
  let err: ProviderError | null = null;
  try { await growCreate("https://g", p, () => Promise.resolve(res("<html>error</html>", 500))); } catch (e) { err = e as ProviderError; }
  eq(err?.reason, "grow_link", "grow error");
});

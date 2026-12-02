import "server-only";
import type { ParsedInvoice } from "../types";

const SHAPE = `{"number":"","issueDate":"YYYY-MM-DD","dueDate":"YYYY-MM-DD","currency":"USD",
"sender":{"company":"","taxId":"","first":"","last":"","addr1":"","addr2":"","postal":"","city":"","country":"","phone":"","email":"","web":""},
"client":{"company":"","first":"","last":"","addr1":"","addr2":"","postal":"","city":"","country":"","phone":"","email":"","web":"","info":""},
"payment":{"bank":"","beneficiary":"","transferType":"","account":"","routing":"","swift":"","email":"","other":""},
"items":[{"name":"","desc":"","qty":1,"price":0,"tax":0}],"notes":""}`;

const PROMPT = `You extract data from an invoice so it can be re-created in an invoice builder.
Reply with only JSON in exactly this shape. Use "" for anything missing and plain numbers for qty, price and tax:
${SHAPE}
Rules: sender = the party issuing the invoice (From, Bill from, or the company in the header). client = the party being billed (To, Bill to).
Dates as YYYY-MM-DD. currency = 3-letter ISO code ($ means USD unless the invoice says otherwise). tax = percent rate for that line, 0 if none.
Put a contact person in first/last and street lines in addr1/addr2; city, postal code and country in their own fields; country spelled out in full (e.g. United States of America).
Keep phone numbers and account numbers exactly as written. desc = the smaller description line under an item. notes = closing notes or terms, if any.`;

export const claudeEnabled = () => !!process.env.ANTHROPIC_API_KEY;

/** Ask Claude to read a PDF or image invoice. Throws on failure. */
export async function claudeParse(data: Uint8Array, mediaType: string): Promise<ParsedInvoice> {
  const b64 = Buffer.from(data).toString("base64");
  const source = { type: "base64", media_type: mediaType, data: b64 };
  const block = mediaType === "application/pdf" ? { type: "document", source } : { type: "image", source };
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 4000,
      messages: [{ role: "user", content: [block, { type: "text", text: PROMPT }] }],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`Claude API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = (body.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Claude did not return JSON");
  const p = JSON.parse(text.slice(start, end + 1)) as Partial<ParsedInvoice>;
  return {
    number: String(p.number ?? ""),
    issueDate: String(p.issueDate ?? ""),
    dueDate: String(p.dueDate ?? ""),
    currency: String(p.currency ?? ""),
    sender: p.sender || {},
    client: p.client || {},
    payment: p.payment || {},
    items: Array.isArray(p.items) ? p.items : [],
    notes: String(p.notes ?? ""),
  };
}

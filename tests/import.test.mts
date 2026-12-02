import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { toLines, heurParse, toISO, type TextItem } from "../src/lib/import/parse-text.ts";
import { totals, money, draftFromImport, newDraft, COUNTRIES } from "../src/lib/invoice.ts";

const FIXTURE = fileURLToPath(new URL("./fixture-invoice.pdf", import.meta.url));

async function linesFrom(path: string) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), isEvalSupported: false }).promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const items: TextItem[] = [];
  for (const i of tc.items as { str?: string; transform: number[]; width: number }[]) {
    if (i.str && i.str.trim()) items.push({ x: i.transform[4], y: vp.height - i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 10, str: i.str.trim() });
  }
  return toLines(items);
}

test("reads sender, client, payment and items from a PDF laid out like Invoice 026", async () => {
  const p = heurParse(await linesFrom(FIXTURE), COUNTRIES);
  assert.equal(p.number, "031");
  assert.equal(p.issueDate, "2026-10-30");
  assert.equal(p.dueDate, "2026-11-06");
  assert.equal(p.currency, "USD");
  assert.equal(p.sender.company, "NorthStar Software LLC");
  assert.equal(p.sender.first, "Jordan");
  assert.equal(p.sender.country, "United States of America");
  assert.equal(p.sender.email, "jordan@northstar.example");
  assert.equal(p.sender.phone, "+15550101234");
  assert.equal(p.client.company, "Bluewave Technologies LLC");
  assert.equal(p.client.first, "Casey");
  assert.equal(p.client.last, "Morgan");
  assert.equal(p.payment.account, "000111222");
  assert.equal(p.payment.routing, "000000000");
  assert.equal(p.items.length, 2);
  assert.deepEqual(p.items[0], { name: "Sam Developer", desc: "Object C (iOS) - Invoice date from 1st to 31st October 2026", qty: 88, price: 22, tax: 0 });
  assert.equal(p.items[1].tax, 10);
});

test("imported invoice becomes a new draft with the next number and same payment terms", async () => {
  const p = heurParse(await linesFrom(FIXTURE), COUNTRIES);
  const defaults = newDraft({ number: "006", sender: { company: "Someone Else LLC" }, logoPath: "u/logos/x.png" });
  const d = draftFromImport(p, { keepNumber: false, keepDates: false, nextNumber: "006", defaults, importId: null });
  assert.equal(d.number, "006");
  assert.equal(d.source, "import");
  assert.equal(d.sender.company, "NorthStar Software LLC");
  assert.equal(d.logoPath, null, "another company's invoice must not reuse your logo");
  const days = (Date.parse(d.dueDate) - Date.parse(d.issueDate)) / 864e5;
  assert.equal(days, 7);
  const kept = draftFromImport(p, { keepNumber: true, keepDates: true, nextNumber: "006", defaults, importId: null });
  assert.equal(kept.number, "031");
  assert.equal(kept.issueDate, "2026-10-30");
});

test("totals match the database (line rounding, tax per line)", () => {
  const t = totals([{ qty: "88", price: "22", tax: 0 }, { qty: "10", price: "50", tax: 10 }, { qty: "3", price: "0.335", tax: 7.5 }]);
  assert.deepEqual(t, { sub: 2437.01, tax: 50.08, total: 2487.09 });
  assert.equal(money(1936, "USD"), "$ 1,936.00");
});

test("date formats", () => {
  assert.equal(toISO("2026-10-30"), "2026-10-30");
  assert.equal(toISO("10/30/2026"), "2026-10-30");
  assert.equal(toISO("30/10/2026"), "2026-10-30");
  assert.equal(toISO("October 30th, 2026"), "2026-10-30");
});

test("strips characters Postgres rejects and keeps ligature words readable", () => {
  const item = (str: string, x: number, y: number): TextItem => ({ x, y, w: str.length * 5, h: 10, str });
  const lines = toLines([
    item("PAYMENT INFORMATION", 40, 100),
    item("Bank: Chase", 40, 114),
    item("Bene\u0000ciary Name: Jordan Lee", 40, 128),
    item("Account No: 123\u0007456", 40, 142),
    item("Product  Quantity  Unit Price", 40, 170),
  ]);
  const p = heurParse(lines, COUNTRIES);
  assert.equal(p.payment.bank, "Chase");
  assert.equal(p.payment.beneficiary, "Jordan Lee");
  assert.equal(p.payment.account, "123456");
  assert.ok(!/[\u0000-\u001f]/.test(JSON.stringify(p)), "no control characters left");
  assert.equal(toLines([item("\ufb01le", 0, 0)])[0].text, "file", "ﬁ ligature normalised");
});

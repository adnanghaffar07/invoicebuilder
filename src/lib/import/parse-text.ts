// Built-in invoice reader for PDFs that have a text layer. Used when no
// ANTHROPIC_API_KEY is set, or as a fallback if Claude can't be reached.
// Self-contained (no imports) so it can be unit-tested directly with Node.
import type { ParsedInvoice } from "../types";

export type TextItem = { x: number; y: number; w: number; h: number; str: string };
type Cell = { x: number; x2: number; str: string };
export type Line = { y: number; h: number; items: TextItem[]; cells: Cell[]; text: string };

// Same rules as src/lib/sanitize.ts (kept here so this file has no imports).
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFE\uFFFF]/g;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
/** Normalise ligatures (ﬁ → fi) and drop characters Postgres can't store. */
export const cleanPdfText = (s: string) => s.normalize("NFKC").replace(LONE_SURROGATE, "").replace(CONTROL, "");

/** Group positioned text pieces into visual lines and cells. */
export function toLines(input: TextItem[]): Line[] {
  const items = input
    .map((i) => ({ ...i, str: cleanPdfText(i.str).trim() }))
    .filter((i) => i.str)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: Line[] = [];
  for (const it of items) {
    const l = lines[lines.length - 1];
    if (l && Math.abs(l.y - it.y) <= Math.max(2, Math.min(l.h, it.h) * 0.45)) l.items.push(it);
    else lines.push({ y: it.y, h: it.h, items: [it], cells: [], text: "" });
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    const cells: Cell[] = [];
    for (const it of l.items) {
      const c = cells[cells.length - 1];
      if (c && it.x - c.x2 < Math.max(3, it.h * 0.6)) {
        c.str += (it.x - c.x2 > it.h * 0.12 ? " " : "") + it.str;
        c.x2 = it.x + it.w;
      } else cells.push({ x: it.x, x2: it.x + it.w, str: it.str });
    }
    l.cells = cells;
    l.h = Math.max(...l.items.map((i) => i.h));
    l.text = cells.map((c) => c.str).join("  ");
  }
  return lines;
}

/** Lines as "[x] text" so Claude can tell columns apart. */
export function linesForPrompt(lines: Line[]): string {
  return lines.map((l) => l.cells.map((c) => `[${Math.round(c.x)}] ${c.str}`).join("  ")).join("\n");
}

export const toNum = (s: unknown): number => {
  const n = parseFloat(String(s ?? "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function toISO(input: string): string {
  const s = String(input || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    const a = +m[1], b = +m[2];
    let y = +m[3];
    if (y < 100) y += 2000;
    const [mo, d] = a > 12 ? [b, a] : [a, b];
    return iso(new Date(y, mo - 1, d));
  }
  const t = Date.parse(s.replace(/(\d)(st|nd|rd|th)/, "$1"));
  return Number.isFinite(t) ? iso(new Date(t)) : "";
}

const ALIAS: Record<string, string> = {
  usa: "United States of America", us: "United States of America", "u.s.a.": "United States of America",
  "united states": "United States of America", uk: "United Kingdom", uae: "United Arab Emirates",
  "great britain": "United Kingdom", england: "United Kingdom",
};

type Contact = Record<"company" | "taxId" | "first" | "last" | "addr1" | "addr2" | "postal" | "city" | "country" | "phone" | "email" | "web", string>;

export function parseContact(arr: string[], countries: string[]): Contact {
  const c: Contact = { company: "", taxId: "", first: "", last: "", addr1: "", addr2: "", postal: "", city: "", country: "", phone: "", email: "", web: "" };
  const matchCountry = (s: string) => {
    const k = s.trim().toLowerCase().replace(/\.$/, "");
    return ALIAS[k] || countries.find((x) => x.toLowerCase() === k) || "";
  };
  const rest: string[] = [];
  for (let s of arr) {
    s = s.trim();
    if (!s) continue;
    let m: RegExpMatchArray | null;
    if (!c.email && (m = s.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)) && s.replace(m[0], "").replace(/e-?mail\s*:?/i, "").trim().length < 3) {
      c.email = m[0];
      continue;
    }
    if (/^(web(site)?\s*:?\s*)?(https?:\/\/|www\.)\S+$/i.test(s)) {
      c.web = s.replace(/^web(site)?\s*:?\s*/i, "");
      continue;
    }
    if (/^((tel|phone|ph|mobile|cell)\.?\s*:?\s*)?\+?[\d\s().-]{7,}$/i.test(s) && (s.match(/\d/g) || []).length >= 7) {
      c.phone = s.replace(/^(tel|phone|ph|mobile|cell)\.?\s*:?\s*/i, "");
      continue;
    }
    if ((m = s.match(/^(?:tax ?id|vat(?: no)?|tin|ntn|gst(?:in)?|ein|tax registration(?: number)?)\s*[:#]?\s*(.+)$/i))) {
      c.taxId = m[1];
      continue;
    }
    rest.push(s);
  }
  // Country: the last line that is a country name (so a person called "Jordan" isn't taken for one).
  for (let i = rest.length - 1; i > 0; i--) {
    const ct = matchCountry(rest[i]);
    if (ct) {
      c.country = ct;
      rest.splice(i, 1);
      break;
    }
  }
  c.company = rest.shift() || "";
  if (rest.length > 1 && /^[A-Za-z'.-]+( [A-Za-z'.-]+){0,2}$/.test(rest[0]) && !/\b(street|st|road|rd|ave|avenue|suite|floor|lane|blvd|box|city)\b/i.test(rest[0])) {
    const p = rest.shift()!.split(" ");
    c.first = p.shift() || "";
    c.last = p.join(" ");
  }
  if (rest.length) {
    c.addr1 = rest.shift()!;
    const more: string[] = [];
    for (const r of rest) {
      if (!c.city && !/\d/.test(r) && r.length < 40) c.city = r;
      else more.push(r);
    }
    c.addr2 = more.join(", ");
  }
  return c;
}

export function heurParse(lines: Line[], countries: string[]): ParsedInvoice {
  const all = lines.map((l) => l.text).join("\n");
  const P: ParsedInvoice = { number: "", issueDate: "", dueDate: "", currency: "", sender: {}, client: {}, payment: {}, items: [], notes: "" };
  let m = all.match(/invoice\s*(?:no\.?|number|#)?\s*[:#]?\s*([A-Za-z]{0,4}-?\d[\w-]*)/i);
  if (m) P.number = m[1];
  const D = "(\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4}|[A-Za-z]{3,9}\\.? \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}|\\d{1,2}(?:st|nd|rd|th)? [A-Za-z]{3,9},? \\d{4})";
  m = all.match(new RegExp("(?:issued?(?: on| date)?|invoice date|date of issue)\\s*:?\\s*" + D, "i"));
  if (m) P.issueDate = toISO(m[1]);
  m = all.match(new RegExp("(?:due(?: by| date| on)?|payment due)\\s*:?\\s*" + D, "i"));
  if (m) P.dueDate = toISO(m[1]);
  m = all.match(/\b(USD|EUR|GBP|CAD|AUD|INR|PKR|AED|SAR|QAR|JPY|CHF|SGD|NZD|ZAR|NGN)\b/);
  P.currency = m ? m[1] : /€/.test(all) ? "EUR" : /£/.test(all) ? "GBP" : /₹/.test(all) ? "INR" : /\$/.test(all) ? "USD" : "";

  const isHead = (t: string) => /\b(qty|quantity|hours|units?)\b/i.test(t) && /\b(product|item|description|service|name|details)\b/i.test(t);
  const isStop = (t: string) => isHead(t) || /payment (information|details|info)|bank (details|information)|invoice summary|subtotal/i.test(t);
  const FR = /^(from|bill(?:ed)? from|sender)\s*:?$/i;
  const TO = /^(to|bill(?:ed)? to|invoice to|recipient|client)\s*:?$/i;
  const fi = lines.findIndex((l) => l.cells.some((c) => FR.test(c.str)));
  const ti = lines.findIndex((l) => l.cells.some((c) => TO.test(c.str)));
  const block = (from: number, keep: (c: Cell) => boolean) => {
    const out: string[] = [];
    let prev = lines[from];
    for (let i = from + 1; i < lines.length; i++) {
      const l = lines[i];
      if (isStop(l.text) || l.y - prev.y > prev.h * 3.2) break;
      if (l.cells.some((c) => FR.test(c.str) || TO.test(c.str))) break;
      const t = l.cells.filter(keep).map((c) => c.str).join(" ").trim();
      if (t) out.push(t);
      prev = l;
    }
    return out;
  };
  if (fi >= 0 && fi === ti) {
    const tx = lines[ti].cells.find((c) => TO.test(c.str))!.x;
    const fx = lines[fi].cells.find((c) => FR.test(c.str))!.x;
    const split = fx < tx ? tx - 6 : Infinity;
    P.sender = parseContact(block(fi, (c) => c.x < split), countries);
    P.client = parseContact(block(fi, (c) => c.x >= split), countries);
  } else {
    if (fi >= 0) P.sender = parseContact(block(fi, () => true), countries);
    if (ti >= 0) P.client = parseContact(block(ti, () => true), countries);
  }

  const pi = lines.findIndex((l) => /payment (information|details|info)|bank (details|information)/i.test(l.text));
  if (pi >= 0) {
    const Q: Record<string, string> = {};
    for (let i = pi + 1; i < lines.length && i < pi + 14; i++) {
      const t = lines[i].text;
      if (isHead(t)) break;
      const mm = t.match(/^([^:]{2,40}):\s*(.+)$/);
      if (!mm) {
        if (i > pi + 1) break;
        continue;
      }
      const k = mm[1].toLowerCase(), v = mm[2].trim();
      if (/routing|aba|sort code/.test(k)) Q.routing = v;
      else if (/swift|iban|bic/.test(k)) Q.swift = v;
      else if (/bene\W{0,2}\w{0,3}ciary|beneficiary|account (name|holder)|payee/.test(k)) Q.beneficiary = v;
      else if (/transfer|account type/.test(k)) Q.transferType = v;
      else if (/account/.test(k)) Q.account = v;
      else if (/bank/.test(k)) Q.bank = v;
      else if (/e-?mail/.test(k)) Q.email = v;
      else Q.other = (Q.other ? Q.other + "; " : "") + t;
    }
    P.payment = Q;
  }

  const hi = lines.findIndex((l) => isHead(l.text));
  if (hi >= 0) {
    const isN = (s: string) => /^-?\d+(\.\d+)?%?$/.test(s.replace(/[$€£₹,\s]|USD|EUR|GBP|PKR|INR|CAD|AUD/g, ""));
    let pend: string[] = [];
    let pendH = 0;
    let cur: (ParsedInvoice["items"][number] & { h: number }) | null = null;
    for (let i = hi + 1; i < lines.length; i++) {
      const l = lines[i];
      if (/subtotal|invoice summary|total due|amount due|^total\b|balance due/i.test(l.text)) break;
      const nums = l.cells.filter((c) => isN(c.str)).map((c) => c.str);
      const txt = l.cells.filter((c) => !isN(c.str)).map((c) => c.str);
      if (nums.length >= 2) {
        const tx = [...pend, ...(txt.length ? [txt.join(" ")] : [])];
        cur = {
          name: tx[0] || "",
          desc: tx.slice(1).join(" "),
          qty: toNum(nums[0]),
          price: toNum(nums[1]),
          tax: nums.length >= 4 && /%/.test(nums[2]) ? toNum(nums[2]) : 0,
          h: pend.length ? pendH : l.h,
        };
        P.items.push(cur);
        pend = [];
      } else if (txt.length) {
        const t = txt.join(" ");
        if (cur && !cur.desc && !pend.length && l.h < cur.h * 0.95) cur.desc = t;
        else {
          if (!pend.length) pendH = l.h;
          pend.push(t);
        }
      }
    }
    if (pend.length && cur && !cur.desc) cur.desc = pend.join(" ");
    P.items = P.items.map(({ name, desc, qty, price, tax }) => ({ name, desc, qty, price, tax }));
  }
  return P;
}

import type { CustomField, InvoiceDraft, Item, Loc, ParsedInvoice, Party, Payment, Status } from "./types";

export const CURRENCIES = ["USD","EUR","GBP","CAD","AUD","INR","PKR","AED","SAR","QAR","JPY","CNY","CHF","SGD","HKD","NZD","ZAR","NGN","KES","EGP","TRY","BRL","MXN","SEK","NOK","DKK","PLN","BDT","LKR","PHP","MYR","IDR"];

export const COUNTRIES = ["United States of America","Canada","United Kingdom","Ireland","Australia","New Zealand","Germany","France","Netherlands","Belgium","Spain","Portugal","Italy","Switzerland","Austria","Sweden","Norway","Denmark","Finland","Poland","Czechia","Romania","Turkey","United Arab Emirates","Saudi Arabia","Qatar","Kuwait","Bahrain","Oman","Egypt","Jordan","Lebanon","Israel","Pakistan","India","Bangladesh","Sri Lanka","Nepal","Afghanistan","China","Hong Kong","Japan","South Korea","Singapore","Malaysia","Indonesia","Philippines","Thailand","Vietnam","South Africa","Nigeria","Kenya","Ghana","Morocco","Brazil","Mexico","Argentina","Chile","Colombia","Peru"];

export const TAX_RATES = [0, 5, 7.5, 8, 10, 12, 13, 15, 16, 17, 18, 20, 21];

export const LOCATIONS: [Loc, string][] = [
  ["sender", "Below From (Sender)"],
  ["client", "Below To (Recipient)"],
  ["above", "Above items"],
  ["items", "Below items"],
  ["summary", "Below invoice summary"],
];

export const key = () => Math.random().toString(36).slice(2, 10);

export const blankParty = (): Party => ({
  company: "", taxId: "", first: "", last: "", addr1: "", addr2: "", postal: "", city: "",
  country: "", phoneCode: "+1", phone: "", email: "", web: "", info: "",
});

export const blankPayment = (): Payment => ({
  bank: "", beneficiary: "", transferType: "", account: "", routing: "", swift: "", email: "", other: "",
});

export const blankItem = (): Item => ({ key: key(), name: "", desc: "", qty: "", price: "", tax: 0 });

export const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** Round to cents the way Postgres numeric does (half away from zero). */
export const cents = (x: number) => Math.sign(x) * Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100;

/** Same math as save_invoice() in the database: each line rounded, tax per line. */
export function totals(items: Pick<Item, "qty" | "price" | "tax">[]) {
  let sub = 0;
  let tax = 0;
  for (const it of items) {
    const line = cents(num(it.qty) * num(it.price));
    sub += line;
    tax += cents((line * num(it.tax)) / 100);
  }
  sub = cents(sub);
  tax = cents(tax);
  return { sub, tax, total: cents(sub + tax) };
}

/** "$ 1,936.00" style, like the PDF sample. */
export function money(n: number, currency = "USD"): string {
  let s: string;
  try {
    s = new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "symbol" }).format(n || 0);
  } catch {
    s = `${currency} ${(n || 0).toFixed(2)}`;
  }
  return s.replace(/^(-?)([^\d\s-]+)(?=\d)/, "$1$2 ");
}

export const isoDate = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const today = () => isoDate(new Date());
export function addDays(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return isoDate(d);
}
export const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

export type ViewStatus = "draft" | "sent" | "paid" | "overdue" | "void";
export function viewStatus(status: Status, dueDate: string | null): ViewStatus {
  if (status === "sent" && dueDate && dueDate < today()) return "overdue";
  return status;
}

export const clientName = (c?: Partial<Party> | null) =>
  c?.company || [c?.first, c?.last].filter(Boolean).join(" ") || "";

export function contactLines(c: Partial<Party>, withInfo = false): string[] {
  return [
    [c.first, c.last].filter(Boolean).join(" "),
    [c.addr1, c.addr2].filter(Boolean).join(", "),
    [c.city, c.postal].filter(Boolean).join(" "),
    c.country,
    c.email,
    c.phone ? `${c.phoneCode || ""} ${c.phone}`.trim() : "",
    c.web,
    c.taxId ? `Tax ID: ${c.taxId}` : "",
    withInfo ? c.info : "",
  ].filter((x): x is string => !!x);
}

export function newDraft(opts: {
  number: string;
  sender?: Partial<Party>;
  payment?: Partial<Payment> | null;
  logoPath?: string | null;
  currency?: string;
}): InvoiceDraft {
  const d = today();
  const hasPay = !!opts.payment && Object.values(opts.payment).some(Boolean);
  return {
    id: null,
    number: opts.number,
    issueDate: d,
    dueDate: addDays(d, 30),
    status: "draft",
    currency: opts.currency || "USD",
    logoPath: opts.logoPath ?? null,
    sender: { ...blankParty(), ...(opts.sender || {}) },
    client: blankParty(),
    items: [blankItem()],
    notes: "",
    showNotes: false,
    notesLoc: "items",
    payment: { ...blankPayment(), ...(opts.payment || {}) },
    paymentLoc: "above",
    showPayment: hasPay,
    custom: [],
    source: "manual",
    importId: null,
    clonedFrom: null,
  };
}

/* ----- database row → editor draft ----- */
type DbInvoice = {
  id: string; number: string; status: Status; issue_date: string; due_date: string | null; currency: string;
  logo_url: string | null; sender_snapshot: Partial<Party> | null; client_snapshot: Partial<Party> | null;
  notes: string | null; notes_location: Loc; payment: Partial<Payment> | null; payment_location: Loc | null; show_payment: boolean;
  source: InvoiceDraft["source"]; cloned_from: string | null;
};
type DbItem = { name: string; description: string | null; quantity: number | string; unit_price: number | string; tax_rate: number | string };
type DbField = { location: Loc; name: string; content: string };

const numStr = (v: number | string) => {
  const n = Number(v);
  return n ? String(n) : "";
};

export function draftFromDb(inv: DbInvoice, items: DbItem[], fields: DbField[]): InvoiceDraft {
  return {
    id: inv.id,
    number: inv.number,
    issueDate: inv.issue_date,
    dueDate: inv.due_date || "",
    status: inv.status,
    currency: inv.currency,
    logoPath: inv.logo_url,
    sender: { ...blankParty(), ...(inv.sender_snapshot || {}) },
    client: { ...blankParty(), ...(inv.client_snapshot || {}) },
    items: items.map((i) => ({ key: key(), name: i.name, desc: i.description || "", qty: numStr(i.quantity), price: numStr(i.unit_price), tax: Number(i.tax_rate) || 0 })),
    notes: inv.notes || "",
    showNotes: !!inv.notes,
    notesLoc: inv.notes_location || "items",
    payment: { ...blankPayment(), ...(inv.payment || {}) },
    paymentLoc: inv.payment_location || "above",
    showPayment: inv.show_payment,
    custom: fields.map((f): CustomField => ({ key: key(), loc: f.location, name: f.name, content: f.content })),
    source: inv.source,
    importId: null,
    clonedFrom: inv.cloned_from,
  };
}

/* ----- imported data → editor draft ----- */
const str = (v: unknown) => (v == null || typeof v === "object" ? "" : String(v).trim());
function pick<T extends object>(base: T, src: object | undefined): T {
  const out = { ...base } as Record<string, string>;
  const s = (src || {}) as Record<string, unknown>;
  for (const k of Object.keys(out)) if (k in s) out[k] = str(s[k]);
  return out as T;
}

export function draftFromImport(
  p: ParsedInvoice,
  o: { keepNumber: boolean; keepDates: boolean; nextNumber: string; defaults: InvoiceDraft; importId: string | null },
): InvoiceDraft {
  const base = o.defaults;
  const sender = pick(blankParty(), p.sender);
  const client = pick(blankParty(), p.client);
  const payment = pick(blankPayment(), p.payment);
  sender.phoneCode = "";
  client.phoneCode = "";
  const iss0 = str(p.issueDate);
  const due0 = str(p.dueDate);
  const valid = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
  const term = valid(iss0) && valid(due0) ? Math.max(0, Math.round((Date.parse(due0) - Date.parse(iss0)) / 864e5)) : 30;
  const issueDate = o.keepDates && valid(iss0) ? iss0 : today();
  const dueDate = o.keepDates && valid(due0) ? due0 : addDays(issueDate, term);
  const cur = str(p.currency).toUpperCase();
  const items: Item[] = (Array.isArray(p.items) ? p.items : [])
    .filter((i) => i && (i.name || i.price || i.desc))
    .map((i) => ({ key: key(), name: str(i.name), desc: str(i.desc), qty: String(num(i.qty) || ""), price: String(num(i.price) || ""), tax: num(i.tax) }));
  const hasPay = Object.values(payment).some(Boolean);
  const sameCompany = !!sender.company && sender.company.toLowerCase() === base.sender.company.toLowerCase();
  return {
    ...base,
    number: o.keepNumber && str(p.number) ? str(p.number) : o.nextNumber,
    issueDate,
    dueDate,
    currency: /^[A-Z]{3}$/.test(cur) ? cur : base.currency,
    logoPath: sender.company && !sameCompany ? null : base.logoPath,
    sender: sender.company ? sender : base.sender,
    client,
    items: items.length ? items : base.items,
    notes: str(p.notes),
    showNotes: !!str(p.notes),
    payment: hasPay ? payment : base.payment,
    showPayment: hasPay || base.showPayment,
    source: "import",
    importId: o.importId,
  };
}

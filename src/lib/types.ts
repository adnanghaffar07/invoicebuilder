export type Loc = "sender" | "client" | "above" | "items" | "summary";
export type Status = "draft" | "sent" | "paid" | "void";
export type Source = "manual" | "import" | "duplicate";

export type Party = {
  company: string;
  taxId: string;
  first: string;
  last: string;
  addr1: string;
  addr2: string;
  postal: string;
  city: string;
  country: string;
  phoneCode: string;
  phone: string;
  email: string;
  web: string;
  info: string;
};

export type Payment = {
  bank: string;
  beneficiary: string;
  transferType: string;
  account: string;
  routing: string;
  swift: string;
  email: string;
  other: string;
};

export type Item = {
  key: string;
  name: string;
  desc: string;
  qty: string;
  price: string;
  tax: number;
};

export type CustomField = {
  key: string;
  loc: Loc;
  name: string;
  content: string;
};

export type InvoiceDraft = {
  id: string | null;
  number: string;
  issueDate: string;
  dueDate: string;
  status: Status;
  currency: string;
  logoPath: string | null;
  sender: Party;
  client: Party;
  items: Item[];
  notes: string;
  showNotes: boolean;
  notesLoc: Loc;
  payment: Payment;
  paymentLoc: Loc;
  showPayment: boolean;
  custom: CustomField[];
  source: Source;
  importId: string | null;
  clonedFrom: string | null;
};

/** Row shape for the dashboard list. */
export type InvoiceRow = {
  id: string;
  number: string;
  status: Status;
  issue_date: string;
  due_date: string | null;
  currency: string;
  total: number;
  client_snapshot: Partial<Party> | null;
  source: Source;
  created_at: string;
};

/** What the import step reads out of a file. */
export type ParsedInvoice = {
  number: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  sender: Partial<Party>;
  client: Partial<Party>;
  payment: Partial<Payment>;
  items: { name: string; desc: string; qty: number; price: number; tax: number }[];
  notes: string;
};

export type SavedClient = Partial<Party> & { id: string };

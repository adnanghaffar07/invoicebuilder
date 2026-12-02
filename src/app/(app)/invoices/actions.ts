"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { InvoiceDraft } from "@/lib/types";
import { deepClean } from "@/lib/sanitize";

type Result<T = undefined> = { ok: true; id?: string; data?: T } | { ok: false; error: string };

const party = z.object({
  company: z.string().max(200), taxId: z.string().max(100), first: z.string().max(100), last: z.string().max(100),
  addr1: z.string().max(300), addr2: z.string().max(300), postal: z.string().max(40), city: z.string().max(120),
  country: z.string().max(120), phoneCode: z.string().max(10), phone: z.string().max(60), email: z.string().max(200),
  web: z.string().max(300), info: z.string().max(2000),
}).partial();

const schema = z.object({
  id: z.string().uuid().nullable(),
  number: z.string().trim().min(1, "Add an invoice number").max(60),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose an issue date"),
  dueDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
  status: z.enum(["draft", "sent", "paid", "void"]),
  currency: z.string().regex(/^[A-Z]{3}$/),
  logoPath: z.string().max(500).nullable(),
  sender: party,
  client: party,
  items: z.array(z.object({ name: z.string().max(500), desc: z.string().max(2000), qty: z.string().max(40), price: z.string().max(40), tax: z.number().min(0).max(100) })).max(500),
  notes: z.string().max(5000),
  showNotes: z.boolean(),
  // Defaults keep saves working from tabs opened before a new field existed.
  notesLoc: z.enum(["sender", "client", "above", "items", "summary"]).default("items"),
  paymentLoc: z.enum(["sender", "client", "above", "items", "summary"]).default("above"),
  payment: z.record(z.string().max(500)),
  showPayment: z.boolean(),
  custom: z.array(z.object({ loc: z.enum(["sender", "client", "above", "items", "summary"]), name: z.string().max(200), content: z.string().max(2000) })).max(50),
  source: z.enum(["manual", "import", "duplicate"]),
  importId: z.string().uuid().nullable(),
  clonedFrom: z.string().uuid().nullable(),
});

const FIELD_NAMES: Record<string, string> = {
  number: "Invoice number", issueDate: "Issue date", dueDate: "Due date", status: "Status", currency: "Currency",
  sender: "Company info", client: "Client info", items: "Invoice items", notes: "Description", payment: "Payment information",
  paymentLoc: "Payment location", notesLoc: "Description location", custom: "Custom fields",
};

function friendly(e: { code?: string; message: string }): string {
  if (e.code === "23505") return "That invoice number is already used. Choose another number.";
  if (e.code === "28000") return "Your session expired. Sign in again.";
  if (e.code === "P0002") return "This invoice no longer exists.";
  return e.message || "Something went wrong. Please try again.";
}

export async function saveInvoice(draft: InvoiceDraft, makeDefaultSender: boolean): Promise<Result> {
  const parsed = schema.safeParse(deepClean(draft));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path.length ? FIELD_NAMES[String(issue.path[0])] || String(issue.path.join(".")) : "";
    return { ok: false, error: issue ? (field && issue.message === "Required" ? `${field} is missing. Reload the page and try again.` : field ? `${field}: ${issue.message}` : issue.message) : "Some fields are not valid." };
  }
  const d = parsed.data;
  const payload = {
    ...d,
    notes: d.showNotes ? d.notes : "",
    custom: d.custom.filter((c) => c.name.trim() && c.content.trim()),
    makeDefaultSender,
  };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_invoice", { p: payload });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath("/");
  return { ok: true, id: data as string };
}

export async function deleteInvoice(id: string): Promise<Result> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invoice not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("invoices").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath("/");
  return { ok: true };
}

export async function duplicateInvoice(id: string): Promise<Result> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invoice not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("duplicate_invoice", { src: id });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath("/");
  return { ok: true, id: data as string };
}

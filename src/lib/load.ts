import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { blankParty, draftFromDb, newDraft } from "./invoice";
import type { InvoiceDraft, Party, Payment, SavedClient } from "./types";

export const BUCKET = "invoice-files";

export async function loadInvoice(supabase: SupabaseClient, id: string): Promise<InvoiceDraft | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [inv, items, fields] = await Promise.all([
    supabase.from("invoices").select("*").eq("id", id).maybeSingle(),
    supabase.from("invoice_items").select("name,description,quantity,unit_price,tax_rate").eq("invoice_id", id).order("position"),
    supabase.from("invoice_custom_fields").select("location,name,content").eq("invoice_id", id).order("position"),
  ]);
  if (!inv.data) return null;
  return draftFromDb(inv.data, items.data || [], fields.data || []);
}

type CompanyRow = {
  company_name: string; tax_id: string | null; first_name: string | null; last_name: string | null;
  address_line1: string | null; address_line2: string | null; postal_code: string | null; city: string | null;
  country: string | null; phone: string | null; email: string | null; website: string | null;
  logo_url: string | null; payment: Partial<Payment> | null;
};

const companyToParty = (c: CompanyRow): Party => ({
  ...blankParty(),
  company: c.company_name, taxId: c.tax_id || "", first: c.first_name || "", last: c.last_name || "",
  addr1: c.address_line1 || "", addr2: c.address_line2 || "", postal: c.postal_code || "", city: c.city || "",
  country: c.country || "", phoneCode: "", phone: c.phone || "", email: c.email || "", web: c.website || "",
});

/** Everything the editor needs besides the invoice itself. */
export async function loadEditorContext(supabase: SupabaseClient) {
  const [company, next, clients] = await Promise.all([
    supabase.from("companies").select("*").order("is_default", { ascending: false }).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.rpc("next_invoice_number"),
    supabase.from("clients").select("*").order("updated_at", { ascending: false }).limit(200),
  ]);
  const c = company.data as CompanyRow | null;
  const nextNumber = (next.data as string) || "001";
  const defaults = newDraft({
    number: nextNumber,
    sender: c ? companyToParty(c) : undefined,
    payment: c?.payment || null,
    logoPath: c?.logo_url || null,
  });
  const savedClients: SavedClient[] = (clients.data || []).map((r) => ({
    id: r.id, company: r.company_name, first: r.first_name || "", last: r.last_name || "", email: r.email || "",
    phoneCode: "", phone: r.phone || "", addr1: r.address_line1 || "", addr2: r.address_line2 || "",
    postal: r.postal_code || "", city: r.city || "", country: r.country || "", web: r.website || "", info: r.additional_info || "",
  }));
  return { defaults, nextNumber, savedClients, defaultCompany: c?.company_name || "" };
}

export async function signedUrl(supabase: SupabaseClient, path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  return data?.signedUrl || null;
}

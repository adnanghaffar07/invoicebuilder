import { notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { loadEditorContext, loadInvoice, signedUrl } from "@/lib/load";
import { InvoiceEditor } from "@/components/editor/InvoiceEditor";

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  const [draft, ctx] = await Promise.all([loadInvoice(supabase, id), loadEditorContext(supabase)]);
  if (!draft) notFound();
  const logoUrl = await signedUrl(supabase, draft.logoPath);
  return (
    <InvoiceEditor
      key={draft.id}
      initial={draft}
      logoUrl={logoUrl}
      savedClients={ctx.savedClients}
      userId={user!.id}
      defaultCompany={ctx.defaultCompany}
    />
  );
}

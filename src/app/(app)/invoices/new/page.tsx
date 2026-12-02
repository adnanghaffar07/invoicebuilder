import { getUser } from "@/lib/supabase/server";
import { loadEditorContext, signedUrl } from "@/lib/load";
import { NewInvoice } from "@/components/editor/NewInvoice";

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const { supabase, user } = await getUser();
  const ctx = await loadEditorContext(supabase);
  const logoUrl = await signedUrl(supabase, ctx.defaults.logoPath);
  return (
    <NewInvoice
      defaults={ctx.defaults}
      logoUrl={logoUrl}
      savedClients={ctx.savedClients}
      userId={user!.id}
      defaultCompany={ctx.defaultCompany}
      fromImport={from === "import"}
    />
  );
}

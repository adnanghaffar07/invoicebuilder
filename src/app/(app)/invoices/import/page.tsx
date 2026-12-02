import { getUser } from "@/lib/supabase/server";
import { loadEditorContext } from "@/lib/load";
import { ImportFlow } from "@/components/import/ImportFlow";

export default async function ImportPage() {
  const { supabase } = await getUser();
  const ctx = await loadEditorContext(supabase);
  return <ImportFlow defaults={ctx.defaults} nextNumber={ctx.nextNumber} defaultCompany={ctx.defaultCompany} aiEnabled={!!process.env.ANTHROPIC_API_KEY} />;
}

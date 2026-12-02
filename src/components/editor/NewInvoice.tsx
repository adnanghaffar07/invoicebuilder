"use client";
import { useEffect, useState } from "react";
import type { InvoiceDraft, SavedClient } from "@/lib/types";
import { InvoiceEditor } from "./InvoiceEditor";

export const IMPORT_KEY = "ib-import-draft";

/** A new invoice, or one handed over from the import screen via sessionStorage. */
export function NewInvoice(props: {
  defaults: InvoiceDraft; logoUrl: string | null; savedClients: SavedClient[]; userId: string; defaultCompany: string; fromImport: boolean;
}) {
  const [draft, setDraft] = useState<InvoiceDraft | null>(props.fromImport ? null : props.defaults);
  const [imported, setImported] = useState(false);
  useEffect(() => {
    if (!props.fromImport) return;
    let d: InvoiceDraft | null = null;
    try {
      const raw = sessionStorage.getItem(IMPORT_KEY);
      if (raw) d = { ...props.defaults, ...(JSON.parse(raw) as InvoiceDraft) };
      sessionStorage.removeItem(IMPORT_KEY);
    } catch {}
    setImported(!!d);
    setDraft(d || props.defaults);
  }, [props.fromImport, props.defaults]);
  if (!draft) return <p>Loading…</p>;
  const sameLogo = draft.logoPath && draft.logoPath === props.defaults.logoPath;
  return (
    <InvoiceEditor
      initial={draft}
      logoUrl={imported && !sameLogo ? null : props.logoUrl}
      savedClients={props.savedClients}
      userId={props.userId}
      defaultCompany={props.defaultCompany}
      startDirty={imported}
    />
  );
}

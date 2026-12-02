"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { clientName, fmtDate, money, viewStatus } from "@/lib/invoice";
import type { InvoiceRow } from "@/lib/types";
import { deleteInvoice, duplicateInvoice } from "@/app/(app)/invoices/actions";
import { Icon } from "../Icon";
import { Confirm } from "../Modal";
import { useToast } from "../Toast";

type SortKey = "number" | "client" | "issue_date" | "due_date" | "total";

export function InvoiceTable({ rows }: { rows: InvoiceRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [sort, setSort] = useState<{ k: SortKey; d: 1 | -1 }>({ k: "issue_date", d: -1 });
  const [del, setDel] = useState<InvoiceRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const sorted = useMemo(() => {
    const val = (r: InvoiceRow): string | number => {
      switch (sort.k) {
        case "number": return parseInt(r.number.replace(/\D/g, "")) || 0;
        case "client": return clientName(r.client_snapshot).toLowerCase();
        case "total": return Number(r.total) || 0;
        default: return r[sort.k] || "";
      }
    };
    return [...rows].sort((a, b) => {
      const A = val(a), B = val(b);
      return (A > B ? 1 : A < B ? -1 : 0) * sort.d || b.created_at.localeCompare(a.created_at);
    });
  }, [rows, sort]);

  const th = (k: SortKey, label: string, cls = "") => (
    <th className={cls} aria-sort={sort.k === k ? (sort.d > 0 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => setSort(sort.k === k ? { k, d: (-sort.d) as 1 | -1 } : { k, d: k === "client" || k === "number" ? 1 : -1 })}>
        {label}{sort.k === k ? (sort.d > 0 ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );

  const dup = async (id: string) => {
    setBusy(id);
    const r = await duplicateInvoice(id);
    setBusy(null);
    if (r.ok && r.id) router.push(`/invoices/${r.id}`);
    else if (!r.ok) toast.show(r.error);
  };
  const remove = async () => {
    if (!del) return;
    setBusy(del.id);
    const r = await deleteInvoice(del.id);
    setBusy(null);
    setDel(null);
    toast.show(r.ok ? "Invoice deleted" : r.error);
    router.refresh();
  };

  return (
    <div className="card tbl">
      <table className="stack">
        <thead>
          <tr>
            {th("number", "Invoice")}{th("client", "Client")}{th("issue_date", "Issue date")}{th("due_date", "Due date")}
            <th>Status</th>{th("total", "Amount", "num")}<th><span className="sub" style={{ textAlign: "right" }}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const s = viewStatus(r.status, r.due_date);
            const open = () => router.push(`/invoices/${r.id}`);
            return (
              <tr key={r.id} tabIndex={0} onClick={(e) => !(e.target as HTMLElement).closest("button,a") && open()} onKeyDown={(e) => e.key === "Enter" && open()}>
                <td data-l="Invoice"><b>#{r.number}</b>{r.source !== "manual" && <span className="sub">{r.source === "import" ? "Imported" : "Copy"}</span>}</td>
                <td data-l="Client">{clientName(r.client_snapshot) || <span className="sub">No client</span>}<span className="sub">{r.client_snapshot?.email || ""}</span></td>
                <td data-l="Issue date" className="nowrap">{fmtDate(r.issue_date)}</td>
                <td data-l="Due date" className="nowrap">{fmtDate(r.due_date)}</td>
                <td data-l="Status"><span className={`badge b-${s}`}>{s[0].toUpperCase() + s.slice(1)}</span></td>
                <td data-l="Amount" className="num"><b>{money(Number(r.total), r.currency)}</b></td>
                <td data-l="Actions">
                  <div className="acts">
                    <a className="ib" title="Download PDF" aria-label="Download PDF" href={`/api/invoices/${r.id}/pdf`}><Icon name="dl" /></a>
                    <button className="ib" title="Duplicate" aria-label="Duplicate" disabled={busy === r.id} onClick={() => dup(r.id)}><Icon name="copy" /></button>
                    <button className="ib" title="Delete" aria-label="Delete" onClick={() => setDel(r)}><Icon name="trash" /></button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {del && (
        <Confirm title={`Delete invoice #${del.number}?`} body="This permanently removes the invoice. It can’t be undone." okLabel="Delete invoice" danger busy={busy === del.id} onOk={remove} onCancel={() => setDel(null)} />
      )}
      {toast.node}
    </div>
  );
}

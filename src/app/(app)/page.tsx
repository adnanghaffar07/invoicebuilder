import Link from "next/link";
import { Suspense } from "react";
import { getUser } from "@/lib/supabase/server";
import { today, viewStatus } from "@/lib/invoice";
import type { InvoiceRow } from "@/lib/types";
import { Filters } from "@/components/dashboard/Filters";
import { InvoiceTable } from "@/components/dashboard/InvoiceTable";
import { Icon } from "@/components/Icon";
import { money } from "@/lib/invoice";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";

function byCurrency(rows: InvoiceRow[]) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.currency, (m.get(r.currency) || 0) + Number(r.total || 0));
  return m.size ? [...m].map(([c, v]) => money(v, c)).join(" · ") : money(0, "USD");
}

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const from = one(sp.from);
  const to = one(sp.to);
  const status = one(sp.status) || "all";
  const { supabase } = await getUser();

  let query = supabase
    .from("invoices")
    .select("id,number,status,issue_date,due_date,currency,total,client_snapshot,source,created_at")
    .order("issue_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) query = query.gte("issue_date", from);
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) query = query.lte("issue_date", to);
  const t = today();
  if (status === "overdue") query = query.eq("status", "sent").lt("due_date", t);
  else if (status === "sent") query = query.eq("status", "sent").or(`due_date.is.null,due_date.gte.${t}`);
  else if (status === "draft" || status === "paid") query = query.eq("status", status);
  if (q) {
    // Strip characters that have meaning in PostgREST filter syntax.
    const s = q.replace(/[,()*%\\:"']/g, " ").trim();
    if (s) {
      const like = `%${s}%`;
      query = query.or(
        [
          `number.ilike.${like}`,
          `client_snapshot->>company.ilike.${like}`,
          `client_snapshot->>email.ilike.${like}`,
          `client_snapshot->>first.ilike.${like}`,
          `client_snapshot->>last.ilike.${like}`,
          `sender_snapshot->>company.ilike.${like}`,
        ].join(","),
      );
    }
  }

  const [{ data, error }, countRes] = await Promise.all([
    query,
    supabase.from("invoices").select("id", { count: "exact", head: true }),
  ]);
  const rows = (data || []) as InvoiceRow[];
  const all = countRes.count ?? rows.length;
  const unpaid = rows.filter((r) => ["sent", "overdue"].includes(viewStatus(r.status, r.due_date)));
  const paid = rows.filter((r) => r.status === "paid");
  const filtered = !!(q || from || to || status !== "all");

  return (
    <>
      <div className="top">
        <h1>Invoices</h1>
        <span style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="btn o" href="/invoices/import"><Icon name="up" />Import invoice</Link>
          <Link className="btn" href="/invoices/new"><Icon name="plus" />New invoice</Link>
        </span>
      </div>

      {error && <div className="banner">Couldn’t load invoices: {error.message}</div>}

      <div className="stats">
        <div className="stat"><b>{rows.length}</b><span>{filtered ? `of ${all} invoices` : "invoices"}</span></div>
        <div className="stat"><b>{byCurrency(rows)}</b><span>billed</span></div>
        <div className="stat"><b>{byCurrency(unpaid)}</b><span>outstanding ({unpaid.length})</span></div>
        <div className="stat"><b>{byCurrency(paid)}</b><span>paid ({paid.length})</span></div>
      </div>

      <Suspense fallback={null}>
        <Filters />
      </Suspense>

      {all === 0 ? (
        <div className="card empty">
          <h2>No invoices yet</h2>
          <p>Create your first invoice, or import one from your current invoicing system.</p>
          <div className="row">
            <Link className="btn" href="/invoices/new"><Icon name="plus" />New invoice</Link>
            <Link className="btn o" href="/invoices/import"><Icon name="up" />Import an invoice</Link>
          </div>
        </div>
      ) : rows.length === 0 ? (
        <div className="card empty">
          <h2>No invoices match</h2>
          <p>Try a different search or date range.</p>
          <div className="row"><Link className="btn g" href="/">Clear filters</Link></div>
        </div>
      ) : (
        <InvoiceTable rows={rows} />
      )}
    </>
  );
}

"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Icon } from "../Icon";
import { addDays, isoDate, today } from "@/lib/invoice";

const PRESETS: [string, string][] = [
  ["all", "All time"], ["month", "This month"], ["last", "Last month"], ["30", "Last 30 days"],
  ["quarter", "This quarter"], ["year", "This year"], ["custom", "Custom range"],
];
const STATUSES: [string, string][] = [["all", "All"], ["draft", "Draft"], ["sent", "Sent"], ["overdue", "Overdue"], ["paid", "Paid"]];

function rangeFor(p: string): [string, string] {
  const t = new Date(), y = t.getFullYear(), m = t.getMonth();
  switch (p) {
    case "month": return [isoDate(new Date(y, m, 1)), isoDate(new Date(y, m + 1, 0))];
    case "last": return [isoDate(new Date(y, m - 1, 1)), isoDate(new Date(y, m, 0))];
    case "30": return [addDays(today(), -30), today()];
    case "quarter": { const q = Math.floor(m / 3) * 3; return [isoDate(new Date(y, q, 1)), isoDate(new Date(y, q + 3, 0))]; }
    case "year": return [isoDate(new Date(y, 0, 1)), isoDate(new Date(y, 11, 31))];
    default: return ["", ""];
  }
}

export function Filters() {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(sp.get("q") || "");
  const preset = sp.get("preset") || (sp.get("from") || sp.get("to") ? "custom" : "all");
  const status = sp.get("status") || "all";

  const push = (patch: Record<string, string>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v && v !== "all") next.set(k, v);
      else next.delete(k);
    }
    start(() => router.replace(`${path}?${next.toString()}`, { scroll: false }));
  };

  useEffect(() => {
    if ((sp.get("q") || "") === q) return;
    const t = setTimeout(() => push({ q }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const setPreset = (p: string) => {
    if (p === "custom") return push({ preset: "custom" });
    const [from, to] = rangeFor(p);
    push({ preset: p === "all" ? "" : p, from, to });
  };
  const active = !!(sp.get("q") || sp.get("from") || sp.get("to") || status !== "all");

  return (
    <>
      <form className="filters" onSubmit={(e) => e.preventDefault()} aria-busy={pending}>
        <label className="fld grow">
          Search
          <span className="sw">
            <Icon name="search" />
            <input className="inp" type="search" placeholder="Invoice #, client, email, company…" value={q} onChange={(e) => setQ(e.target.value)} />
          </span>
        </label>
        <label className="fld">
          Issue date
          <select className="inp" value={preset} onChange={(e) => setPreset(e.target.value)}>
            {PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="fld">
          From
          <input className="inp" type="date" value={sp.get("from") || ""} onChange={(e) => push({ preset: "custom", from: e.target.value })} />
        </label>
        <label className="fld">
          To
          <input className="inp" type="date" value={sp.get("to") || ""} onChange={(e) => push({ preset: "custom", to: e.target.value })} />
        </label>
        {active && (
          <button type="button" className="btn g" onClick={() => { setQ(""); start(() => router.replace(path, { scroll: false })); }}>
            Clear
          </button>
        )}
      </form>
      <div className="chips" role="group" aria-label="Status">
        {STATUSES.map(([v, l]) => (
          <button key={v} type="button" className={`chip${status === v ? " on" : ""}`} aria-pressed={status === v} onClick={() => push({ status: v })}>
            {l}
          </button>
        ))}
      </div>
    </>
  );
}

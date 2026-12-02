"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { contactLines, draftFromImport, fmtDate, money, num, totals } from "@/lib/invoice";
import type { InvoiceDraft, ParsedInvoice } from "@/lib/types";
import { saveInvoice } from "@/app/(app)/invoices/actions";
import { IMPORT_KEY } from "../editor/NewInvoice";
import { Icon } from "../Icon";

type Result = { importId: string | null; method: "ai" | "pdf_text"; note: string; parsed: ParsedInvoice; fileName: string };

export function ImportFlow({ defaults, nextNumber, defaultCompany, aiEnabled }: {
  defaults: InvoiceDraft; nextNumber: string; defaultCompany: string; aiEnabled: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const ctl = useRef<AbortController | null>(null);
  const [stage, setStage] = useState<"pick" | "busy" | "review">("pick");
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [keepNumber, setKeepNumber] = useState(false);
  const [keepDates, setKeepDates] = useState(false);
  const [saving, setSaving] = useState(false);

  async function upload(file: File) {
    setError("");
    setStage("busy");
    ctl.current = new AbortController();
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/import", { method: "POST", body: fd, signal: ctl.current.signal });
      const body = await r.json().catch(() => ({ error: "The server returned an unexpected response." }));
      if (!r.ok) throw new Error(body.error || "Import failed.");
      setRes(body as Result);
      setKeepNumber(false);
      setKeepDates(false);
      setStage("review");
    } catch (e) {
      setError((e as Error).name === "AbortError" ? "Import stopped." : (e as Error).message);
      setStage("pick");
    }
  }

  const build = () =>
    draftFromImport(res!.parsed, { keepNumber, keepDates, nextNumber, defaults, importId: res!.importId });

  async function saveNow() {
    const d = build();
    setSaving(true);
    const s = d.sender.company.trim().toLowerCase();
    const r = await saveInvoice(d, !defaultCompany || s === defaultCompany.toLowerCase());
    setSaving(false);
    if (!r.ok) return setError(r.error);
    router.push(`/invoices/${r.id}`);
  }
  function openEditor() {
    try {
      sessionStorage.setItem(IMPORT_KEY, JSON.stringify(build()));
    } catch {}
    router.push("/invoices/new?from=import");
  }

  if (stage === "busy") {
    return (
      <Wrap>
        <div className="card busy">
          <div className="spin" aria-hidden="true" />
          <p>{aiEnabled ? "Claude is reading the invoice. This can take up to a minute." : "Reading the invoice…"}</p>
          <button className="btn g sm" onClick={() => ctl.current?.abort()}>Stop</button>
        </div>
      </Wrap>
    );
  }

  if (stage === "review" && res) {
    const v = build();
    const t = totals(v.items);
    const p = res.parsed;
    const lines = (c: InvoiceDraft["sender"], client = false) => [c.company, ...contactLines(c, client)].filter(Boolean).join("\n");
    const pay = Object.values(v.payment).filter(Boolean).join(" · ");
    return (
      <Wrap>
        <div className="card" style={{ padding: 20 }}>
          <p className="note" style={{ margin: "0 0 12px" }}>
            {res.method === "ai" ? "Read by Claude" : "Read from the PDF text"} from <b>{res.fileName}</b>. Check the details, then save a copy. You can edit everything afterwards.
            {res.note && <><br />{res.note}</>}
          </p>
          <div className="rv">
            <div><h4>From (sender)</h4><p>{lines(v.sender) || <span className="sub">Not found</span>}</p></div>
            <div><h4>To (client)</h4><p>{lines(v.client, true) || <span className="sub">Not found</span>}</p></div>
            <div className="full">
              <h4>Items · {v.currency}</h4>
              {v.items.some((i) => i.name || i.price) ? (
                <>
                  <table><tbody>
                    {v.items.map((i) => (
                      <tr key={i.key}>
                        <td>{i.name}{i.desc && <span className="sub">{i.desc}</span>}</td>
                        <td className="num">{i.qty} × {money(num(i.price), v.currency)}{i.tax ? ` + ${i.tax}%` : ""}</td>
                        <td className="num"><b>{money(num(i.qty) * num(i.price), v.currency)}</b></td>
                      </tr>
                    ))}
                  </tbody></table>
                  <p style={{ textAlign: "right", marginTop: 6 }}><b>Total {money(t.total, v.currency)}</b></p>
                </>
              ) : <p className="sub">No items found. You can add them in the editor.</p>}
            </div>
            <div className="full">
              <h4>Original invoice</h4>
              <p>Number {p.number || "not found"} · Issued {fmtDate(/^\d{4}-\d{2}-\d{2}$/.test(p.issueDate) ? p.issueDate : null)} · Due {fmtDate(/^\d{4}-\d{2}-\d{2}$/.test(p.dueDate) ? p.dueDate : null)}{pay ? `\nPayment: ${pay}` : ""}</p>
            </div>
          </div>
          <div className="opts">
            <label><input type="checkbox" checked={keepNumber} disabled={!p.number} onChange={(e) => setKeepNumber(e.target.checked)} /> Keep the original number (#{p.number || "—"}). Otherwise it becomes #{nextNumber}.</label>
            <label><input type="checkbox" checked={keepDates} onChange={(e) => setKeepDates(e.target.checked)} /> Keep the original dates. Otherwise it starts today with the same payment terms.</label>
          </div>
          {error && <p className="err">{error}</p>}
          <div className="mf">
            <button className="btn" onClick={saveNow} disabled={saving}><Icon name="save" />{saving ? "Saving…" : "Save as new invoice"}</button>
            <button className="btn o" onClick={openEditor}>Review in editor</button>
            <button className="btn g" onClick={() => { setRes(null); setStage("pick"); setError(""); }}>Import another file</button>
          </div>
        </div>
      </Wrap>
    );
  }

  return (
    <Wrap>
      <button
        type="button"
        className={`drop${drag ? " drag" : ""}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) void upload(f); }}
      >
        <Icon name="up" size={28} />
        <b>Choose an invoice file or drop it here</b>
        <span>
          {aiEnabled ? "PDF, PNG or JPG from any invoicing system, up to 4 MB." : "PDF from any invoicing system, up to 4 MB. (Image and scanned-PDF import turn on when ANTHROPIC_API_KEY is set.)"}
          <br />We read the sender, client, items and payment details; you review them and save a copy.
        </span>
      </button>
      <input ref={input} type="file" hidden accept={aiEnabled ? "application/pdf,image/png,image/jpeg,image/webp" : "application/pdf"} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
      {error && <p className="err">{error}</p>}
    </Wrap>
  );
}

function Wrap({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="top"><h1>Import an invoice</h1></div>
      <div style={{ maxWidth: 860 }}>{children}</div>
    </>
  );
}

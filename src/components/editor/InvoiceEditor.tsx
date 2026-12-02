"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CURRENCIES, LOCATIONS, TAX_RATES, blankItem, contactLines, key, money, num, totals } from "@/lib/invoice";
import type { CustomField, InvoiceDraft, Item, Loc, Party, Payment, SavedClient } from "@/lib/types";
import { saveInvoice, deleteInvoice } from "@/app/(app)/invoices/actions";
import { createClient, BUCKET } from "@/lib/supabase/client";
import { confirmLeave, setDirty as setGlobalDirty } from "@/lib/dirty";
import { BuildingIcon, Icon, ImgIcon } from "../Icon";
import { Confirm } from "../Modal";
import { useToast } from "../Toast";
import { ClientModal, CustomFieldModal, PaymentModal, SenderModal } from "./Modals";

type Props = {
  initial: InvoiceDraft;
  logoUrl: string | null;
  savedClients: SavedClient[];
  userId: string;
  defaultCompany: string;
  startDirty?: boolean;
};

type Open =
  | { kind: "sender" } | { kind: "client" } | { kind: "payment" }
  | { kind: "field"; field: CustomField | null } | { kind: "delete" } | null;

export function InvoiceEditor({ initial, logoUrl, savedClients, userId, defaultCompany, startDirty }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState<InvoiceDraft>(initial);
  const [dirty, setDirtyState] = useState(!!startDirty);
  const [open, setOpen] = useState<Open>(null);
  const [saving, setSaving] = useState(false);
  const [logo, setLogo] = useState<string | null>(logoUrl);
  const [uploading, setUploading] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastAdded = useRef<string | null>(null);

  const setDirty = (d: boolean) => {
    setDirtyState(d);
    setGlobalDirty(d);
  };
  const update = (patch: Partial<InvoiceDraft>) => {
    setV((o) => ({ ...o, ...patch }));
    setDirty(true);
  };
  const setItem = (k: string, patch: Partial<Item>) => update({ items: v.items.map((i) => (i.key === k ? { ...i, ...patch } : i)) });

  useEffect(() => {
    setGlobalDirty(!!startDirty);
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!document.body.dataset.dirty) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      setGlobalDirty(false);
    };
  }, [startDirty]);
  useEffect(() => {
    if (dirty) document.body.dataset.dirty = "1";
    else delete document.body.dataset.dirty;
  }, [dirty]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        void save();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (!lastAdded.current) return;
    document.querySelector<HTMLInputElement>(`[data-item="${lastAdded.current}"]`)?.focus();
    lastAdded.current = null;
  }, [v.items]);

  const t = totals(v.items);

  async function save(): Promise<string | null> {
    if (saving) return null;
    setSaving(true);
    const s = v.sender.company.trim().toLowerCase();
    const makeDefault = v.source !== "import" || !defaultCompany || !s || s === defaultCompany.toLowerCase();
    const r = await saveInvoice(v, makeDefault);
    setSaving(false);
    if (!r.ok) {
      toast.show(r.error);
      return null;
    }
    setDirty(false);
    toast.show(`Invoice #${v.number} saved`);
    if (!v.id && r.id) {
      setV((o) => ({ ...o, id: r.id!, importId: null }));
      router.replace(`/invoices/${r.id}`);
    } else {
      router.refresh();
    }
    return r.id || v.id;
  }

  async function pdf(inline: boolean) {
    let id = v.id;
    if (!id || dirty) id = await save();
    if (!id) return;
    const url = `/api/invoices/${id}/pdf${inline ? "?inline=1" : ""}`;
    if (inline) window.open(url, "_blank", "noopener");
    else window.location.href = url;
  }

  async function remove() {
    if (!v.id) {
      setDirty(false);
      router.push("/");
      return;
    }
    setSaving(true);
    const r = await deleteInvoice(v.id);
    setSaving(false);
    if (!r.ok) return toast.show(r.error);
    setDirty(false);
    router.push("/");
    router.refresh();
  }

  async function uploadLogo(file: File) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast.show("Choose a PNG or JPG image.");
    setUploading(true);
    try {
      const blob = await shrink(file);
      const path = `${userId}/logos/${Date.now()}-${key()}.png`;
      const sb = createClient();
      const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: "image/png", upsert: false });
      if (up.error) throw up.error;
      const signed = await sb.storage.from(BUCKET).createSignedUrl(path, 3600);
      setLogo(signed.data?.signedUrl || URL.createObjectURL(blob));
      update({ logoPath: path });
    } catch (e) {
      toast.show(`Logo upload failed: ${(e as Error).message}`);
    } finally {
      setUploading(false);
    }
  }

  const back = () => {
    if (confirmLeave()) router.push("/");
  };

  const sl = contactLines(v.sender);
  const cl = contactLines(v.client, true);
  const payRows = ([
    ["Bank", v.payment.bank], ["Beneficiary name", v.payment.beneficiary], ["Transfer type", v.payment.transferType],
    ["Account no", v.payment.account], ["Routing no", v.payment.routing], ["SWIFT / IBAN", v.payment.swift],
    ["Email", v.payment.email], ["Other", v.payment.other],
  ] as [string, string][]).filter((r) => r[1]);
  const currencies = CURRENCIES.includes(v.currency) ? CURRENCIES : [v.currency, ...CURRENCIES];

  const extras = (loc: Loc) => {
    const fields = v.custom.filter((c) => c.loc === loc);
    return (
      <>
        {fields.length > 0 && (
          <div className="cfs">
            {fields.map((c) => (
              <button key={c.key} type="button" className="cf" title="Edit custom field" onClick={() => setOpen({ kind: "field", field: c })}>
                <b>{c.name}:</b><span>{c.content}</span>
              </button>
            ))}
          </div>
        )}
        {v.showPayment && v.paymentLoc === loc && (
          <div className="block">
            <h3>
              Payment information
              <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <select className="inp locsel" aria-label="Payment information location" value={v.paymentLoc} onChange={(e) => update({ paymentLoc: e.target.value as Loc })}>
                  {LOCATIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <button type="button" className="btn g sm" onClick={() => setOpen({ kind: "payment" })}>Edit</button>
                <button type="button" className="btn g sm" onClick={() => update({ showPayment: false })}>Remove</button>
              </span>
            </h3>
            {payRows.length ? (
              <div className="pay">{payRows.map(([l, x]) => <div key={l}><span>{l}:</span> {x}</div>)}</div>
            ) : (
              <p className="sub">No payment details yet.</p>
            )}
          </div>
        )}
        {v.showNotes && v.notesLoc === loc && (
          <div className="block">
            <h3>
              <label htmlFor="m-notes">Description</label>
              <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <select className="inp locsel" aria-label="Description location" value={v.notesLoc} onChange={(e) => update({ notesLoc: e.target.value as Loc })}>
                  {LOCATIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <button type="button" className="btn g sm" onClick={() => update({ showNotes: false, notes: "" })}>Remove</button>
              </span>
            </h3>
            <textarea id="m-notes" className="inp" placeholder="Notes, terms or a thank-you message shown on the invoice" value={v.notes} onChange={(e) => update({ notes: e.target.value })} />
          </div>
        )}
      </>
    );
  };

  return (
    <>
      <div className="top">
        <button type="button" className="back" onClick={back}><Icon name="back" />All invoices</button>
        {v.source === "import" && !v.id && <span className="pv-note">Imported copy, not saved yet</span>}
      </div>
      <div className="ed">
        <section className="paper" aria-label={`Invoice ${v.number}`}>
          <div className="phead">
            <div style={{ display: "grid", gap: 6, justifyItems: "start" }}>
            <button
              type="button"
              className={`logo${logo ? " has" : ""}${drag ? " drag" : ""}`}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) void uploadLogo(f); }}
              aria-label={logo ? "Change logo" : "Choose logo"}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo ? <img src={logo} alt="Company logo" /> : (<><ImgIcon /><span>{uploading ? "Uploading…" : "Choose logo or drop it here"}</span></>)}
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void uploadLogo(f); }} />
            {logo && <button type="button" className="linkbtn" style={{ minHeight: 0 }} onClick={() => { setLogo(null); update({ logoPath: null }); }}>Remove logo</button>}
            </div>
            <div className="meta">
              <label htmlFor="m-num">Invoice</label>
              <input id="m-num" className="inp" value={v.number} onChange={(e) => update({ number: e.target.value })} />
              <label htmlFor="m-iss">Issue date</label>
              <input id="m-iss" className="inp" type="date" value={v.issueDate} onChange={(e) => update({ issueDate: e.target.value })} />
              <label htmlFor="m-due">Due date</label>
              <input id="m-due" className="inp" type="date" value={v.dueDate} onChange={(e) => update({ dueDate: e.target.value })} />
              <label htmlFor="m-st">Status</label>
              <select id="m-st" className="inp" value={v.status} onChange={(e) => update({ status: e.target.value as InvoiceDraft["status"] })}>
                <option value="draft">Draft</option><option value="sent">Sent</option><option value="paid">Paid</option>
              </select>
            </div>
          </div>

          <div className="parties">
            <div>
              <h3>From</h3>
              <button type="button" className="party" onClick={() => setOpen({ kind: "sender" })}>
                <span className="av sq"><BuildingIcon /></span>
                <span>
                  <span className="nm">{v.sender.company || "Sender name"}</span>
                  <span className="ct">{sl.length ? sl.slice(0, 5).join("\n") : "Sender contact details"}</span>
                </span>
              </button>
              {extras("sender")}
            </div>
            <div>
              <h3>To</h3>
              <button type="button" className="party" onClick={() => setOpen({ kind: "client" })}>
                <span className="av"><Icon name="user" /></span>
                <span>
                  <span className="nm">{v.client.company || "Recipient name"}</span>
                  <span className="ct">{cl.length ? cl.slice(0, 5).join("\n") : "Recipient contact details"}</span>
                </span>
              </button>
              {extras("client")}
            </div>
          </div>

          {extras("above")}

          <div className="items" style={{ marginTop: 22 }}>
            <div className="ihead"><span>Name</span><span>Quantity</span><span>Unit price</span><span>Tax</span><span>Subtotal</span><span /></div>
            {v.items.length === 0 && <div className="noitems">No items. Add one below.</div>}
            {v.items.map((it) => {
              const rates = TAX_RATES.includes(it.tax) ? TAX_RATES : [...TAX_RATES, it.tax].sort((a, b) => a - b);
              return (
                <div className="item" key={it.key}>
                  <div className="irow">
                    <input className="inp nmc" aria-label="Item name" placeholder="Item name" data-item={it.key} value={it.name} onChange={(e) => setItem(it.key, { name: e.target.value })} />
                    <input className="inp" aria-label="Quantity" inputMode="decimal" placeholder="Qty" value={it.qty} onChange={(e) => setItem(it.key, { qty: e.target.value })} />
                    <input className="inp" aria-label="Unit price" inputMode="decimal" placeholder="0.00" value={it.price} onChange={(e) => setItem(it.key, { price: e.target.value })} />
                    <select className="inp" aria-label="Tax" value={it.tax} onChange={(e) => setItem(it.key, { tax: Number(e.target.value) })}>
                      {rates.map((r) => <option key={r} value={r}>{r ? `${r}%` : "Non Taxable"}</option>)}
                    </select>
                    <div className="st">{money(num(it.qty) * num(it.price), v.currency)}</div>
                  </div>
                  <div className="desc-wrap">
                    <input className="inp" aria-label="Item description" placeholder="Description" value={it.desc} onChange={(e) => setItem(it.key, { desc: e.target.value })} />
                    <div className="ia">
                      <button type="button" className="ib del" aria-label="Remove this item" title="Remove this item" onClick={() => update({ items: v.items.filter((i) => i.key !== it.key) })}>
                        <Icon name="trash" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <button type="button" className="add" onClick={() => { const n = blankItem(); lastAdded.current = n.key; update({ items: [...v.items, n] }); }}>
            <Icon name="plus" />Add new invoice item
          </button>

          {extras("items")}

          <div className="sum">
            <div className="g">
              <span className="lbl">Invoice summary</span>
              <select className="inp" aria-label="Currency" value={v.currency} onChange={(e) => update({ currency: e.target.value })}>
                {currencies.map((c) => <option key={c}>{c}</option>)}
              </select>
              <span className="lbl">Subtotal</span><span className="v">{money(t.sub, v.currency)}</span>
              <span className="lbl">Tax</span><span className="v">{money(t.tax, v.currency)}</span>
              <span className="lbl tot">Total</span><span className="v tot">{money(t.total, v.currency)}</span>
            </div>
          </div>
          {extras("summary")}
        </section>

        <aside className="side" aria-label="Invoice actions">
          <button type="button" className="btn o" onClick={() => setOpen({ kind: "field", field: null })}><Icon name="plus" />Add custom field</button>
          <button type="button" className="btn o" onClick={() => setOpen({ kind: "sender" })}><Icon name="doc" />{v.sender.company ? "Edit" : "Add"} company info</button>
          <button type="button" className="btn o" onClick={() => setOpen({ kind: "client" })}><Icon name="user" />{v.client.company ? "Edit" : "Add"} client info</button>
          <button type="button" className="btn o" onClick={() => { if (!v.showNotes) update({ showNotes: true }); setTimeout(() => document.getElementById("m-notes")?.focus(), 30); }}>
            <Icon name="doc" />{v.showNotes ? "Edit" : "Add"} description
          </button>
          <button type="button" className="btn o" onClick={() => setOpen({ kind: "payment" })}><Icon name="cash" />{v.showPayment ? "Edit" : "Add"} payment</button>
          <hr />
          <button type="button" className="btn" onClick={() => setOpen({ kind: "delete" })}><Icon name="trash" />Delete invoice</button>
          <button type="button" className="btn" onClick={() => pdf(true)} disabled={saving}><Icon name="eye" />Preview</button>
          <button type="button" className="btn" onClick={() => pdf(false)} disabled={saving}><Icon name="dl" />Download PDF</button>
          <button type="button" className="btn" onClick={() => save()} disabled={saving}><Icon name="save" />{saving ? "Saving…" : "Save"}</button>
          <div className="dirty">{dirty ? "Unsaved changes" : !v.id ? "New invoice, not saved yet" : ""}</div>
        </aside>
      </div>

      {open?.kind === "sender" && (
        <SenderModal value={v.sender} onClose={() => setOpen(null)} onSave={(p: Party) => { update({ sender: p }); setOpen(null); }} />
      )}
      {open?.kind === "client" && (
        <ClientModal value={v.client} currency={v.currency} saved={savedClients} onClose={() => setOpen(null)}
          onSave={(p, currency) => { update({ client: p, currency }); setOpen(null); }} />
      )}
      {open?.kind === "payment" && (
        <PaymentModal value={v.payment} loc={v.paymentLoc} onClose={() => setOpen(null)} onSave={(p: Payment, loc: Loc) => { update({ payment: p, paymentLoc: loc, showPayment: true }); setOpen(null); }} />
      )}
      {open?.kind === "field" && (
        <CustomFieldModal
          value={open.field}
          onClose={() => setOpen(null)}
          onDelete={() => { update({ custom: v.custom.filter((c) => c.key !== open.field?.key) }); setOpen(null); }}
          onSave={(f) => {
            const k = open.field?.key;
            update({ custom: k ? v.custom.map((c) => (c.key === k ? { ...c, ...f } : c)) : [...v.custom, { key: key(), ...f }] });
            setOpen(null);
          }}
        />
      )}
      {open?.kind === "delete" && (
        <Confirm
          title={v.id ? `Delete invoice #${v.number}?` : "Discard this invoice?"}
          body={v.id ? "This permanently removes the invoice. It can’t be undone." : "This invoice hasn’t been saved. Your changes will be lost."}
          okLabel={v.id ? "Delete invoice" : "Discard"}
          danger
          busy={saving}
          onOk={remove}
          onCancel={() => setOpen(null)}
        />
      )}
      {toast.node}
    </>
  );
}

/** Downscale a logo to at most 480×200 and return it as PNG. */
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("That image could not be read"));
      i.src = url;
    });
    const sc = Math.min(1, 480 / img.width, 200 / img.height);
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(img.width * sc));
    cv.height = Math.max(1, Math.round(img.height * sc));
    cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
    return await new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("Could not process image"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

"use client";
import { useState } from "react";
import { COUNTRIES, CURRENCIES, LOCATIONS, blankParty, clientName } from "@/lib/invoice";
import type { CustomField, Loc, Party, Payment, SavedClient } from "@/lib/types";
import { Modal } from "../Modal";
import { Icon } from "../Icon";

type FieldProps = { label: string; value: string; onChange: (v: string) => void; req?: boolean; type?: string; ph?: string; full?: boolean; area?: boolean; autoFocus?: boolean };
function Field({ label, value, onChange, req, type = "text", ph, full, area, autoFocus }: FieldProps) {
  return (
    <label className={full ? "full" : ""}>
      <span className={req ? "req" : ""}>{label}</span>
      {area ? (
        <textarea className="inp" value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className="inp" type={type} value={value} placeholder={ph} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

function CountrySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const list = value && !COUNTRIES.includes(value) ? [value, ...COUNTRIES] : COUNTRIES;
  return (
    <label>
      <span>Country</span>
      <select className="inp" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">-</option>
        {list.map((c) => <option key={c}>{c}</option>)}
      </select>
    </label>
  );
}

function Phone({ code, phone, set }: { code: string; phone: string; set: (k: "phoneCode" | "phone", v: string) => void }) {
  return (
    <label>
      <span>Phone number</span>
      <span className="ph">
        <input className="inp" aria-label="Country code" value={code} onChange={(e) => set("phoneCode", e.target.value)} />
        <input className="inp" aria-label="Phone number" inputMode="tel" placeholder="555 123 4567" value={phone} onChange={(e) => set("phone", e.target.value)} />
      </span>
    </label>
  );
}

export function SenderModal({ value, onSave, onClose }: { value: Party; onSave: (p: Party) => void; onClose: () => void }) {
  const [p, setP] = useState<Party>({ ...value });
  const [err, setErr] = useState("");
  const set = (k: keyof Party, v: string) => setP((o) => ({ ...o, [k]: v }));
  return (
    <Modal title="Company information" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!p.company.trim()) return setErr("Company / Sender name is required."); onSave(trimAll(p)); }}>
        <div className="fg">
          <Field label="Company / Sender name" req autoFocus value={p.company} onChange={(v) => set("company", v)} />
          <Field label="Tax Registration Number" value={p.taxId} onChange={(v) => set("taxId", v)} />
          <Field label="First name" value={p.first} onChange={(v) => set("first", v)} />
          <Field label="Last name" value={p.last} onChange={(v) => set("last", v)} />
          <Field label="Address line 1" value={p.addr1} onChange={(v) => set("addr1", v)} />
          <Field label="Address line 2" value={p.addr2} onChange={(v) => set("addr2", v)} />
          <Field label="Postal code" value={p.postal} onChange={(v) => set("postal", v)} />
          <Field label="City" value={p.city} onChange={(v) => set("city", v)} />
          <CountrySelect value={p.country} onChange={(v) => set("country", v)} />
          <Phone code={p.phoneCode} phone={p.phone} set={set} />
          <Field label="Email" type="email" value={p.email} onChange={(v) => set("email", v)} />
          <Field label="Web site" ph="https://" value={p.web} onChange={(v) => set("web", v)} />
        </div>
        <p className="err">{err}</p>
        <div className="mf">
          <button type="button" className="btn g" onClick={onClose}>Cancel</button>
          <button className="btn">✓ Set sender data</button>
        </div>
      </form>
    </Modal>
  );
}

export function ClientModal({ value, currency, saved, onSave, onClose }: {
  value: Party; currency: string; saved: SavedClient[]; onSave: (p: Party, currency: string) => void; onClose: () => void;
}) {
  const [p, setP] = useState<Party>({ ...value });
  const [cur, setCur] = useState(currency);
  const [err, setErr] = useState("");
  const set = (k: keyof Party, v: string) => setP((o) => ({ ...o, [k]: v }));
  const currencies = CURRENCIES.includes(cur) ? CURRENCIES : [cur, ...CURRENCIES];
  return (
    <Modal title="Recipient Information" onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!p.company.trim() || !p.email.trim()) return setErr("Company name and email address are required.");
        onSave(trimAll(p), cur);
      }}>
        {saved.length > 0 && (
          <label className="fld" style={{ marginBottom: 14 }}>
            Choose a saved client
            <select className="inp" defaultValue="" onChange={(e) => {
              const c = saved.find((s) => s.id === e.target.value);
              if (c) setP({ ...blankParty(), ...stripId(c) });
            }}>
              <option value="">—</option>
              {saved.map((c) => <option key={c.id} value={c.id}>{clientName(c)}{c.email ? ` · ${c.email}` : ""}</option>)}
            </select>
          </label>
        )}
        <div className="fg">
          <Field label="Company name" req autoFocus value={p.company} onChange={(v) => set("company", v)} />
          <CountrySelect value={p.country} onChange={(v) => set("country", v)} />
          <Field label="First name" value={p.first} onChange={(v) => set("first", v)} />
          <Field label="Last name" value={p.last} onChange={(v) => set("last", v)} />
          <Field label="Email address" req type="email" value={p.email} onChange={(v) => set("email", v)} />
          <Phone code={p.phoneCode} phone={p.phone} set={set} />
          <Field label="Address line 1" value={p.addr1} onChange={(v) => set("addr1", v)} />
          <Field label="Address line 2" value={p.addr2} onChange={(v) => set("addr2", v)} />
          <Field label="Postal code" value={p.postal} onChange={(v) => set("postal", v)} />
          <Field label="City" value={p.city} onChange={(v) => set("city", v)} />
          <Field label="Web site" ph="https://" value={p.web} onChange={(v) => set("web", v)} />
          <label>
            <span>Invoice currency</span>
            <select className="inp" value={cur} onChange={(e) => setCur(e.target.value)}>
              {currencies.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <Field label="Additional info" area full value={p.info} onChange={(v) => set("info", v)} />
        </div>
        <p className="err">{err}</p>
        <div className="mf">
          <button type="button" className="btn g" onClick={onClose}>Cancel</button>
          <button className="btn">✓ Set recipient data</button>
        </div>
      </form>
    </Modal>
  );
}

export function PaymentModal({ value, loc: initialLoc, onSave, onClose }: { value: Payment; loc: Loc; onSave: (p: Payment, loc: Loc) => void; onClose: () => void }) {
  const [p, setP] = useState<Payment>({ ...value });
  const [loc, setLoc] = useState<Loc>(initialLoc);
  const set = (k: keyof Payment, v: string) => setP((o) => ({ ...o, [k]: v }));
  return (
    <Modal title="Payment information" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave(trimAll(p), loc); }}>
        <div className="fg">
          <label className="full">
            <span>Display location</span>
            <select className="inp" value={loc} onChange={(e) => setLoc(e.target.value as Loc)}>
              {LOCATIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <Field label="Bank" autoFocus value={p.bank} onChange={(v) => set("bank", v)} />
          <Field label="Beneficiary name" value={p.beneficiary} onChange={(v) => set("beneficiary", v)} />
          <Field label="Transfer type" ph="e.g. Business Checking, Wire, ACH" value={p.transferType} onChange={(v) => set("transferType", v)} />
          <Field label="Account no" value={p.account} onChange={(v) => set("account", v)} />
          <Field label="Routing no" value={p.routing} onChange={(v) => set("routing", v)} />
          <Field label="SWIFT / IBAN" value={p.swift} onChange={(v) => set("swift", v)} />
          <Field label="Payment email" type="email" value={p.email} onChange={(v) => set("email", v)} />
          <Field label="Other instructions" value={p.other} onChange={(v) => set("other", v)} />
        </div>
        <p className="note">New invoices start with your saved company and payment details.</p>
        <div className="mf">
          <button type="button" className="btn g" onClick={onClose}>Cancel</button>
          <button className="btn">✓ Set payment data</button>
        </div>
      </form>
    </Modal>
  );
}

export function CustomFieldModal({ value, onSave, onDelete, onClose }: {
  value: CustomField | null; onSave: (f: { loc: Loc; name: string; content: string }) => void; onDelete?: () => void; onClose: () => void;
}) {
  const [loc, setLoc] = useState<Loc>(value?.loc || "sender");
  const [name, setName] = useState(value?.name || "");
  const [content, setContent] = useState(value?.content || "");
  const [err, setErr] = useState("");
  return (
    <Modal title={value ? "Edit custom field" : "Add custom field"} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || !content.trim()) return setErr("Name and content are required.");
        onSave({ loc, name: name.trim(), content: content.trim() });
      }}>
        <div className="fg">
          <label className="full">
            <span className="req">Display location</span>
            <select className="inp" value={loc} onChange={(e) => setLoc(e.target.value as Loc)}>
              {LOCATIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <Field label="Name" req full autoFocus ph="e.g. PO number, Project, VAT note" value={name} onChange={setName} />
          <Field label="Content" req full area value={content} onChange={setContent} />
        </div>
        <p className="err">{err}</p>
        <div className="mf">
          {value && onDelete ? (
            <button type="button" className="btn r" onClick={onDelete}><Icon name="trash" />Delete</button>
          ) : (
            <button type="button" className="btn g" onClick={onClose}>Cancel</button>
          )}
          <button className="btn">✓ {value ? "Update" : "Add"} field</button>
        </div>
      </form>
    </Modal>
  );
}

function trimAll<T extends object>(o: T): T {
  const r = { ...o } as Record<string, unknown>;
  for (const k in r) if (typeof r[k] === "string") r[k] = (r[k] as string).trim();
  return r as T;
}
function stripId(c: SavedClient): Partial<Party> {
  const { id: _id, ...rest } = c;
  return rest;
}

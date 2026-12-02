"use client";
import { useEffect, useRef } from "react";
import { Icon } from "./Icon";

export function Modal({ title, onClose, children, small }: { title: string; onClose: () => void; children: React.ReactNode; small?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    if (!ref.current?.contains(document.activeElement)) {
      ref.current?.querySelector<HTMLElement>("[autofocus],input,select,textarea,button")?.focus();
    }
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`mod${small ? " sm" : ""}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="mh">
          <h2>{title}</h2>
          <button type="button" className="ib" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirm({ title, body, okLabel, danger, busy, onOk, onCancel }: {
  title: string; body: string; okLabel: string; danger?: boolean; busy?: boolean; onOk: () => void; onCancel: () => void;
}) {
  return (
    <Modal title={title} onClose={onCancel} small>
      <p>{body}</p>
      <div className="mf">
        <button type="button" className="btn g" onClick={onCancel}>Cancel</button>
        <button type="button" className={`btn${danger ? " r" : ""}`} onClick={onOk} disabled={busy}>{busy ? "Working…" : okLabel}</button>
      </div>
    </Modal>
  );
}

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";
import { confirmLeave } from "@/lib/dirty";

export function NavLinks() {
  const path = usePathname();
  const guard = (e: React.MouseEvent) => {
    if (!confirmLeave()) e.preventDefault();
  };
  return (
    <>
      <Link className="brand" href="/" onClick={guard}>
        <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
          <rect x="4" y="2" width="20" height="24" rx="3" fill="#0a46f5" />
          <path d="M9 9h10M9 13h10M9 17h6" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </svg>
        Invoice Builder
      </Link>
      <Link className={`nav${path === "/" ? " on" : ""}`} href="/" onClick={guard}>
        <Icon name="list" /> All invoices
      </Link>
      <Link className={`nav${path === "/invoices/new" ? " on" : ""}`} href="/invoices/new" onClick={guard}>
        <Icon name="plus" /> New invoice
      </Link>
      <Link className={`nav${path === "/invoices/import" ? " on" : ""}`} href="/invoices/import" onClick={guard}>
        <Icon name="up" /> Import invoice
      </Link>
    </>
  );
}

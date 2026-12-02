"use client";
import { useActionState, useState } from "react";
import { continueAsGuest, signIn, signUp, type AuthState } from "./actions";

const FEATURES = [
  "Create invoices with your logo, tax and custom fields",
  "Search and filter every invoice by date and status",
  "Import invoices from any other system",
  "Download clean PDFs ready to send",
];

export default function LoginPage() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [inState, inAction, inPending] = useActionState<AuthState, FormData>(signIn, {});
  const [upState, upAction, upPending] = useActionState<AuthState, FormData>(signUp, {});
  const [guestState, guestAction, guestPending] = useActionState<AuthState, FormData>(continueAsGuest, {});
  const state = mode === "in" ? inState : upState;
  const pending = mode === "in" ? inPending : upPending;

  return (
    <div className="auth">
      <section className="auth-side" aria-hidden="true">
        <div className="brand"><Logo /> Invoice Builder</div>
        <div className="auth-pitch">
          <h2>Invoices that look sharp and get paid.</h2>
          <ul>{FEATURES.map((f) => <li key={f}><Check />{f}</li>)}</ul>
        </div>
        <MiniInvoice />
      </section>

      <section className="auth-main">
        <div className="auth-card">
          <div className="brand dark auth-mobile-brand"><Logo /> Invoice Builder</div>
          <h1>{mode === "in" ? "Welcome back" : "Create your account"}</h1>
          <p className="sub">{mode === "in" ? "Sign in to see your invoices." : "Free. Your invoices stay private to you."}</p>

          <div className="seg" role="tablist" aria-label="Account">
            <button type="button" role="tab" aria-selected={mode === "in"} className={mode === "in" ? "on" : ""} onClick={() => setMode("in")}>Sign in</button>
            <button type="button" role="tab" aria-selected={mode === "up"} className={mode === "up" ? "on" : ""} onClick={() => setMode("up")}>Create account</button>
          </div>

          <form className="auth-form" action={mode === "in" ? inAction : upAction} key={mode}>
            <label className="fld">
              Email
              <input className="inp" name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
            </label>
            <label className="fld">
              Password
              <input className="inp" name="password" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} placeholder={mode === "up" ? "At least 8 characters" : ""} required minLength={mode === "up" ? 8 : undefined} />
            </label>
            {state.error && <p className="err" role="alert">{state.error}</p>}
            {state.message && <p className="ok" role="status">{state.message}</p>}
            <button className="btn" disabled={pending}>{pending ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}</button>
          </form>

          <div className="or"><span>or</span></div>

          <form action={guestAction}>
            <button className="btn g wide" disabled={guestPending}>{guestPending ? "Starting…" : "Continue as guest"}</button>
          </form>
          {guestState.error && <p className="err" role="alert">{guestState.error}</p>}
          <p className="note center">Guests get every feature. Add your email later to keep your invoices for good.</p>
        </div>
      </section>
    </div>
  );
}

function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <rect x="4" y="2" width="20" height="24" rx="3" fill="#0a46f5" />
      <path d="M9 9h10M9 13h10M9 17h6" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
function MiniInvoice() {
  return (
    <div className="mini">
      <div className="mini-top"><b>Invoice: 026</b><span>Due Nov 6</span></div>
      <div className="mini-rows">
        <div><span>Mobile app sprint</span><b>$ 1,936.00</b></div>
        <div><span>API integration</span><b>$ 500.00</b></div>
      </div>
      <div className="mini-tot"><span>Total</span><b>$ 2,436.00</b></div>
      <span className="badge b-paid">Paid</span>
    </div>
  );
}

"use client";
import { useActionState } from "react";
import { saveGuestAccount, setEmail, setPassword, type AcctState } from "@/app/(app)/account/actions";

type Mode = "appGuest" | "anonGuest" | "member";

export function AccountForms({ mode, email, pendingEmail, emailConfirmed }: { mode: Mode; email: string; pendingEmail: string; emailConfirmed: boolean }) {
  if (mode === "appGuest") return <SaveGuest />;
  return <MemberForms guest={mode === "anonGuest"} email={email} pendingEmail={pendingEmail} emailConfirmed={emailConfirmed} />;
}

function SaveGuest() {
  const [state, action, pending] = useActionState<AcctState, FormData>(saveGuestAccount, {});
  return (
    <form className="card" action={action}>
      <h2 style={{ fontSize: 20 }}>Save your guest account</h2>
      <p className="note" style={{ margin: 0 }}>Add an email and password to keep all your invoices and sign in from any device.</p>
      <label className="fld">
        Email
        <input className="inp" name="email" type="email" autoComplete="email" required />
      </label>
      <label className="fld">
        Password
        <input className="inp" name="password" type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" required />
      </label>
      {state.error && <p className="err" role="alert">{state.error}</p>}
      {state.message && <p className="ok" role="status">{state.message}</p>}
      <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save my account"}</button>
    </form>
  );
}

function MemberForms({ guest, email, pendingEmail, emailConfirmed }: { guest: boolean; email: string; pendingEmail: string; emailConfirmed: boolean }) {
  const [eState, eAction, ePending] = useActionState<AcctState, FormData>(setEmail, {});
  const [pState, pAction, pPending] = useActionState<AcctState, FormData>(setPassword, {});
  const canSetPassword = !!email && emailConfirmed;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <form className="card" action={eAction}>
        <h2 style={{ fontSize: 20 }}>{guest && !email ? "1. Add your email" : "Email"}</h2>
        {guest && !email && <p className="note" style={{ margin: 0 }}>You’re signed in as a guest. Adding an email turns this into a regular account and keeps all your invoices.</p>}
        {email && <p style={{ margin: 0 }}>Signed in as <b>{email}</b></p>}
        {pendingEmail && <p className="note" style={{ margin: 0 }}>Waiting for you to confirm <b>{pendingEmail}</b>. Check your inbox.</p>}
        <label className="fld">
          {email ? "New email" : "Email"}
          <input className="inp" name="email" type="email" autoComplete="email" required />
        </label>
        {eState.error && <p className="err" role="alert">{eState.error}</p>}
        {eState.message && <p className="ok" role="status">{eState.message}</p>}
        <button className="btn" disabled={ePending}>{ePending ? "Sending…" : "Send confirmation link"}</button>
      </form>

      <form className="card" action={pAction} aria-disabled={!canSetPassword}>
        <h2 style={{ fontSize: 20 }}>{guest ? "2. Set a password" : "Password"}</h2>
        {!canSetPassword && <p className="note" style={{ margin: 0 }}>Confirm your email first, then set a password here.</p>}
        <label className="fld">
          New password
          <input className="inp" name="password" type="password" autoComplete="new-password" minLength={8} required disabled={!canSetPassword} />
        </label>
        {pState.error && <p className="err" role="alert">{pState.error}</p>}
        {pState.message && <p className="ok" role="status">{pState.message}</p>}
        <button className="btn" disabled={pPending || !canSetPassword}>{pPending ? "Saving…" : "Save password"}</button>
      </form>
    </div>
  );
}

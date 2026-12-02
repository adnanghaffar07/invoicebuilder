"use client";
import { useState } from "react";
import { Confirm } from "./Modal";

export function SignOut({ guest }: { guest: boolean }) {
  const [ask, setAsk] = useState(false);
  const submit = () => (document.getElementById("signout-form") as HTMLFormElement | null)?.requestSubmit();
  return (
    <>
      <form id="signout-form" action="/auth/signout" method="post">
        <button
          type={guest ? "button" : "submit"}
          className="linkbtn"
          style={{ color: "#a7adba", padding: 0, minHeight: 32 }}
          onClick={guest ? () => setAsk(true) : undefined}
        >
          Sign out
        </button>
      </form>
      {ask && (
        <Confirm
          title="Sign out of the guest account?"
          body="Guest invoices can’t be opened again after you sign out. Save your account with an email first to keep them."
          okLabel="Sign out anyway"
          danger
          onOk={submit}
          onCancel={() => setAsk(false)}
        />
      )}
    </>
  );
}

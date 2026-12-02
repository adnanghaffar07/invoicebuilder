import { getUser } from "@/lib/supabase/server";
import { GUEST_DOMAIN } from "@/lib/supabase/admin";
import { AccountForms } from "@/components/AccountForms";

export default async function AccountPage() {
  const { user } = await getUser();
  const u = user!;
  const appGuest = u.app_metadata?.guest === true;
  const email = u.email && !u.email.endsWith("@" + GUEST_DOMAIN) ? u.email : "";
  return (
    <div className="acct">
      <div className="top"><h1>Account</h1></div>
      <AccountForms
        mode={appGuest ? "appGuest" : u.is_anonymous ? "anonGuest" : "member"}
        email={email}
        pendingEmail={u.new_email || ""}
        emailConfirmed={!!u.email_confirmed_at && !!email}
      />
    </div>
  );
}

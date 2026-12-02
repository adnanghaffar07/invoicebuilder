import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { NavLinks } from "@/components/NavLinks";
import { SignOut } from "@/components/SignOut";
import { isGuestUser } from "@/lib/supabase/admin";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await getUser();
  if (!user) redirect("/login");
  const guest = isGuestUser(user);
  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <NavLinks />
        <div className="foot">
          {guest ? (
            <>
              <span className="tag">Guest</span>
              <Link className="linkbtn" style={{ color: "#8fb0ff", padding: 0, display: "block", minHeight: 0, marginBottom: 6 }} href="/account">
                Save your account
              </Link>
            </>
          ) : (
            <Link className="who" href="/account" title={user.email ?? ""} style={{ textDecoration: "none" }}>{user.email}</Link>
          )}
          <SignOut guest={guest} />
        </div>
      </nav>
      <main>
        {guest && (
          <div className="guest-bar">
            <span>You’re using a guest account. Add your email to keep your invoices if you sign out or switch devices.</span>
            <Link className="btn sm" href="/account">Save my account</Link>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

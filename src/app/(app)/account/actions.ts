"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";

export type AcctState = { error?: string; message?: string };

/** Step 1 for guests (and email change for everyone): send a confirmation link to the new address. */
export async function setEmail(_: AcctState, form: FormData): Promise<AcctState> {
  const email = String(form.get("email") || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  const h = await headers();
  const origin = h.get("origin") || `${h.get("x-forwarded-proto") || "http"}://${h.get("host")}`;
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${origin}/auth/callback?next=/account` });
  if (error) return { error: error.message };
  revalidatePath("/account");
  return { message: `We sent a confirmation link to ${email}. Open it, then come back here to set a password.` };
}

/** Step 2: set or change the password (needs a confirmed email). */
export async function setPassword(_: AcctState, form: FormData): Promise<AcctState> {
  const password = String(form.get("password") || "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: "Password saved. You can now sign in with your email and password." };
}

/** Guests created by the app: set a real email + password in one step and keep every invoice. */
export async function saveGuestAccount(_: AcctState, form: FormData): Promise<AcctState> {
  const email = String(form.get("email") || "").trim().toLowerCase();
  const password = String(form.get("password") || "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email address." };
  if (password.length < 8) return { error: "Use a password of at least 8 characters." };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user || user.app_metadata?.guest !== true) return { error: "This account is already saved." };
  const admin = adminClient();
  if (!admin) return { error: "Saving guest accounts needs SUPABASE_SECRET_KEY on the server." };
  const { error } = await admin.auth.admin.updateUserById(user.id, {
    email,
    password,
    email_confirm: true,
    app_metadata: { guest: false },
  });
  if (error) {
    return { error: /already|registered|exists/i.test(error.message) ? "That email already has an account. Sign in with it instead." : error.message };
  }
  // Refresh the session so the new email and status show up straight away.
  await supabase.auth.signInWithPassword({ email, password });
  revalidatePath("/", "layout");
  return { message: `Saved. You can now sign in with ${email} and your password on any device.` };
}

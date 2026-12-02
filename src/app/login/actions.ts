"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { adminClient, GUEST_DOMAIN } from "@/lib/supabase/admin";

export type AuthState = { error?: string; message?: string };

function setupProblem(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  if (!url || url.includes("YOUR-PROJECT-REF") || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return "Supabase isn’t connected yet. Put your project URL and key in .env.local, then restart npm run dev.";
  }
  return null;
}

function friendly(message: string): string {
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(message)) {
    return "Can’t reach Supabase. Check NEXT_PUBLIC_SUPABASE_URL in .env.local and that the project isn’t paused.";
  }
  return message;
}

async function origin() {
  const h = await headers();
  return h.get("origin") || `${h.get("x-forwarded-proto") || "http"}://${h.get("host")}`;
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const setup = setupProblem();
  if (setup) return { error: setup };
  const email = String(form.get("email") || "").trim();
  const password = String(form.get("password") || "");
  if (!email || !password) return { error: "Enter your email and password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: friendly(error.message) };
  redirect("/");
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const setup = setupProblem();
  if (setup) return { error: setup };
  const email = String(form.get("email") || "").trim();
  const password = String(form.get("password") || "");
  if (!email || password.length < 8) return { error: "Use your email and a password of at least 8 characters." };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${await origin()}/auth/callback` },
  });
  if (error) return { error: friendly(error.message) };
  if (data.session) redirect("/");
  return { message: "Check your email to confirm your account, then sign in." };
}

/**
 * Guest: a private account created on the spot, with every feature.
 * Uses Supabase anonymous sign-in when the project allows it; otherwise
 * creates a hidden guest user with the server-only secret key.
 */
export async function continueAsGuest(_: AuthState): Promise<AuthState> {
  const setup = setupProblem();
  if (setup) return { error: setup };
  const supabase = await createClient();

  const anon = await supabase.auth.signInAnonymously();
  if (!anon.error) redirect("/");
  if (!/anonymous/i.test(anon.error.message)) return { error: friendly(anon.error.message) };

  const admin = adminClient();
  if (!admin) {
    return { error: "Guest access isn’t set up. Add SUPABASE_SECRET_KEY to .env.local, or enable anonymous sign-ins in Supabase." };
  }
  const email = `guest-${randomUUID()}@${GUEST_DOMAIN}`;
  const password = randomBytes(24).toString("base64url");
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { guest: true },
  });
  if (created.error) return { error: friendly(created.error.message) };
  const signed = await supabase.auth.signInWithPassword({ email, password });
  if (signed.error) return { error: friendly(signed.error.message) };
  redirect("/");
}

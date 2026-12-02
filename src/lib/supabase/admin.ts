import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Service client — server only. Returns null when no secret key is configured. */
export function adminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const GUEST_DOMAIN = "guest.invalid";
export const isGuestUser = (u: { is_anonymous?: boolean; app_metadata?: Record<string, unknown> } | null) =>
  !!u && (u.is_anonymous === true || u.app_metadata?.guest === true);

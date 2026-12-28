"use client";

// Optional Google sign-in (Prompt 7B), through Supabase Auth.
// The browser uses Supabase ONLY to sign in. It never reads tables or audio with it: every table has
// row level security on with no policies, so this public key can read nothing. All family data still
// comes from our API, which checks the sign-in token itself on every request.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { forgetSavedMe, tabStorage } from "./meCache";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; // public by design: sign-in only

export { ACCOUNTS_ON as accountsOn } from "./api";
const accountsOn = Boolean(SUPABASE_URL && PUBLISHABLE_KEY);

let client: SupabaseClient | null = null;
function supabase(): SupabaseClient {
  client ??= createClient(SUPABASE_URL!, PUBLISHABLE_KEY!, {
    // PKCE: Google sends back a one-time code, which this page swaps for a session itself.
    auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  });
  return client;
}

/** What to do after coming back from Google: save this phone's family, or show My families. */
export type AfterSignIn = "link" | "families" | "create";
const AFTER_KEY = "family-radio-after-sign-in";

export async function signInWithGoogle(after: AfterSignIn) {
  localStorage.setItem(AFTER_KEY, after);
  const { error } = await supabase().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/account`, queryParams: { prompt: "select_account" } },
  });
  if (error) throw new Error("We couldn't open Google sign-in. Please try again.");
}

/** Read once, on the page Google sends people back to. */
export function takeAfterSignIn(): AfterSignIn | null {
  const after = localStorage.getItem(AFTER_KEY) as AfterSignIn | null;
  localStorage.removeItem(AFTER_KEY);
  return after;
}

/**
 * The current sign-in token, refreshed by Supabase when it has run out. Null when signed out, or when
 * the sign-in could not be renewed (for example after a long time away): then people sign in again.
 */
export async function accountToken(): Promise<string | null> {
  if (!accountsOn) return null;
  const { data } = await supabase().auth.getSession();
  return data.session?.access_token ?? null;
}

/** Shown to the person themselves only ("Signed in as …"), never sent to our API. */
export async function accountEmail(): Promise<string | null> {
  if (!accountsOn) return null;
  const { data } = await supabase().auth.getSession();
  return data.session?.user.email ?? null;
}

/** Sign out on this device only. Nothing is deleted: the families stay saved to the account. */
export async function signOutHere() {
  forgetSavedMe(tabStorage());
  if (accountsOn) await supabase().auth.signOut({ scope: "local" });
}

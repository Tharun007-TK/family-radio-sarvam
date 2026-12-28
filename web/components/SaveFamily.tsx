"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ACCOUNTS_ON, api, type AccountFamily } from "@/lib/api";
import { Button, ErrorText } from "./ui";

/**
 * Is someone signed in with Google on this phone? null while checking (and always false when sign-in
 * is off). The sign-in code loads only here, when it's needed, so guests' pages stay small.
 */
export function useSignedIn(): boolean | null {
  const [signedIn, setSignedIn] = useState<boolean | null>(ACCOUNTS_ON ? null : false);
  useEffect(() => {
    if (!ACCOUNTS_ON) return;
    let live = true;
    import("@/lib/account").then((m) => m.accountToken()).then((t) => live && setSignedIn(Boolean(t)), () => live && setSignedIn(false));
    return () => { live = false; };
  }, []);
  return signedIn;
}

/** "Save my family with Google": after signing in, Google sends people back to /account, which saves it. */
export function SaveFamilyButton({ tone = "white" }: { tone?: "white" | "ink" | "turmeric" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!ACCOUNTS_ON) return null;
  async function save() {
    setBusy(true);
    setError(null);
    try {
      await (await import("@/lib/account")).signInWithGoogle("link"); // the browser leaves for Google here
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <>
      <Button tone={tone} onClick={save} aria-disabled={busy}>{busy ? "Opening Google…" : "Save my family with Google"}</Button>
      <ErrorText message={error} />
    </>
  );
}

/**
 * "Switch family", for someone saved to a Google account with more than one family. Checked only when
 * this member is saved to an account (`linked`), so guests never load the sign-in code.
 */
export function SwitchFamilyLink({ linked, className }: { linked?: boolean; className: string }) {
  const [many, setMany] = useState(false);
  useEffect(() => {
    if (!ACCOUNTS_ON || !linked) return;
    let live = true;
    (async () => {
      const { accountToken } = await import("@/lib/account");
      if (!(await accountToken())) return;
      const { families } = await api<{ families: AccountFamily[] }>("/account/families", { asAccount: true });
      if (live) setMany(families.length > 1);
    })().catch(() => {}); // if this fails, the link just stays hidden
    return () => { live = false; };
  }, [linked]);
  if (!many) return null;
  return <Link href="/account" className={className}>Switch family</Link>;
}

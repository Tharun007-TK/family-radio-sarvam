"use client";

// My families, and the page Google sends people back to after signing in.
// A Google account is optional: guests can do everything without one. It only lets the same person
// open their families on a new phone, without an invite link.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Phone } from "@/components/Phone";
import { StateScreen } from "@/components/StateScreen";
import { Button, ButtonLink, ErrorText, TextLink, Waking } from "@/components/ui";
import { accountEmail, accountToken, accountsOn, signInWithGoogle, signOutHere, takeAfterSignIn } from "@/lib/account";
import {
  ApiError, OfflineError, api, forgetLastAccountFamily, getToken, setAccountFamily, type AccountFamily, type Member,
} from "@/lib/api";

type View =
  | { kind: "loading" }
  | { kind: "off" }
  | { kind: "cancelled" }
  | { kind: "signed-out"; error?: string }
  | { kind: "families"; families: AccountFamily[]; email: string | null; note?: string; error?: string };

export default function AccountPage() {
  const router = useRouter();
  const [view, setView] = useState<View>({ kind: "loading" });
  const [slow, setSlow] = useState(false);
  const [busy, setBusy] = useState(false);
  // Runs once. React runs start-up effects twice in development; a second run would no longer see the
  // cancel in the address (already tidied away) and would try to swap Google's one-time code twice.
  const started = useRef(false);

  function open(family: AccountFamily) {
    setAccountFamily(family.family_id);
    router.replace("/today");
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!accountsOn) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- known only after the page loads
      setView({ kind: "off" });
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get("error")) {
      // Google sign-in was cancelled, or Google said no. Nothing changed.
      takeAfterSignIn();
      window.history.replaceState(null, "", "/account");
      setView({ kind: "cancelled" });
      return;
    }
    (async () => {
      // Coming back from Google, Supabase swaps the one-time code in the address for a session here.
      const token = await accountToken();
      if (params.get("code")) window.history.replaceState(null, "", "/account");
      if (!token) {
        setView({ kind: "signed-out" });
        return;
      }
      const after = takeAfterSignIn();
      let note: string | undefined;
      let error: string | undefined;
      try {
        if (after === "link" && getToken()) {
          // Save the family this phone is already in.
          await api<{ member: Member }>("/account/link", { method: "POST", withAccount: true }, setSlow);
          note = "Your family is saved. Sign in on any phone to open it.";
        }
      } catch (e) {
        error = e instanceof OfflineError ? "No signal, so your family isn't saved yet. Please try again." : (e as Error).message;
      }
      try {
        const { families } = await api<{ families: AccountFamily[] }>("/account/families", { asAccount: true }, setSlow);
        if (after === "create") {
          router.replace("/create");
          return;
        }
        // With only one family, open it directly (unless there's something to read first).
        if (families.length === 1 && !error && !note) {
          open(families[0]);
          return;
        }
        setView({ kind: "families", families, email: await accountEmail(), note, error });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) setView({ kind: "signed-out", error: e.message });
        else setView({ kind: "signed-out", error: e instanceof OfflineError ? "No signal. Check your internet and try again." : (e as Error).message });
      }
    })();
    // Runs once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function signIn() {
    setBusy(true);
    try {
      await signInWithGoogle("families"); // the browser leaves for Google here
    } catch (e) {
      setView({ kind: "signed-out", error: (e as Error).message });
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    await signOutHere();
    forgetLastAccountFamily();
    router.replace("/");
  }

  if (view.kind === "loading") {
    return (
      <Phone wide>
        <main className="flex flex-1 flex-col justify-end gap-4 p-6 pb-10 md:px-[5%] md:pb-14" aria-busy="true">
          <h1 className="text-5xl md:text-[clamp(52px,6.4vw,92px)] md:leading-[0.88] md:tracking-[-0.04em]">Finding your families…</h1>
          <Waking show={slow} />
        </main>
      </Phone>
    );
  }

  if (view.kind === "off") {
    return (
      <Phone wide>
        <StateScreen look="turmeric" title="Sign-in isn't ready yet."
          actions={<ButtonLink tone="ink" href="/">Back to Family Radio</ButtonLink>}>
          <p>You don&apos;t need it: open your family from the invite link, as always.</p>
        </StateScreen>
      </Phone>
    );
  }

  if (view.kind === "cancelled") {
    return (
      <Phone wide>
        <StateScreen look="turmeric" title="Sign-in was cancelled."
          actions={<>
            <Button tone="ink" onClick={signIn} aria-disabled={busy}>Try again</Button>
            <ButtonLink tone="white" href={getToken() ? "/today" : "/"}>Not now</ButtonLink>
          </>}>
          <p>Nothing changed. You can keep using Family Radio without signing in.</p>
        </StateScreen>
      </Phone>
    );
  }

  if (view.kind === "signed-out") {
    return (
      <Phone wide>
        <StateScreen look="peacock" title="Keep your family on every phone."
          actions={<>
            <ErrorText message={view.error ?? null} />
            <Button tone="white" onClick={signIn} aria-disabled={busy}>{busy ? "Opening Google…" : "Sign in with Google"}</Button>
            <TextLink href={getToken() ? "/today" : "/"}>Not now</TextLink>
          </>}>
          <p>Sign in to open your families on a new phone, with all their past shows. You don&apos;t need an account: everything works without one.</p>
        </StateScreen>
      </Phone>
    );
  }

  const { families, email, note, error } = view;
  return (
    <Phone wide>
      <main className="on-light flex flex-1 flex-col gap-6 bg-white px-6 pb-8 pt-5 text-ink md:px-[5%] md:pb-14 md:pt-7">
        <div><TextLink href="/">Back</TextLink></div>
        <h1 className="text-[clamp(44px,12vw,56px)] font-semibold leading-[0.94] tracking-[-0.035em] md:text-[clamp(52px,6.4vw,92px)]">
          My families.
        </h1>
        {note && <p role="status" className="border-l-4 border-peacock pl-4 text-[19px] leading-[1.4]">{note}</p>}
        <ErrorText message={error ?? null} />
        {families.length === 0 ? (
          <p className="text-[19px] leading-[1.4]">
            No families saved yet. Open your family on the phone you already use, then tap Save my family with Google.
          </p>
        ) : (
          <ul className="flex flex-col gap-3 md:max-w-[560px]">
            {families.map((f) => (
              <li key={f.family_id}>
                <Button tone="ink" onClick={() => open(f)} className="w-full">
                  {f.family_name} <span className="font-medium">· as {f.member_name}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex flex-col items-start gap-1 md:mt-4">
          <TextLink href="/create">Start another family</TextLink>
          {email && <p className="text-[17px]">Signed in as {email}.</p>}
          <TextLink onClick={signOut}>Sign out on this phone</TextLink>
        </div>
      </main>
    </Phone>
  );
}

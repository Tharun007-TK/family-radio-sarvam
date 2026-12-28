"use client";

import { PhoneField, phoneFrom } from "@/components/PhoneField";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CSSProperties, FormEvent } from "react";
import { Coil } from "@/components/Coil";
import { Phone } from "@/components/Phone";
import { StateScreen } from "@/components/StateScreen";
import { COLORS, dp } from "@/lib/design";
import { InviteBlock } from "@/components/InviteBlock";
import { LanguageChoice } from "@/components/LanguageChoice";
import { Button, ErrorText, Field, TextLink, Waking, inputClass } from "@/components/ui";
import { SaveFamilyButton } from "@/components/SaveFamily";
import {
  ACCOUNTS_ON, OfflineError, api, clearAccountFamily, recordOnNextToday, setAccountFamily, setListenIn,
  setToken, suggestLanguage, wakeApi, type AccountFamily, type Family, type Joined, type ShowLanguage,
} from "@/lib/api";

export default function CreateFamily() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [saved, setSaved] = useState(false); // the new family is already saved to a Google account
  // Someone signed in with Google who already has families sees them first (Prompt 7B).
  const [existing, setExisting] = useState<AccountFamily[] | null>(null);
  const [startAnyway, setStartAnyway] = useState(false);
  // The browser's own language, chosen to start with. Known only after the page loads; a choice made
  // before then is kept.
  const [language, setLanguage] = useState<ShowLanguage>("ta-IN");
  const chosen = useRef(false);
  useEffect(() => {
    if (!chosen.current) setLanguage(suggestLanguage());
  }, []);

  useEffect(() => {
    if (!ACCOUNTS_ON) return;
    let live = true;
    (async () => {
      const { accountToken } = await import("@/lib/account");
      if (!(await accountToken())) return;
      const { families } = await api<{ families: AccountFamily[] }>("/account/families", { asAccount: true });
      if (live && families.length) setExisting(families);
    })().catch(() => {}); // if this fails, the form simply shows as usual
    return () => { live = false; };
  }, []);
  const [inviting, setInviting] = useState(false);
  // Stops a second tap before the screen has had time to change.
  const sending = useRef(false);
  // One ID for this sign-up, kept across retries. If the first try did reach the server and only its
  // answer was lost, the retry gets the same family back instead of making a second one.
  const requestId = useRef<string | null>(null);

  // The free server may be asleep. Start waking it now, while the form is being filled in.
  useEffect(() => wakeApi(), []);

  // A plain submit handler, not <form action>: React runs form actions inside a transition, which
  // held back the "Creating…" state until the request had finished, so the button looked unchanged
  // and every extra tap made another family.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    requestId.current ??= crypto.randomUUID();
    try {
      const joined = await api<Joined>("/families", {
        method: "POST",
        json: {
          // One field less: the family is named after the person who starts it, and can be renamed on Family.
          family_name: `${name}'s family`, name, language,
          phone: phoneFrom(form),
          request_id: requestId.current,
        },
        withAccount: true, // someone already signed in has the new family saved to their account at once
      }, setSlow);
      setToken(joined.token);
      clearAccountFamily(); // this phone now has the new family open
      setSaved(Boolean(joined.member.linked));
      setListenIn(language);
      setFamily(joined.family);
    } catch (e) {
      setError(e instanceof OfflineError
        ? "We couldn't reach the radio. Check your internet, then tap Create family again."
        : (e as Error).message);
      sending.current = false;
      setBusy(false);
    }
  }

  if (family && inviting) return <Phone wide><InviteBlock family={family} firstTime /></Phone>;
  if (!family && existing && !startAnyway) {
    return (
      <Phone wide>
        <StateScreen look="turmeric" title="You already have a family here."
          actions={<>
            {existing.map((f) => (
              <Button key={f.family_id} tone="ink" onClick={() => { setAccountFamily(f.family_id); router.push("/today"); }}>
                Open {f.family_name}
              </Button>
            ))}
            <TextLink onClick={() => setStartAnyway(true)}>Start a new family anyway</TextLink>
          </>}>
          <p>These families are saved to your Google account. Open one, or start a new family if this is a different group.</p>
        </StateScreen>
      </Phone>
    );
  }
  if (family) {
    return (
      <Phone wide>
        <StateScreen look="kumkum" title={`${family.name} is ready.`}
          actions={<>
            <Button tone="white" autoFocus onClick={() => { recordOnNextToday(); router.push("/today"); }}>
              Record your first note
            </Button>
            <Button tone="ink" onClick={() => setInviting(true)}>Invite family</Button>
            {!saved && <SaveFamilyButton tone="white" />}
          </>}>
          <p>Start the first show with your own voice. Tell your family about your day.</p>
        </StateScreen>
      </Phone>
    );
  }

  // One form, two drawings: the phone screen (red header on top), and from 768 px the website screen
  // (red half on the left, form on the right).
  return (
    <Phone className="md:max-w-none">
      <main className="flex flex-1 flex-col md:min-h-dvh md:flex-row md:flex-wrap">
        <header className="on-dark relative flex h-[var(--h)] shrink-0 flex-col justify-between overflow-hidden bg-kumkum px-6 pb-[22px] pt-5 text-white md:h-auto md:flex-[1_1_420px] md:px-[5%] md:pb-12 md:pt-7"
          style={{ "--h": dp(236) } as CSSProperties}>
          <Coil color={COLORS.turmeric} turns={3} at={{ right: -90, top: -96, size: 380 }} className="md:hidden" />
          <Coil color={COLORS.ink} className="hidden md:block"
            style={{ position: "absolute", left: -90, top: 40, width: 780, height: 780 }} />
          {/* While the family is being made, links are switched off so a stray tap can't leave the page. */}
          <div className="relative data-[busy=true]:opacity-50" inert={busy} data-busy={busy}>
            <span className="md:hidden"><TextLink href="/">Back</TextLink></span>
            <Link href="/" className="hidden min-h-[44px] items-center text-2xl font-bold tracking-[-0.03em] md:inline-flex">Family Radio</Link>
          </div>
          <h1 className="relative font-semibold tracking-[-0.04em] md:hidden" style={{ fontSize: dp(46), lineHeight: 0.95 }}>
            Start your<br />family.
          </h1>
          <h1 className="relative hidden text-[clamp(56px,7.6vw,100px)] font-semibold leading-[0.86] tracking-[-0.04em] md:block">
            Start<br />your<br />family.
          </h1>
        </header>
        <form onSubmit={submit} aria-busy={busy} className="flex flex-1 flex-col gap-4 px-6 pb-7 pt-6 md:flex-[1_1_420px] md:justify-center md:gap-[22px] md:px-[5%] md:py-14">
          <fieldset disabled={busy} className="contents">
          <Field label="Your name">
            <input name="name" required maxLength={40} autoComplete="given-name" className={inputClass} />
          </Field>
          <LanguageChoice value={language} onChange={(code) => { chosen.current = true; setLanguage(code); }} />
          <PhoneField label="Phone number, if you want calls" hint="Only your family sees it. Change +91 if your number is from another country." />
          </fieldset>
          <ErrorText message={error} />
          {/* Phone: the waking line sits above the button, which stays put at the bottom. */}
          <div className="md:hidden"><Waking show={slow} /></div>
          <div className="mt-auto md:mt-2">
            {/* Not `disabled`: that would fade the button. Taps while busy are ignored by `sending`. */}
            <Button type="submit" aria-disabled={busy}
              icon={busy ? <Coil color="currentColor" spin className="coil-busy size-8 shrink-0" /> : undefined}>
              {busy ? "Creating your family…" : "Create family"}
            </Button>
          </div>
          {/* Laptop: while busy, the waking line takes the invite link's place, so the button doesn't move. */}
          <div className="hidden min-h-[44px] md:block">
            {busy ? <Waking show={slow} /> : <TextLink href="/join">I already have an invite</TextLink>}
          </div>
        </form>
      </main>
    </Phone>
  );
}

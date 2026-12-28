"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { Coil } from "@/components/Coil";
import { WideCoil, wideTitle } from "@/components/Wide";
import { Phone } from "@/components/Phone";
import { COLORS, dp } from "@/lib/design";
import { Button, ErrorText, Field, TextLink, Waking, inputClass } from "@/components/ui";
import { LanguageChoice } from "@/components/LanguageChoice";
import { useDraft } from "@/lib/draft";
import {
  ApiError, OfflineError, api, cleanFamilyName, clearAccountFamily, getToken, recordOnNextToday, setListenIn, setToken, suggestLanguage,
  type Joined, type ShowLanguage,
} from "@/lib/api";

function JoinForm() {
  const router = useRouter();
  const { code } = useParams<{ code: string }>();
  const familyName = cleanFamilyName(useSearchParams().get("f"));
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alreadyIn, setAlreadyIn] = useState(false);
  const [inMyFamilies, setInMyFamilies] = useState(false); // signed in, and already in this family
  // The browser's own language, chosen to start with; a choice made before the page loaded is kept.
  const [language, setLanguage] = useState<ShowLanguage>("ta-IN");
  const chosen = useRef(false);
  const [name, setName, clearName] = useDraft("name"); // kept through Back, reloads and failed tries
  // Stops a second tap from joining twice before the screen has changed.
  const sending = useRef(false);
  const requestId = useRef<string | null>(null); // one per join, so a repeated tap makes one member

  useEffect(() => {
    // Reading this phone's saved token and the browser's languages is only possible after the page loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAlreadyIn(Boolean(getToken()));
    if (!chosen.current) setLanguage(suggestLanguage());
  }, []);

  // A plain submit handler, not <form action>: React empties a form after its action runs, which would
  // throw away the typed name when joining fails.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    const form = new FormData(event.currentTarget);
    requestId.current ??= crypto.randomUUID();
    setBusy(true);
    setError(null);
    try {
      const joined = await api<Joined>("/families/join", {
        method: "POST",
        json: {
          invite_code: code, name: form.get("name"), language, request_id: requestId.current,
        },
        withAccount: true, // someone already signed in has this family saved to their account at once
      }, setSlow);
      setToken(joined.token);
      clearAccountFamily(); // this phone now has the family it just joined open
      setListenIn(language);
      clearName();
      // Straight to the recorder. The code came from the link, so nobody is asked for it again.
      recordOnNextToday(`You're in ${joined.family.name}.`);
      router.replace("/today");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setInMyFamilies(true);
      setError(e instanceof OfflineError ? "No signal. Check your internet, then tap Join and record again." : (e as Error).message);
      sending.current = false;
      setBusy(false);
    }
  }

  const heading = wideTitle(46, 0.95);
  // A long family name makes a long headline: smaller type from 768 px, so it stays clear of the coil.
  const long = (familyName ?? "").length > 22;
  const headingClass = long ? heading.className.replace("md:text-[clamp(52px,6.4vw,92px)]", "md:text-[clamp(40px,4.2vw,60px)]") : heading.className;
  return (
    // Phone: the welcome on peacock, the form on a white panel below.
    // From 768 px: the two side by side, as on the website's Create screen.
    <main className="on-dark relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-peacock text-white md:flex-row">
      <Coil color={COLORS.turmeric} turns={3} at={{ right: -120, top: -86, size: 460 }} className="md:hidden" />
      <WideCoil color={COLORS.turmeric} turns={3} />
      <header className="relative flex flex-1 flex-col px-6 pb-[var(--pb)] pt-5 md:justify-between md:px-[5%] md:pb-14 md:pt-7"
        style={{ "--pb": dp(32) } as CSSProperties}>
        <div>
          <TextLink href="/">Back</TextLink>
        </div>
        <h1 className={`mt-[var(--mt)] md:mt-0 ${headingClass}`} style={{ ...heading.style, "--mt": dp(198) } as CSSProperties}>
          {familyName ?? "Your family"} wants to hear from you.
        </h1>
      </header>
      <form onSubmit={submit} aria-busy={busy} className="on-light relative flex flex-col gap-[18px] bg-white px-6 pb-7 pt-[26px] text-ink md:flex-1 md:justify-center md:px-[5%] md:py-14 md:[&>*]:max-w-[520px]">
        {alreadyIn && (
          <p className="border-l-4 border-peacock px-4 py-2 text-[17px]">
            This phone is already in a family. Joining here moves it to this family.{" "}
            <TextLink href="/today">Stay in my family</TextLink>
          </p>
        )}
        <Field label="Your name">
          <input name="name" required maxLength={40} autoComplete="given-name" className={inputClass}
            value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <LanguageChoice value={language} onChange={(code) => { chosen.current = true; setLanguage(code); }} />
        <ErrorText message={error} />
        {inMyFamilies && <TextLink href="/account">Open My families</TextLink>}
        <Waking show={slow} />
        <div className="pt-[6px]">
          {/* Not `disabled`, which would fade it: taps while busy are ignored by `sending`. */}
          <Button type="submit" aria-disabled={busy}>{busy ? "Joining…" : "Join and record"}</Button>
        </div>
      </form>
    </main>
  );
}

/** The Join screen. The page around it (page.tsx) writes the link preview. */
export function JoinScreen() {
  // useSearchParams needs a Suspense boundary.
  return (
    <Phone wide>
      <Suspense>
        <JoinForm />
      </Suspense>
    </Phone>
  );
}

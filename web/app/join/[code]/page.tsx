"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Coil } from "@/components/Coil";
import { WideCoil, wideTitle } from "@/components/Wide";
import { Phone } from "@/components/Phone";
import { COLORS, dp } from "@/lib/design";
import { Button, ErrorText, Field, TextLink, Waking, inputClass } from "@/components/ui";
import { LANGUAGES, OfflineError, api, getToken, setListenIn, setToken, type Joined, type ShowLanguage } from "@/lib/api";

function JoinForm() {
  const router = useRouter();
  const { code } = useParams<{ code: string }>();
  const familyName = useSearchParams().get("f")?.slice(0, 60) || null;
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alreadyIn, setAlreadyIn] = useState(false);

  useEffect(() => {
    // Reading this phone's saved token is only possible after the page loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAlreadyIn(Boolean(getToken()));
  }, []);

  async function submit(form: FormData) {
    setBusy(true);
    setError(null);
    const language = String(form.get("language")) as ShowLanguage;
    try {
      const joined = await api<Joined>("/families/join", {
        method: "POST",
        json: {
          invite_code: code, name: form.get("name"), language,
          phone: String(form.get("phone") || "").trim() || null,
        },
      }, setSlow);
      setToken(joined.token);
      setListenIn(language);
      router.replace("/today");
    } catch (e) {
      setError(e instanceof OfflineError ? "No signal. Check your internet and try again." : (e as Error).message);
      setBusy(false);
    }
  }

  const heading = wideTitle(46, 0.95);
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
        <h1 className={`mt-[var(--mt)] md:mt-0 ${heading.className}`} style={{ ...heading.style, "--mt": dp(198) } as CSSProperties}>
          {familyName ?? "Your family"} wants to hear from you.
        </h1>
      </header>
      <form action={submit} className="on-light relative flex flex-col gap-[18px] bg-white px-6 pb-7 pt-[26px] text-ink md:flex-1 md:justify-center md:px-[5%] md:py-14 md:[&>*]:max-w-[520px]">
        {alreadyIn && (
          <p className="border-l-4 border-peacock px-4 py-2 text-[17px]">
            This phone is already in a family. Joining here moves it to this family.{" "}
            <TextLink href="/today">Stay in my family</TextLink>
          </p>
        )}
        <Field label="Your name">
          <input name="name" required maxLength={40} autoComplete="given-name" className={inputClass} />
        </Field>
        <Field label="I'd like to listen in">
          <select name="language" defaultValue="ta-IN" className={inputClass}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </Field>
        <Field label="Phone number, if you want calls" hint="Only your family sees it.">
          <input name="phone" type="tel" inputMode="tel" maxLength={20} autoComplete="tel" className={inputClass} />
        </Field>
        <ErrorText message={error} />
        <Waking show={slow} />
        <div className="pt-[6px]">
          <Button type="submit" disabled={busy}>{busy ? "Joining…" : "Join the family"}</Button>
        </div>
      </form>
    </main>
  );
}

export default function JoinPage() {
  // useSearchParams needs a Suspense boundary.
  return (
    <Phone wide>
      <Suspense>
        <JoinForm />
      </Suspense>
    </Phone>
  );
}

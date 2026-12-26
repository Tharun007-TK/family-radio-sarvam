"use client";

import { useState } from "react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Coil } from "@/components/Coil";
import { Phone } from "@/components/Phone";
import { COLORS, dp } from "@/lib/design";
import { InviteBlock } from "@/components/InviteBlock";
import { Button, ErrorText, Field, TextLink, Waking, inputClass } from "@/components/ui";
import { LANGUAGES, OfflineError, api, setListenIn, setToken, type Family, type Joined, type ShowLanguage } from "@/lib/api";

export default function CreateFamily() {
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [family, setFamily] = useState<Family | null>(null);

  async function submit(form: FormData) {
    setBusy(true);
    setError(null);
    const language = String(form.get("language")) as ShowLanguage;
    try {
      const joined = await api<Joined>("/families", {
        method: "POST",
        json: {
          family_name: form.get("family_name"), name: form.get("name"), language,
          phone: String(form.get("phone") || "").trim() || null,
        },
      }, setSlow);
      setToken(joined.token);
      setListenIn(language);
      setFamily(joined.family);
    } catch (e) {
      setError(e instanceof OfflineError ? "No signal. Check your internet and try again." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (family) return <Phone wide><InviteBlock family={family} firstTime /></Phone>;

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
          <div className="relative">
            <span className="md:hidden"><TextLink href="/">Back</TextLink></span>
            <Link href="/" className="hidden min-h-[44px] items-center text-2xl font-bold tracking-[-0.03em] md:inline-flex">Family Radio</Link>
          </div>
          <h1 className="relative font-semibold tracking-[-0.04em] md:hidden" style={{ fontSize: dp(46), lineHeight: 0.95 }}>
            Who&apos;s in<br />your family?
          </h1>
          <h1 className="relative hidden text-[clamp(56px,7.6vw,100px)] font-semibold leading-[0.86] tracking-[-0.04em] md:block">
            Who&apos;s<br />in your<br />family?
          </h1>
        </header>
        <form action={submit} className="flex flex-1 flex-col gap-4 px-6 pb-7 pt-6 md:flex-[1_1_420px] md:justify-center md:gap-[22px] md:px-[5%] md:py-14">
          <Field label="Family name">
            <input name="family_name" required maxLength={60} autoComplete="off" className={inputClass} />
          </Field>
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
          <div className="mt-auto md:mt-2">
            <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create family"}</Button>
          </div>
          <div className="hidden md:block"><TextLink href="/join">I already have an invite</TextLink></div>
        </form>
      </main>
    </Phone>
  );
}

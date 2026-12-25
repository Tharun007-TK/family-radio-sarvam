"use client";

import { useState } from "react";
import { Coil } from "@/components/Coil";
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

  if (family) return <InviteBlock family={family} firstTime />;

  return (
    <main className="flex flex-1 flex-col">
      <header className="on-dark relative flex shrink-0 flex-col justify-between overflow-hidden bg-kumkum px-6 pb-[22px] pt-5 text-white"
        style={{ height: dp(236) }}>
        <Coil color={COLORS.turmeric} turns={3} at={{ right: -90, top: -96, size: 380 }} />
        <div className="relative">
          <TextLink href="/">Back</TextLink>
        </div>
        <h1 className="relative font-semibold tracking-[-0.04em]" style={{ fontSize: dp(46), lineHeight: 0.95 }}>
          Who&apos;s in<br />your family?
        </h1>
      </header>
      <form action={submit} className="flex flex-1 flex-col gap-4 px-6 pb-7 pt-6">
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
        <div className="mt-auto">
          <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create family"}</Button>
        </div>
      </form>
    </main>
  );
}

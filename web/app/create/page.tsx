"use client";

import { useState } from "react";
import { Coil } from "@/components/Coil";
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
      <header className="on-dark relative overflow-hidden bg-kumkum px-6 pb-6 pt-5 text-white">
        <Coil color="#ffb81c" className="pointer-events-none absolute -right-[18%] -top-[30%] w-3/5" />
        <div className="relative">
          <TextLink href="/">Back</TextLink>
          <h1 className="mt-16 text-5xl">Who&apos;s in your family?</h1>
        </div>
      </header>
      <form action={submit} className="flex flex-1 flex-col gap-5 px-6 py-6">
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
        <div className="mt-auto pt-4">
          <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create family"}</Button>
        </div>
      </form>
    </main>
  );
}

"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Coil } from "@/components/Coil";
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

  return (
    <main className="flex flex-1 flex-col">
      <header className="on-dark relative overflow-hidden bg-peacock px-6 pb-8 pt-5 text-white">
        <Coil color="#ffb81c" className="pointer-events-none absolute -right-[15%] -top-[20%] w-3/5" />
        <div className="relative">
          <TextLink href="/">Back</TextLink>
          <h1 className="mt-28 text-5xl">{familyName ?? "Your family"} wants to hear from you.</h1>
        </div>
      </header>
      <form action={submit} className="flex flex-1 flex-col gap-5 px-6 py-6">
        {alreadyIn && (
          <p className="border-l-4 border-peacock px-4 py-2">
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
        <div className="mt-auto pt-4">
          <Button type="submit" disabled={busy}>{busy ? "Joining…" : "Join the family"}</Button>
        </div>
      </form>
    </main>
  );
}

export default function JoinPage() {
  // useSearchParams needs a Suspense boundary.
  return (
    <Suspense>
      <JoinForm />
    </Suspense>
  );
}

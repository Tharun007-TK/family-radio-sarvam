"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Phone } from "@/components/Phone";
import { Button, ErrorText, Field, TextLink, inputClass } from "@/components/ui";

/** For people who have only the code, not the link. */
export default function EnterCode() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  function submit(form: FormData) {
    const code = String(form.get("code") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < 10) {
      setError("Invite codes have 10 letters and numbers. Please check it and try again.");
      return;
    }
    router.push(`/join/${code}`);
  }

  return (
    <Phone>
      <main className="flex flex-1 flex-col">
        <header className="on-dark bg-peacock px-6 pb-8 pt-5 text-white">
          <TextLink href="/">Back</TextLink>
          <h1 className="mt-16 text-5xl">Got an invite?</h1>
          <p className="mt-4 text-lg">The easiest way is to tap the link your family sent. Or type the code here.</p>
        </header>
        <form action={submit} className="flex flex-1 flex-col gap-5 px-6 py-6">
          <Field label="Invite code">
            <input name="code" required autoCapitalize="characters" autoComplete="off" spellCheck={false}
              placeholder="K7QM-2XRD-9T" className={`${inputClass} uppercase tracking-wider`} />
          </Field>
          <ErrorText message={error} />
          <div className="mt-auto pt-4">
            <Button type="submit">Continue</Button>
          </div>
        </form>
      </main>
    </Phone>
  );
}

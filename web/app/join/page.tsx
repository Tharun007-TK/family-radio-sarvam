"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Phone } from "@/components/Phone";
import { WideCoil } from "@/components/Wide";
import { COLORS } from "@/lib/design";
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
    <Phone wide>
      {/* From 768 px: peacock on the left, the form on the right, as on the website's Create screen. */}
      <main className="relative flex flex-1 flex-col md:min-h-dvh md:flex-row">
        <header className="on-dark relative flex flex-col overflow-hidden bg-peacock px-6 pb-8 pt-5 text-white md:flex-1 md:justify-between md:px-[5%] md:pb-14 md:pt-7">
          <WideCoil color={COLORS.turmeric} turns={3} />
          <div className="relative"><TextLink href="/">Back</TextLink></div>
          <div className="relative">
            <h1 className="mt-16 text-5xl md:mt-0 md:text-[clamp(52px,6.4vw,92px)] md:leading-[0.88] md:tracking-[-0.04em]">Got an invite?</h1>
            <p className="mt-4 text-lg md:mt-6 md:max-w-[440px] md:text-[22px]">The easiest way is to tap the link your family sent. Or type the code here.</p>
          </div>
        </header>
        <form action={submit} className="flex flex-1 flex-col gap-5 px-6 py-6 md:justify-center md:px-[5%] md:py-14 md:[&>*]:max-w-[520px]">
          <Field label="Invite code" hint="10 letters and numbers, from the invite your family sent.">
            <input name="code" required autoCapitalize="characters" autoComplete="off" spellCheck={false}
              className={`${inputClass} uppercase tracking-wider`} />
          </Field>
          <ErrorText message={error} />
          <div className="mt-auto pt-4 md:mt-0">
            <Button type="submit">Continue</Button>
          </div>
        </form>
      </main>
    </Phone>
  );
}

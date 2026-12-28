"use client";

import { useState, type FormEvent } from "react";
import { OfflineError, api } from "@/lib/api";
import { PhoneField, phoneFrom } from "./PhoneField";
import { Button, ErrorText, TextLink } from "./ui";

// Asked once per phone, after someone's first note, while their show is being made.
const askedKey = (memberId: string) => `family-radio-phone-asked-${memberId}`;

export function shouldAskPhone(memberId: string): boolean {
  return typeof window !== "undefined" && !localStorage.getItem(askedKey(memberId));
}

/**
 * "Want your family to be able to call you?" with Add and Not now. Add opens the number box.
 * `onTyping(true)` while the box is open, so the show doesn't start playing or move them away mid-number.
 * If saving fails, the typed number stays in the box.
 */
export function PhoneAsk({ memberId, onTyping }: { memberId: string; onTyping: (typing: boolean) => void }) {
  const [stage, setStage] = useState<"ask" | "adding" | "saved" | "gone">("ask");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function finish(next: "saved" | "gone") {
    localStorage.setItem(askedKey(memberId), "1");
    setStage(next);
    onTyping(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const phone = phoneFrom(new FormData(event.currentTarget));
    if (!phone) {
      setError("Please type your number, or tap Not now.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api("/me", { method: "PATCH", json: { phone } });
      finish("saved");
    } catch (e) {
      setError(e instanceof OfflineError ? "No signal, so your number isn't saved yet. Please try again." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (stage === "gone") return null;
  if (stage === "saved") {
    return <p role="status" className="bg-peacock px-5 py-4 text-[17px] font-semibold text-white">Saved. Your family can call you now.</p>;
  }
  return (
    <section aria-label="Your phone number" className="on-light flex flex-col gap-4 bg-white px-5 py-5 text-ink">
      <p className="text-[22px] font-semibold leading-[1.15] tracking-[-0.02em]">Want your family to be able to call you?</p>
      {stage === "ask" ? (
        <div className="flex items-center gap-6">
          <button type="button" onClick={() => { setStage("adding"); onTyping(true); }}
            className="inline-flex min-h-[52px] items-center bg-peacock px-6 text-[19px] font-semibold text-white">
            Add
          </button>
          <TextLink onClick={() => finish("gone")}>Not now</TextLink>
        </div>
      ) : (
        <form onSubmit={save} aria-busy={busy} className="flex flex-col gap-4">
          <PhoneField label="Your number" hint="Only your family sees it. Change +91 if your number is from another country." />
          <ErrorText message={error} />
          <div className="flex items-center gap-6">
            <Button type="submit" tone="ink" aria-disabled={busy} className="flex-1">{busy ? "Saving…" : "Save my number"}</Button>
            <TextLink onClick={() => finish("gone")}>Not now</TextLink>
          </div>
        </form>
      )}
    </section>
  );
}

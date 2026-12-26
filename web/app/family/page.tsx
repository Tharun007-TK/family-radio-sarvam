"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Coil, turnsFor } from "@/components/Coil";
import { wideTitle } from "@/components/Wide";
import { InviteBlock } from "@/components/InviteBlock";
import { MeGate } from "@/components/MeGate";
import { Phone } from "@/components/Phone";
import { Button, ErrorText, Field, TextLink, inputClass } from "@/components/ui";
import {
  LANGUAGES, OfflineError, api, clearToken, getListenIn, languageName, setListenIn,
  type Me, type ShowLanguage,
} from "@/lib/api";

const BANDS = [
  { bg: "bg-turmeric text-ink", coil: "#d7301f" },
  { bg: "bg-peacock text-white", coil: "#ffb81c" },
  { bg: "bg-lotus text-ink", coil: "#16120e" },
  { bg: "bg-ink text-white", coil: "#ffffff" },
];

function Family({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const router = useRouter();
  const [inviting, setInviting] = useState(false);
  const [listenIn, setListen] = useState<ShowLanguage>(() => getListenIn(me.member.language));
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const myNotes = me.notes.filter((n) => n.member_id === me.member.id);
  const heading = wideTitle(52, 0.95);

  if (inviting) return <InviteBlock family={me.family} />;

  async function deleteMyNotes() {
    const ok = window.confirm(
      "Delete your note from today? Its recording, its words and any show that used it will be deleted.",
    );
    if (!ok) return;
    setDeleting(true);
    setError(null);
    try {
      for (const note of myNotes) await api(`/notes/${note.id}`, { method: "DELETE" });
      await reload();
    } catch (e) {
      setError(e instanceof OfflineError ? "No signal. Please try again when you're online." : (e as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  function leave() {
    const ok = window.confirm(
      "Take this phone out of the family? You can come back any time with the invite link.",
    );
    if (!ok) return;
    clearToken();
    router.replace("/");
  }

  return (
    // From 768 px: the family on the left, what you can do on the right.
    <main className="flex flex-1 flex-col md:grid md:min-h-dvh md:grid-cols-[3fr_2fr] md:grid-rows-[auto_1fr] md:content-start">
      <header className="px-6 pb-[18px] pt-5 md:col-start-1 md:px-[5%] md:pb-6 md:pt-7">
        <TextLink href="/today">Today</TextLink>
        <h1 className={`mt-2 ${heading.className}`} style={heading.style}>
          {me.family.name}
        </h1>
      </header>

      <ul className="md:col-start-1 md:row-start-2">
        {me.members.map((m, i) => {
          const band = BANDS[i % BANDS.length];
          // As on Today: the longer someone spoke today, the more turns their coil has.
          const seconds = me.notes.filter((n) => n.member_id === m.id).reduce((t, n) => t + n.duration, 0);
          return (
            <li key={m.id} className={`relative flex min-h-[84px] items-center justify-between gap-4 overflow-hidden px-6 md:min-h-[104px] md:px-[8%] ${band.bg}`}>
              <Coil color={band.coil} turns={turnsFor(seconds)} at={{ right: 84, top: -8, size: 100 }} />
              <span className="relative text-[28px] font-semibold tracking-[-0.03em]">{m.name}{m.id === me.member.id ? ", you" : ""}</span>
              <span className="relative text-[17px] font-semibold">{languageName(m.language)}</span>
            </li>
          );
        })}
      </ul>

      <section className="mt-auto flex flex-col gap-[18px] px-6 pb-6 pt-8 md:col-start-2 md:row-span-2 md:row-start-1 md:mt-0 md:justify-center md:px-[10%] md:py-14">
        <Button onClick={() => setInviting(true)}>Invite someone</Button>

        <Field label="I listen in" hint="Shows on this phone start in this language. You can switch on the show too.">
          <select value={listenIn} className={inputClass}
            onChange={(e) => {
              const code = e.target.value as ShowLanguage;
              setListen(code);
              setListenIn(code);
            }}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </Field>

        <ErrorText message={error} />
        <div className="flex flex-col items-start">
          {myNotes.length > 0 && (
            <TextLink onClick={() => { if (!deleting) deleteMyNotes(); }}>
              {deleting ? "Deleting…" : "Delete my note from today"}
            </TextLink>
          )}
          <TextLink onClick={leave}>Take this phone out of the family</TextLink>
        </div>
      </section>
    </main>
  );
}

export default function FamilyPage() {
  return <MeGate>{(me, reload) => <Phone wide><Family me={me} reload={reload} /></Phone>}</MeGate>;
}

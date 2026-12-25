"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Coil } from "@/components/Coil";
import { InviteBlock } from "@/components/InviteBlock";
import { MeGate } from "@/components/MeGate";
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
    <main className="flex flex-1 flex-col">
      <header className="px-6 pb-5 pt-5">
        <TextLink href="/today">Today</TextLink>
        <h1 className="mt-4 text-5xl">{me.family.name}</h1>
      </header>

      <ul>
        {me.members.map((m, i) => {
          const band = BANDS[i % BANDS.length];
          return (
            <li key={m.id} className={`relative flex min-h-20 items-center justify-between gap-4 overflow-hidden px-6 ${band.bg}`}>
              <span className="text-2xl font-semibold">{m.name}{m.id === me.member.id ? ", you" : ""}</span>
              <Coil color={band.coil} className="pointer-events-none absolute right-24 w-16" />
              <span className="relative font-semibold">{languageName(m.language)}</span>
            </li>
          );
        })}
      </ul>

      <section className="space-y-6 px-6 py-8">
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
  return <MeGate>{(me, reload) => <Family me={me} reload={reload} />}</MeGate>;
}

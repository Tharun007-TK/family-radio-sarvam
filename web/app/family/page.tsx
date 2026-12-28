"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Coil, turnsFor } from "@/components/Coil";
import { wideTitle } from "@/components/Wide";
import { InviteBlock } from "@/components/InviteBlock";
import { PastShows } from "@/components/PastShows";
import { MeGate } from "@/components/MeGate";
import { Phone } from "@/components/Phone";
import { StateScreen } from "@/components/StateScreen";
import { Button, ButtonLink, ErrorText, Field, TextLink, inputClass } from "@/components/ui";
import {
  LANGUAGES, OfflineError, api, clearToken, getListenIn, languageName, remindLink, setListenIn,
  type Me, type ShowLanguage,
} from "@/lib/api";

const BANDS = [
  { bg: "bg-turmeric text-ink", coil: "#d7301f" },
  { bg: "bg-peacock text-white", coil: "#ffb81c" },
  { bg: "bg-lotus text-ink", coil: "#16120e" },
  { bg: "bg-ink text-white", coil: "#ffffff" },
];

/** Edit my own name and phone number. The person who started the family can rename it too. */
function EditDetails({ me, done }: { me: Me; done: (saved: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isCreator = me.family.creator_id === me.member.id;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      await api("/me", {
        method: "PATCH",
        json: {
          name: form.get("name"), language: me.member.language,
          phone: String(form.get("phone") || "").trim() || null, // empty removes the number
        },
      });
      const familyName = String(form.get("family_name") ?? "").trim();
      if (isCreator && familyName && familyName !== me.family.name) {
        await api("/family", { method: "PATCH", json: { name: familyName } });
      }
      done(true);
    } catch (e) {
      setError(e instanceof OfflineError ? "No signal, so nothing was saved. Please try again when you're online." : (e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col bg-white text-ink">
      <header className="px-6 pb-[18px] pt-5 md:px-[5%] md:pt-7">
        <TextLink onClick={() => done(false)}>Back</TextLink>
        <h1 className="mt-2 text-[46px] font-semibold leading-[0.95] tracking-[-0.04em]">Your details</h1>
      </header>
      <form onSubmit={save} aria-busy={busy} className="flex flex-1 flex-col gap-4 px-6 pb-7 md:max-w-[560px] md:px-[5%]">
        <fieldset disabled={busy} className="contents">
          <Field label="Your name">
            <input name="name" required maxLength={40} defaultValue={me.member.name} autoComplete="given-name" className={inputClass} />
          </Field>
          <Field label="Phone number, if you want calls" hint="Only your family sees it. Leave it empty to remove it.">
            <input name="phone" type="tel" inputMode="tel" maxLength={20} defaultValue={me.member.phone ?? ""} autoComplete="tel" className={inputClass} />
          </Field>
          {isCreator && (
            <Field label="Family name" hint="You started this family, so you can rename it.">
              <input name="family_name" required maxLength={60} defaultValue={me.family.name} autoComplete="off" className={inputClass} />
            </Field>
          )}
        </fieldset>
        <p className="text-[17px] leading-[1.4]">Past shows stay as they were.</p>
        <ErrorText message={error} />
        <div className="mt-auto md:mt-2">
          <Button type="submit" tone="ink" aria-disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </form>
    </main>
  );
}

function Family({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const router = useRouter();
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [languageError, setLanguageError] = useState<string | null>(null);
  const [listenIn, setListen] = useState<ShowLanguage>(() => getListenIn(me.member.language));
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // "Delete everything of mine": its own confirmation screen, then the result.
  const [erase, setErase] = useState<null | "confirm" | "working" | "done">(null);
  const [eraseError, setEraseError] = useState<string | null>(null);
  const myNotes = me.notes.filter((n) => n.member_id === me.member.id);
  const heading = wideTitle(52, 0.95);

  // Leaving the invite screen loads the family again, so a replaced code shows everywhere.
  if (inviting) return <InviteBlock family={me.family} canReplace={me.family.creator_id === me.member.id} />;
  if (editing) {
    return <EditDetails me={me} done={async (saved) => { if (saved) await reload(); setEditing(false); }} />;
  }

  async function changeLanguage(code: ShowLanguage) {
    // Shows on this phone start in this language straight away; it is also saved to your details.
    setListen(code);
    setListenIn(code);
    setLanguageError(null);
    try {
      await api("/me", { method: "PATCH", json: { name: me.member.name, language: code, phone: me.member.phone } });
      await reload();
    } catch {
      setLanguageError("Saved on this phone only, because we couldn't reach the radio. Please choose it again when you're online.");
    }
  }

  async function eraseEverything() {
    setErase("working");
    setEraseError(null);
    try {
      // The server answers only once nothing of this member is left; otherwise it is an error.
      await api("/me", { method: "DELETE" });
      clearToken();
      setErase("done");
    } catch (e) {
      setEraseError(e instanceof OfflineError
        ? "No signal, so nothing has been deleted yet. Please try again when you're online."
        : (e as Error).message);
      setErase("confirm");
    }
  }

  if (erase === "done") {
    return (
      <StateScreen look="ink" title="Everything of yours is deleted."
        actions={<ButtonLink tone="turmeric" href="/">Back to the start</ButtonLink>}>
        <p>Your name, phone number, notes and every show that used them are gone. Everyone else&apos;s notes stay with {me.family.name}.</p>
      </StateScreen>
    );
  }
  if (erase) {
    const others = me.members.length > 1;
    return (
      <StateScreen look="ink" title="Delete everything of yours?"
        actions={<>
          <Button tone="white" onClick={eraseEverything} disabled={erase === "working"}>
            {erase === "working" ? "Deleting…" : "Delete everything"}
          </Button>
          {erase !== "working" && <TextLink onClick={() => { setErase(null); setEraseError(null); }}>Keep it</TextLink>}
        </>}>
        {/* On a failure the message takes the explanation's place, so the button stays on screen. */}
        {eraseError ? <p role="alert">{eraseError}</p> : <p>
          Your name, phone number, all your notes from every day and every show that used them. {others
            ? <>Everyone else&apos;s notes stay with {me.family.name}.</>
            : <>You&apos;re the last one here, so {me.family.name} goes too.</>} This can&apos;t be undone.
        </p>}
      </StateScreen>
    );
  }

  async function deleteMyNotes() {
    const ok = window.confirm(
      myNotes.length > 1
        ? `Delete all ${myNotes.length} of your notes from today? Their recordings, their words and any show that used them will be deleted.`
        : "Delete your note from today? Its recording, its words and any show that used it will be deleted.",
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

  function signOut() {
    const ok = window.confirm(
      "Sign out on this phone? Nothing is deleted: your notes stay with the family. You can come back with the invite link.",
    );
    if (!ok) return;
    clearToken();
    router.replace("/");
  }

  return (
    // From 768 px: the family on the left, what you can do on the right.
    <main className="flex flex-1 flex-col md:grid md:min-h-dvh md:grid-cols-[3fr_2fr] md:grid-rows-[auto_auto_1fr] md:content-start">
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
              <span className="relative flex flex-col items-end text-[17px] font-semibold">
                {languageName(m.language)}
                {/* Only for people who haven't spoken today. It opens WhatsApp; nothing is sent by itself. */}
                {m.id !== me.member.id && seconds === 0 && (
                  <a href={remindLink(m, me.family.name)} target="_blank" rel="noopener noreferrer"
                    aria-label={`Remind ${m.name} on WhatsApp`}
                    className="inline-flex min-h-[44px] items-center underline underline-offset-4">
                    Remind
                  </a>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <section className="mt-auto flex flex-col gap-[18px] px-6 pb-6 pt-8 md:col-start-2 md:row-span-3 md:row-start-1 md:mt-0 md:justify-center md:px-[10%] md:py-14">
        <Button onClick={() => setInviting(true)}>Invite someone</Button>

        <Field label="I listen in" hint="Shows start in this language. You can switch on the show too.">
          <select value={listenIn} className={inputClass}
            onChange={(e) => changeLanguage(e.target.value as ShowLanguage)}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </Field>

        <ErrorText message={languageError} />
        <ErrorText message={error} />
        <div className="flex flex-col items-start">
          <TextLink onClick={() => setEditing(true)}>Edit my details</TextLink>
          {myNotes.length > 0 && (
            <TextLink onClick={() => { if (!deleting) deleteMyNotes(); }}>
              {deleting ? "Deleting…" : myNotes.length > 1 ? "Delete my notes from today" : "Delete my note from today"}
            </TextLink>
          )}
          <TextLink onClick={signOut}>Sign out on this phone</TextLink>
          <TextLink onClick={() => setErase("confirm")}>Delete everything of mine</TextLink>
        </div>
      </section>

      {/* On the phone, after everything you can do; from 768 px, under the family on the left. */}
      <div className="md:col-start-1 md:row-start-3">
        <PastShows />
      </div>
    </main>
  );
}

export default function FamilyPage() {
  return <MeGate>{(me, reload) => <Phone wide><Family me={me} reload={reload} /></Phone>}</MeGate>;
}

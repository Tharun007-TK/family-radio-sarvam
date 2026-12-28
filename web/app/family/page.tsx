"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Coil, turnsFor } from "@/components/Coil";
import { wideTitle } from "@/components/Wide";
import { InviteBlock } from "@/components/InviteBlock";
import { PastShows } from "@/components/PastShows";
import { SaveFamilyButton } from "@/components/SaveFamily";
import { PhoneField, phoneFrom } from "@/components/PhoneField";
import { MeGate } from "@/components/MeGate";
import { Phone } from "@/components/Phone";
import { StateScreen } from "@/components/StateScreen";
import { Button, ButtonLink, ErrorText, Field, TextLink, inputClass } from "@/components/ui";
import { InstallApp } from "@/components/InstallApp";
import {
  ACCOUNTS_ON, LANGUAGES, OfflineError, api, clearAccountFamily, clearToken, forgetLastAccountFamily, getListenIn, hasCountryCode, languageName, remindLink, setListenIn,
  type Me, type ShowLanguage,
} from "@/lib/api";

const BANDS = [
  { bg: "bg-turmeric text-ink", coil: "#d7301f" },
  { bg: "bg-peacock text-white", coil: "#ffb81c" },
  { bg: "bg-lotus text-ink", coil: "#16120e" },
  { bg: "bg-ink text-white", coil: "#ffffff" },
];

/**
 * Numbers saved before 28 December may have no country code. We never add one ourselves: the owner
 * confirms it here. Until then, Call now still works but WhatsApp is hidden.
 */
function ConfirmCountry({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api("/me", { method: "PATCH", json: { phone: phoneFrom(new FormData(event.currentTarget)) } });
      await reload();
    } catch (e) {
      setError(e instanceof OfflineError ? "No signal, so nothing was saved. Please try again when you're online." : (e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} aria-busy={busy} className="flex flex-col gap-4 border-l-4 border-peacock bg-white pl-4">
      <p className="text-[19px] font-semibold leading-[1.3]">Which country is your number from?</p>
      <p className="text-[17px] leading-[1.4]">
        Your number was saved without a country code. Family can still call you; with the code they can also message you on WhatsApp.
      </p>
      <fieldset disabled={busy} className="contents">
        <PhoneField label="Your number" defaultNumber={me.member.phone ?? ""} />
      </fieldset>
      <ErrorText message={error} />
      <Button type="submit" tone="ink" aria-disabled={busy}>{busy ? "Saving…" : "Save my number"}</Button>
    </form>
  );
}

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
      // Only the fields on this form; an empty number box removes the number.
      await api("/me", { method: "PATCH", json: { name: form.get("name"), phone: phoneFrom(form) } });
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
          <PhoneField label="Phone number, if you want calls" defaultNumber={me.member.phone ?? ""}
            hint="Only your family sees it. Leave the number empty to remove it." />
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
  // /family?invite=1 ("Invite your family" after the first note) opens the invite straight away.
  const [inviting, setInviting] = useState(() => new URLSearchParams(window.location.search).get("invite") === "1");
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
      await api("/me", { method: "PATCH", json: { language: code } });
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
      clearAccountFamily(); // the account link went too; other families stay saved
      forgetLastAccountFamily();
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

  async function signOut() {
    const ok = window.confirm(me.member.linked
      ? "Sign out on this phone? Nothing is deleted. Sign in with Google again to come back."
      : "Sign out on this phone? Nothing is deleted: your notes stay with the family. You can come back with the invite link.");
    if (!ok) return;
    clearToken();
    clearAccountFamily();
    forgetLastAccountFamily();
    if (ACCOUNTS_ON) await (await import("@/lib/account")).signOutHere(); // Google sign-in on this phone only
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
            <li key={m.id} className={`relative flex min-h-[84px] gap-4 overflow-hidden px-6 md:min-h-[104px] md:px-[8%] ${band.bg}`}>
              {/* A long name gets smaller type (down to 20 px) before it would break mid-word. */}
              <span className="relative min-w-0 flex-1 self-center font-semibold tracking-[-0.03em] [overflow-wrap:anywhere]"
                style={{ fontSize: `clamp(20px, calc((100vw - 290px) / ${(Math.max(...m.name.split(" ").map((w) => w.length)) * 0.58).toFixed(2)}), 28px)` }}>{m.name}{m.id === me.member.id ? ", you" : ""}</span>
              {/* Its own space between the name and the language, so it never sits behind either. */}
              <span aria-hidden="true" className="relative w-[100px] shrink-0">
                <Coil color={band.coil} turns={turnsFor(seconds)} style={{ position: "absolute", left: 0, top: -8, width: 100, height: 100 }} />
              </span>
              <span className="relative flex shrink-0 flex-col items-end justify-center text-[17px] font-semibold">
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
        {me.member.phone && !hasCountryCode(me.member.phone) && <ConfirmCountry me={me} reload={reload} />}
        <Button onClick={() => setInviting(true)}>Invite someone</Button>
        {!me.member.linked && <SaveFamilyButton tone="ink" />}
        {me.member.linked && ACCOUNTS_ON && (
          <p className="text-[17px] leading-[1.4]">
            Saved to your Google account. <TextLink href="/account">My families</TextLink>
          </p>
        )}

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
          <InstallApp linked={me.member.linked} />
          <TextLink onClick={signOut}>Sign out on this phone</TextLink>
          <TextLink onClick={() => setErase("confirm")}>Delete everything of mine</TextLink>
          <TextLink href="/welcome">About Family Radio</TextLink>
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

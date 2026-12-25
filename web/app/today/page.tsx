"use client";

import Link from "next/link";
import { useState } from "react";
import { Coil, turnsFor } from "@/components/Coil";
import { MeGate } from "@/components/MeGate";
import { Recorder } from "@/components/Recorder";
import { Arrow } from "@/components/ui";
import { COLORS, dp } from "@/lib/design";
import { languageName, type Me } from "@/lib/api";

// Each person gets a flat colour band. The longer they spoke, the taller the band and the longer its coil.
const BANDS = [
  { bg: "bg-turmeric text-ink", coil: COLORS.kumkum },
  { bg: "bg-peacock text-white", coil: COLORS.turmeric },
  { bg: "bg-lotus text-ink", coil: COLORS.ink },
  { bg: "bg-ink text-white", coil: COLORS.white },
];

type Speaker = { id: string; name: string; seconds: number; languages: string[] };

/** One row per person, in the order they first spoke today, with their notes added together. */
function speakersOf(me: Me): Speaker[] {
  const byId = new Map<string, Speaker>();
  for (const note of me.notes) {
    const s = byId.get(note.member_id) ?? { id: note.member_id, name: note.member_name, seconds: 0, languages: [] };
    s.seconds += note.duration;
    const language = languageName(note.spoken_language);
    if (!s.languages.includes(language)) s.languages.push(language);
    byId.set(note.member_id, s);
  }
  return [...byId.values()];
}

/** "Tamil", "Tamil and English", "Tamil, English and Hindi". */
function joinWords(words: string[]): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function SpeakIcon() {
  return (
    <svg viewBox="0 0 26 26" className="size-[26px] shrink-0" aria-hidden="true">
      <circle cx="13" cy="13" r="11" fill="currentColor" />
    </svg>
  );
}
function PlayIcon() {
  return (
    <svg viewBox="0 0 26 26" className="size-[26px] shrink-0" aria-hidden="true">
      <path d="M5 2 L24 13 L5 24 Z" fill="currentColor" />
    </svg>
  );
}

function SpeakerBand({ speaker, index, mine }: { speaker: Speaker; index: number; mine: boolean }) {
  const band = BANDS[index % BANDS.length];
  // From the design: 21 seconds is 240 px tall, 10 seconds is 115 px.
  const height = Math.min(300, Math.max(124, Math.round(speaker.seconds * 11.4)));
  const coilSize = Math.round(height * 1.1 + 45);
  return (
    <li className={`relative flex flex-col justify-between overflow-hidden px-6 py-4 ${band.bg}`} style={{ height: dp(height) }}>
      <Coil color={band.coil} turns={turnsFor(speaker.seconds)}
        at={{ right: Math.round(2 - (height - 115) * 0.46), top: -30, size: coilSize }} />
      <h2 className="relative text-[34px] font-semibold leading-none tracking-[-0.03em]">
        {speaker.name}{mine ? ", you" : ""}
      </h2>
      <p className="relative text-[17px] font-semibold">
        {Math.round(speaker.seconds)} seconds, {joinWords(speaker.languages)}
      </p>
    </li>
  );
}

function Today({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [recording, setRecording] = useState(false);
  const speakers = speakersOf(me);
  const iSpoke = speakers.some((s) => s.id === me.member.id);

  if (recording) {
    return (
      <Recorder
        onClose={() => setRecording(false)}
        onSent={async () => {
          setRecording(false);
          await reload();
        }}
      />
    );
  }

  if (speakers.length === 0) {
    return (
      <main className="relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-white px-6 pb-7 pt-6 text-ink">
        {/* One short arc: nobody has spoken yet. */}
        <Coil color={COLORS.kumkum} turns={1} at={{ left: -432, top: 146, size: 1100 }} />
        <header className="relative flex items-center justify-between">
          <h1 className="font-semibold tracking-[-0.04em]" style={{ fontSize: dp(64), lineHeight: 0.9 }}>Today</h1>
          <Link href="/family" className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4">
            Family
          </Link>
        </header>
        <h2 className="relative mt-[72px] font-semibold tracking-[-0.04em]" style={{ fontSize: dp(40), lineHeight: 0.95 }}>
          It&apos;s quiet in here.
        </h2>
        <p className="relative mt-4 text-[19px] leading-[1.4]">Be the first to speak. The show begins with one voice.</p>
        <button type="button" onClick={() => setRecording(true)}
          className="relative mt-auto flex min-h-[84px] w-full items-center justify-between bg-kumkum px-[22px] text-2xl font-semibold text-white">
          <span>Speak first</span>
          <Arrow />
        </button>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-white text-ink">
      <header className="flex items-end justify-between gap-4 px-6 pb-4 pt-5">
        <h1 className="font-semibold tracking-[-0.04em]" style={{ fontSize: dp(64), lineHeight: 0.9 }}>Today</h1>
        <p className="text-right text-base leading-[1.25]">
          {speakers.length} of {me.members.length} have spoken<br />
          <Link href="/family" className="inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4">
            {me.family.name}
          </Link>
        </p>
      </header>

      <ul>
        {speakers.map((s, i) => <SpeakerBand key={s.id} speaker={s} index={i} mine={s.id === me.member.id} />)}
      </ul>

      <footer className="flex flex-1 flex-col justify-between gap-5 px-6 pb-6 pt-[18px]">
        {!iSpoke ? (
          <p className="text-[28px] font-semibold leading-[1.1] tracking-[-0.03em]">Waiting to hear from you.</p>
        ) : <span />}
        <div className="grid grid-cols-2 gap-[10px]">
          <button type="button" onClick={() => setRecording(true)}
            className="flex min-h-[72px] items-center justify-between bg-kumkum px-[18px] text-[20px] font-semibold text-white">
            <span>Speak</span>
            <SpeakIcon />
          </button>
          <Link href="/show" className="flex min-h-[72px] items-center justify-between bg-ink px-[18px] text-[20px] font-semibold text-white">
            <span>Listen</span>
            <PlayIcon />
          </Link>
        </div>
      </footer>
    </main>
  );
}

export default function TodayPage() {
  return <MeGate>{(me, reload) => <Today me={me} reload={reload} />}</MeGate>;
}

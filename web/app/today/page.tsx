"use client";

import Link from "next/link";
import { useState } from "react";
import { Coil } from "@/components/Coil";
import { MeGate } from "@/components/MeGate";
import { Recorder } from "@/components/Recorder";
import { languageName, type Me } from "@/lib/api";

// Each note gets a flat colour band; the coil inside grows with the length of the note.
const BANDS = [
  { bg: "bg-turmeric text-ink", coil: "#d7301f" },
  { bg: "bg-peacock text-white", coil: "#ffb81c" },
  { bg: "bg-lotus text-ink", coil: "#16120e" },
  { bg: "bg-ink text-white", coil: "#ffffff" },
];

function SpeakIcon() {
  return <span className="block size-6 shrink-0 rounded-full bg-white" aria-hidden="true" />;
}
function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0" aria-hidden="true">
      <path d="M6 4l14 8-14 8z" fill="currentColor" />
    </svg>
  );
}

function Today({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [recording, setRecording] = useState(false);
  const speakers = new Set(me.notes.map((n) => n.member_id));
  const iSpoke = speakers.has(me.member.id);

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

  return (
    <main className="flex flex-1 flex-col">
      <header className="flex items-start justify-between gap-4 px-6 pb-5 pt-6">
        <h1 className="text-6xl">Today</h1>
        <div className="pt-1 text-right">
          {me.notes.length > 0 && (
            <p className="text-base">{speakers.size} of {me.members.length} have spoken</p>
          )}
          <Link href="/family" className="inline-block py-2 font-semibold underline underline-offset-4">
            {me.family.name}
          </Link>
        </div>
      </header>

      {me.notes.length === 0 ? (
        <section className="flex flex-1 flex-col px-6">
          <h2 className="mt-8 text-4xl">It&apos;s quiet in here.</h2>
          <p className="mt-4 text-lg">Be the first to speak. The show begins with one voice.</p>
          <div className="mt-auto flex justify-center overflow-hidden pt-10">
            <Coil color="#d7301f" className="w-4/5 translate-y-1/3" />
          </div>
        </section>
      ) : (
        <ul className="flex-1">
          {me.notes.map((note, i) => {
            const band = BANDS[i % BANDS.length];
            const mine = note.member_id === me.member.id;
            return (
              <li key={note.id} className={`relative overflow-hidden px-6 py-5 ${band.bg}`}>
                <Coil
                  color={band.coil}
                  className="pointer-events-none absolute -right-6 top-1/2 -translate-y-1/2"
                  // A longer voice note shows more of the coil.
                  style={{ width: `${30 + Math.min(note.duration, 29) * 2}%` }}
                />
                <div className="relative pr-24">
                  <p className="text-3xl font-semibold">{note.member_name}{mine ? ", you" : ""}</p>
                  <p className="mt-6 text-base font-semibold">
                    {Math.round(note.duration)} seconds, {languageName(note.spoken_language)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <footer className="space-y-4 px-6 pb-8 pt-5">
        {me.notes.length > 0 && !iSpoke && <p className="text-2xl font-semibold">Waiting to hear from you.</p>}
        {me.notes.length === 0 ? (
          <button type="button" onClick={() => setRecording(true)}
            className="flex min-h-20 w-full items-center justify-between bg-kumkum px-5 text-2xl font-semibold text-white">
            <span>Speak first</span>
            <SpeakIcon />
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setRecording(true)}
              className="flex min-h-20 items-center justify-between bg-kumkum px-5 text-xl font-semibold text-white">
              <span>Speak</span>
              <SpeakIcon />
            </button>
            <Link href="/show" className="flex min-h-20 items-center justify-between bg-ink px-5 text-xl font-semibold text-white">
              <span>Listen</span>
              <PlayIcon />
            </Link>
          </div>
        )}
      </footer>
    </main>
  );
}

export default function TodayPage() {
  return <MeGate>{(me, reload) => <Today me={me} reload={reload} />}</MeGate>;
}

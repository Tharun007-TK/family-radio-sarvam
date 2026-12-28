"use client";

import { SaveFamilyLine, SwitchFamilyLink } from "@/components/SaveFamily";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Coil, turnsFor } from "@/components/Coil";
import { MeGate } from "@/components/MeGate";
import { Phone } from "@/components/Phone";
import { WideCoil, wideTitle } from "@/components/Wide";
import { Recorder, THROW_AWAY_QUESTION } from "@/components/Recorder";
import { useBackStep } from "@/lib/backStep";
import { StateScreen } from "@/components/StateScreen";
import { Arrow, ButtonLink, TextLink } from "@/components/ui";
import { COLORS, dp } from "@/lib/design";
import { forgetRecordOnArrival, languageName, shouldRecordOnArrival, type Me } from "@/lib/api";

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
    <li className={`relative flex flex-col justify-between overflow-hidden px-6 py-4 [container-type:inline-size] md:px-[5%] ${band.bg}`} style={{ height: dp(height) }}>
      <Coil color={band.coil} turns={turnsFor(speaker.seconds)}
        at={{ right: Math.round(2 - (height - 115) * 0.46), top: -30, size: coilSize }} />
      {/* The left part of the band, clear of the coil on the right. A long name gets smaller type. */}
      <h2 className="relative max-w-[58%] font-semibold leading-none tracking-[-0.03em] [overflow-wrap:anywhere]"
        style={{ fontSize: nameSize(speaker.name, 58, 22, 34) }}>
        {speaker.name}{mine ? ", you" : ""}
      </h2>
      <p className="relative text-[17px] font-semibold">
        {Math.round(speaker.seconds)} seconds, {joinWords(speaker.languages)}
      </p>
    </li>
  );
}

function Today({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  // Straight to the recorder after "Record your first note" on the ready screen.
  const [arrival] = useState(shouldRecordOnArrival); // "Your family is ready.", straight after Create
  // Two screens that open over Today: the recorder, and "You're on today's show." after a note is added.
  // Each is a step in the browser history, so the phone's Back button closes it.
  const [overlay, setOverlay] = useState<null | "recording" | "sent">(arrival !== null ? "recording" : null);
  const recording = overlay === "recording";
  const sent = overlay === "sent";
  const setRecording = (on: boolean) => setOverlay(on ? "recording" : null);
  const unsent = useRef(false); // the recorder holds a note that hasn't been sent
  const onUnsent = useCallback((u: boolean) => { unsent.current = u; }, []);
  const leave = useBackStep(overlay !== null, () => setOverlay(null), () => !unsent.current || window.confirm(THROW_AWAY_QUESTION));
  useEffect(() => forgetRecordOnArrival(), []);
  const speakers = speakersOf(me);
  const iSpoke = speakers.some((s) => s.id === me.member.id);

  if (recording) {
    return (
      <Phone wide>
        <Recorder notice={arrival} onUnsent={onUnsent}
          onClose={() => setRecording(false)}
          onSent={() => {
            unsent.current = false;
            setOverlay("sent");
            reload(); // in the background: Today is up to date when they come back to it
          }}
        />
      </Phone>
    );
  }

  if (sent) {
    // One main action. Someone still alone in the family is offered the invite too.
    const alone = me.members.length === 1;
    return (
      <Phone wide>
        <StateScreen look="turmeric" title="You're on today's show."
          actions={<>
            {/* replace: this screen's history step becomes the show, so Back from the show returns to Today. */}
            <ButtonLink tone="ink" href="/show" replace onClick={leave} icon={<PlayIcon />}>Listen now</ButtonLink>
            <div className="flex flex-col items-start">
              {alone && <TextLink href="/family?invite=1" replace onNavigate={leave}>Invite your family</TextLink>}
              <TextLink onClick={() => setOverlay(null)}>Back to today</TextLink>
            </div>
          </>}>
          <p>{alone
            ? "Your voice starts the show. Invite your family, so they can add theirs."
            : `Everyone in ${me.family.name} will hear you today.`}</p>
        </StateScreen>
      </Phone>
    );
  }

  if (speakers.length === 0) {
    const quiet = wideTitle(40, 0.95);
    return (
      <Phone wide>
        {/* From 768 px: the headline bottom-left, the message and button bottom-right. */}
        <main className="relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-white px-6 pb-7 pt-6 text-ink md:grid md:grid-cols-2 md:grid-rows-[auto_1fr] md:gap-x-[8%] md:px-[5%] md:pb-14 md:pt-7">
          {/* One short arc: nobody has spoken yet. */}
          <Coil color={COLORS.kumkum} turns={1} at={{ left: -432, top: 146, size: 1100 }} className="md:hidden" />
          <WideCoil color={COLORS.kumkum} turns={1} />
          {/* Its own row, so the row below stays as it is for everyone else. */}
          {/* Phone: on its own row, so the row below stays as it is. From 768 px: in that row, where there's room. */}
          <SwitchFamilyLink linked={me.member.linked} className="relative -mb-2 -mt-3 inline-flex min-h-[44px] items-center self-end text-[17px] font-semibold underline underline-offset-4 md:hidden" />
          <header className="relative flex items-center justify-between md:col-span-2">
            <h1 className="font-semibold tracking-[-0.04em]" style={{ fontSize: dp(64), lineHeight: 0.9 }}>Today</h1>
            <div className="flex gap-5">
              <SwitchFamilyLink linked={me.member.linked} className="hidden min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4 md:inline-flex" />
              <Link href="/family#past-shows" className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4">
              Past shows
            </Link>
              <Link href="/family" className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4">
                Family
              </Link>
            </div>
          </header>
          <h2 className={`relative mt-[72px] md:mt-0 md:self-end ${quiet.className}`} style={quiet.style}>
            It&apos;s quiet in here.
          </h2>
          {/* On the phone these two follow the headline; from 768 px they sit together on the right. */}
          <div className="contents md:flex md:max-w-[480px] md:flex-col md:gap-6 md:self-end">
            <p className="relative mt-4 text-[19px] leading-[1.4] md:mt-0 md:text-[22px]">Be the first to speak. The show begins with one voice.</p>
            <div className="mt-2 md:mt-0"><SaveFamilyLine memberId={me.member.id} linked={me.member.linked} /></div>
            <button type="button" onClick={() => setRecording(true)}
              className="relative mt-auto flex min-h-[84px] w-full items-center justify-between bg-kumkum px-[22px] text-2xl font-semibold text-white">
              <span>Speak first</span>
              <Arrow />
            </button>
          </div>
        </main>
      </Phone>
    );
  }

  const speak = () => setRecording(true);
  // Two drawings of the same screen, one shown at a time: the phone screen, and from 1024 px the laptop
  // screen. The laptop screen gives each person a column, which gets too narrow past four people;
  // then the phone screen, where people stack as rows, is used on laptops too.
  const laptop = speakers.length <= LAPTOP_MAX_SPEAKERS;
  return (
    <>
      {/* The list uses the whole window from 768 px: one full-width band per person. */}
      <Phone wide className={laptop ? "lg:hidden" : ""}>
        <main className="flex min-h-dvh flex-1 flex-col bg-white text-ink">
          <header className="flex items-end justify-between gap-4 px-6 pb-4 pt-5 md:px-[5%] md:pt-7">
            <h1 className="font-semibold tracking-[-0.04em]" style={{ fontSize: dp(64), lineHeight: 0.9 }}>Today</h1>
            <p className="text-right text-base leading-[1.25]">
              {speakers.length} of {me.members.length} have spoken<br />
              <Link href="/family" className="inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4">
                {me.family.name}
              </Link>
              <br />
              <Link href="/family#past-shows" className="inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4">
                Past shows
              </Link>
              <SwitchFamilyLink linked={me.member.linked} className="flex min-h-[44px] items-center justify-end font-semibold underline underline-offset-4" />
            </p>
          </header>

          <ul>
            {speakers.map((s, i) => <SpeakerBand key={s.id} speaker={s} index={i} mine={s.id === me.member.id} />)}
          </ul>

          <footer className="flex flex-1 flex-col justify-between gap-5 px-6 pb-6 pt-[18px] md:px-[5%] md:pb-10">
            {!iSpoke ? (
              <p className="text-[28px] font-semibold leading-[1.1] tracking-[-0.03em]">Waiting to hear from you.</p>
            ) : <span />}
            <div className="flex flex-col gap-2">
            <SaveFamilyLine memberId={me.member.id} linked={me.member.linked} />
            <div className="grid grid-cols-2 gap-[10px]">
              <button type="button" onClick={speak}
                className={`flex min-h-[72px] items-center justify-between px-[18px] text-[20px] font-semibold ${speakLook(iSpoke)}`}>
                <span>Speak</span>
                <SpeakIcon />
              </button>
              <Link href="/show" className={`flex min-h-[72px] items-center justify-between px-[18px] text-[20px] font-semibold ${listenLook(iSpoke)}`}>
                <span>Listen</span>
                <PlayIcon />
              </Link>
            </div>
            </div>
          </footer>
        </main>
      </Phone>
      {laptop && <LaptopToday me={me} speakers={speakers} iSpoke={iSpoke} onSpeak={speak} />}
    </>
  );
}

const LAPTOP_MAX_SPEAKERS = 4;

/**
 * Speak and Listen stay in the same places and both always work. What changes is which one stands out:
 * Speak (solid red) until you have spoken today, then Listen (solid ink). The other is drawn as an outline.
 */
function speakLook(iSpoke: boolean): string {
  return iSpoke ? "border-[3px] border-kumkum bg-white text-kumkum" : "bg-kumkum text-white";
}
function listenLook(iSpoke: boolean): string {
  return iSpoke ? "bg-ink text-white" : "border-[3px] border-ink bg-white text-ink";
}

/**
 * A name's size: `max` px, made smaller (down to `min`) when its longest word would not fit across
 * `share` percent of its container, so a long name doesn't break in the middle. The container is a
 * size container: 100cqw is its width inside the padding. A letter of this font is a little over half
 * its size wide.
 */
function nameSize(name: string, share: number, min: number, max: number): string {
  const longest = Math.max(...name.split(" ").map((w) => w.length));
  return `clamp(${min}px, calc(${share}cqw / ${(longest * 0.58).toFixed(2)}), ${max}px)`;
}

/** The laptop column's 44 px name, as wide as the column allows (down to 26 px). */
function nameFits(name: string): string {
  return nameSize(name, 100, 26, 44);
}

/** The laptop screen: one column per person, as wide as they spoke long, then Speak and Listen. */
function LaptopToday({ me, speakers, iSpoke, onSpeak }: {
  me: Me; speakers: Speaker[]; iSpoke: boolean; onSpeak: () => void;
}) {
  const big = "flex min-h-[84px] items-center justify-between gap-[18px] px-[22px] text-2xl font-semibold";
  return (
    <main className="hidden h-dvh min-h-[600px] flex-col overflow-hidden bg-white text-ink lg:flex">
      <header className="flex items-end justify-between px-10 pb-[26px] pt-7">
        <h1 className="text-[104px] font-semibold leading-[0.82] tracking-[-0.04em]">Today</h1>
        <div className="flex items-center gap-8">
          <p className="text-lg">{speakers.length} of {me.members.length} have spoken</p>
          <SwitchFamilyLink linked={me.member.linked} className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4" />
          <Link href="/family#past-shows" className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4">
            Past shows
          </Link>
          <Link href="/family" className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4">
            {me.family.name}
          </Link>
        </div>
      </header>
      <div className="flex flex-1">
        <ul className="flex min-w-0 flex-1">
          {speakers.map((s, i) => {
            const band = BANDS[i % BANDS.length];
            return (
              <li key={s.id} className={`screen-column relative flex min-w-0 flex-col justify-between overflow-hidden p-6 ${band.bg}`}
                style={{ flex: `${Math.max(s.seconds, 6)} 1 0px` }}>
                <Coil color={band.coil} turns={turnsFor(s.seconds)}
                  style={{
                    position: "absolute", left: 8, top: 110, aspectRatio: "1",
                    // As drawn: about as wide as the column. Never wider, so the coil isn't cut off.
                    width: `min(${Math.max(300, s.seconds * 22)}px, calc(100% - 16px))`, height: "auto",
                  }} />
                <h2 className="relative font-semibold leading-[0.95] tracking-[-0.04em] [overflow-wrap:anywhere]"
                  style={{ fontSize: nameFits(s.name + (s.id === me.member.id ? ", you" : "")) }}>
                  {s.name}{s.id === me.member.id ? ", you" : ""}
                </h2>
                <div className="relative text-[19px] leading-[1.4]">
                  <p className="font-semibold">{Math.round(s.seconds)} seconds</p>
                  <p>{joinWords(s.languages)}</p>
                </div>
              </li>
            );
          })}
        </ul>
        {/* Speak and Listen: a fixed 300 px, as in the design (about 290 of 1280). The people share the rest. */}
        <div className="flex w-[300px] shrink-0 flex-col justify-between pb-8 pl-6 pr-10 pt-6">
          {!iSpoke ? (
            <p className="text-[44px] font-semibold leading-[0.95] tracking-[-0.04em]">Waiting to hear from you.</p>
          ) : <span />}
          <div className="flex flex-col gap-[10px]">
            <SaveFamilyLine memberId={me.member.id} linked={me.member.linked} />
            <button type="button" onClick={onSpeak} className={`${big} ${speakLook(iSpoke)}`}>
              <span>Speak</span>
              <Arrow />
            </button>
            <Link href="/show" className={`${big} ${listenLook(iSpoke)}`}>
              <span>Listen</span>
              <Arrow />
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function TodayPage() {
  return <MeGate>{(me, reload) => <Today me={me} reload={reload} />}</MeGate>;
}

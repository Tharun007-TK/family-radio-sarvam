"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Dial } from "./Dial";
import { PauseIcon, PlayIcon } from "./Recorder";
import { LANGUAGES } from "@/lib/api";
import { voiceColor } from "./Site";
import { dp, lp } from "@/lib/design";
import type { Sample, SampleShow } from "@/lib/sample";

// The sample show on the landing page. One player for the whole page, so the Dial, the "Hear a sample"
// button and the show bar all play, show and light up the same thing.
// Each sample show is a station. Turning the dial while a note plays carries on from the same second
// of the same note in the other show: the family's voice stays, only the host's language changes.
// The audio loads only after a tap (preload="none").

export function partAt(show: SampleShow, seconds: number): number {
  return show.parts.reduce((found, p, i) => (seconds >= p.start ? i : found), 0);
}

function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}

type Player = {
  sample: Sample;
  show: SampleShow;
  playing: boolean;
  started: boolean; // pressed play at least once
  current: number; // the part playing now
  play: () => void;
  toggle: () => void;
  seek: (seconds: number) => void; // jump there and play
  turnTo: (language: string) => void;
};

const PlayerContext = createContext<Player | null>(null);

export function useSamplePlayer(): Player | null {
  return useContext(PlayerContext);
}

export function SamplePlayer({ sample, children }: { sample: Sample; children: ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null);
  const resume = useRef<{ at: number; play: boolean } | null>(null);
  const [language, setLanguage] = useState(sample.shows[0].language);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [now, setNow] = useState(0);
  const show = sample.shows.find((s) => s.language === language) ?? sample.shows[0];

  // After turning the dial while playing: the new show's file isn't loaded (preload="none"), so start it.
  // Loading it fires onLoaded, which moves to the same place.
  useEffect(() => {
    if (resume.current?.play) audio.current?.play().catch(() => undefined);
  }, [show.audio]);

  function play() {
    setStarted(true);
    audio.current?.play().catch(() => undefined);
  }

  function toggle() {
    if (audio.current?.paused) play();
    else audio.current?.pause();
  }

  function seek(at: number) {
    const el = audio.current;
    if (!el) return;
    setStarted(true);
    setNow(at);
    if (el.readyState >= 1) el.currentTime = at;
    else resume.current = { at, play: true }; // not loaded yet: onLoaded moves there
    el.play().catch(() => undefined);
  }

  function turnTo(code: string) {
    const next = sample.shows.find((s) => s.language === code);
    const el = audio.current;
    if (!next || code === language || !el) return;
    // The same part in the other show (both have the same running order), and the same second into it.
    const i = partAt(show, el.currentTime);
    const from = show.parts[i];
    const to = next.parts[Math.min(i, next.parts.length - 1)];
    const at = Math.min(to.start + Math.max(0, el.currentTime - from.start), to.end);
    resume.current = { at, play: !el.paused };
    setNow(at);
    setLanguage(next.language);
  }

  // When the new show's audio is ready, move to the same place and keep playing if it was.
  function onLoaded() {
    const el = audio.current;
    const r = resume.current;
    if (!el || !r) return;
    resume.current = null;
    el.currentTime = r.at;
    if (r.play) el.play().catch(() => undefined);
  }

  const value: Player = { sample, show, playing, started, current: partAt(show, now), play, toggle, seek, turnTo };
  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio ref={audio} src={show.audio} preload="none"
        onLoadedMetadata={onLoaded}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
        onEnded={() => { setPlaying(false); setNow(0); }} />
    </PlayerContext.Provider>
  );
}

/** Who is speaking now, for a line beside the dial. */
export function useNowSpeaking(): string {
  const p = useSamplePlayer();
  if (!p) return "";
  if (!p.started) return "Press play, then turn the dial.";
  const part = p.show.parts[p.current];
  return part.kind === "note" ? `Now, ${part.name}'s own voice.` : `The host, in ${languageName(p.show.language)}.`;
}

/** The app's own language dial, playing the sample. Place it inside a `relative` box. */
export function PlayerDial({ variant }: { variant: "phone" | "laptop" }) {
  const p = useSamplePlayer();
  if (!p) return null;
  const stations = p.sample.shows.map((s) => ({ code: s.language, name: languageName(s.language) }));
  return (
    <Dial stations={stations} value={p.show.language} onChange={p.turnTo} label="Sample show language" variant={variant}
      at={variant === "phone" ? { left: "50%", bottom: dp(120) } : { right: lp(168), top: "50%" }}>
      <button type="button" onClick={p.toggle} aria-label={p.playing ? "Pause the sample show" : "Play the sample show"}
        className="flex size-full items-center justify-center rounded-full bg-white text-ink">
        {p.playing ? <PauseIcon className="size-[35%]" /> : <PlayIcon className="size-[35%]" />}
      </button>
    </Dial>
  );
}

/** Who speaks when, for the show the dial is on: each part as wide as it is long. Family voices in
 * colour, the host in black. A red pointer marks whoever is speaking; tapping a part plays from there. */
export function PlayerBar() {
  const p = useSamplePlayer();
  if (!p) return null;
  const { show } = p;
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex h-[132px] md:h-[200px]" aria-label={`Who speaks when, in the ${languageName(show.language)} show`}>
        {show.parts.map((part, i) => {
          // A part lasts until the next one starts, so the short pauses belong to the part before.
          const end = show.parts[i + 1]?.start ?? part.end;
          const seconds = Math.round(part.end - part.start);
          const who = part.kind === "note" ? part.name : "Host";
          const on = p.started && i === p.current;
          return (
            <li key={i} className="relative flex min-w-0" style={{ flex: `${end - part.start} 1 0px` }}>
              {on && (
                <svg viewBox="0 0 28 30" aria-hidden="true" className="absolute left-1/2 top-0 z-10 h-[22px] w-[20px] -translate-x-1/2">
                  <path d="M0 0 H28 L14 30 Z" fill="#d7301f" />
                </svg>
              )}
              <button type="button" onClick={() => p.seek(part.start)} aria-current={on ? "true" : undefined}
                aria-label={`${who}, ${seconds} seconds. Play from here.`}
                className={`flex w-full min-w-0 flex-col justify-end gap-1 overflow-hidden px-2 pb-3 pt-8 text-left font-semibold md:px-3 md:pb-4 ${part.kind === "note" ? voiceColor(show, part.name) : "bg-ink text-white"}`}>
                <span className={`truncate text-[17px] md:text-[20px] ${on ? "underline decoration-[3px] underline-offset-4" : ""}`}>{who}</span>
                <span className="text-[17px] tabular-nums">{seconds}s</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

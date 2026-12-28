"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Dial } from "./Dial";
import { PauseIcon, PlayIcon } from "./Recorder";
import { LANGUAGES } from "@/lib/api";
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

  function play() {
    setStarted(true);
    audio.current?.play().catch(() => undefined);
  }

  function toggle() {
    if (audio.current?.paused) play();
    else audio.current?.pause();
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

  const value: Player = { sample, show, playing, started, current: partAt(show, now), play, toggle, turnTo };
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

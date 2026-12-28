"use client";

import { useRef, useState } from "react";
import { Dial } from "./Dial";
import { PauseIcon, PlayIcon } from "./Recorder";
import { LANGUAGES } from "@/lib/api";
import { dp, lp, sitePad } from "@/lib/design";
import type { Sample, SampleShow } from "@/lib/sample";

// The sample show on the landing page, on the same dial as the app's Show screen.
// Each sample show is a station. Turning the dial while a note plays carries on from the same second
// of the same note in the other show: the family's voice stays, only the host's language changes.

function partAt(show: SampleShow, seconds: number): number {
  return show.parts.reduce((found, p, i) => (seconds >= p.start ? i : found), 0);
}

function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}

export function SampleDial({ sample, variant }: { sample: Sample; variant: "phone" | "laptop" }) {
  const audio = useRef<HTMLAudioElement>(null);
  const resume = useRef<{ at: number; play: boolean } | null>(null);
  const [language, setLanguage] = useState(sample.shows[0].language);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const show = sample.shows.find((s) => s.language === language) ?? sample.shows[0];
  const part = show.parts[partAt(show, now)];

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => undefined);
    else el.pause();
  }

  function turnTo(code: string) {
    const next = sample.shows.find((s) => s.language === code);
    const el = audio.current;
    if (!next || code === language || !el) return;
    // The same part in the other show (both shows have the same running order), and the same second
    // into it, so a note carries on where it was.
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

  const who = !playing && now === 0
    ? "Press play, then turn the dial."
    : part.kind === "note"
      ? `Now, ${part.name}'s own voice.`
      : `The host, in ${languageName(language)}.`;

  const stations = sample.shows.map((s) => ({ code: s.language, name: languageName(s.language) }));
  const phone = variant === "phone";
  const dial = (
    <Dial stations={stations} value={language} onChange={turnTo} label="Sample show language" variant={variant}
      at={phone ? { left: "50%", bottom: dp(120) } : { right: lp(168), top: "50%" }}>
      <button type="button" onClick={toggle} aria-label={playing ? "Pause the sample show" : "Play the sample show"}
        className="flex size-full items-center justify-center rounded-full bg-white text-ink">
        {playing ? <PauseIcon className="size-[35%]" /> : <PlayIcon className="size-[35%]" />}
      </button>
    </Dial>
  );

  return (
    <section aria-labelledby={`sample-${variant}`}
      className={phone ? "relative overflow-hidden bg-turmeric text-ink" : "laptop-frame relative overflow-hidden bg-turmeric text-ink"}
      style={{ height: phone ? dp(760) : lp(800) }}>
      <div className={phone ? "relative flex flex-col gap-4 px-6 pt-12" : `relative flex flex-col gap-6 pt-[calc(150*var(--lp))] ${sitePad}`}
        style={phone ? undefined : { maxWidth: lp(680) }}>
        <h2 id={`sample-${variant}`} className="font-semibold tracking-[-0.04em]"
          style={{ fontSize: phone ? dp(48) : "clamp(48px, calc(84 * var(--lp)), 84px)", lineHeight: 0.92 }}>
          Hear a sample show.
        </h2>
        <p className="text-[18px] leading-[1.4] md:text-[22px]">
          One real voice note. Turn the dial: the host changes language, the voice stays.
        </p>
        <p className="text-[20px] font-semibold leading-[1.3] tracking-[-0.01em] md:text-[26px]" aria-live="polite">{who}</p>
      </div>
      {dial}
      <audio ref={audio} src={show.audio} preload="metadata"
        onLoadedMetadata={onLoaded}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
        onEnded={() => { setPlaying(false); setNow(0); }} />
    </section>
  );
}

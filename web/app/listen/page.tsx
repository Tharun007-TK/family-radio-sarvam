"use client";

import { useRef, useState } from "react";
import { PauseIcon, PlayIcon } from "@/components/Recorder";
import { SiteFooter, SiteNav, voiceColor } from "@/components/Site";
import { languageName } from "@/lib/api";
import { sitePad } from "@/lib/design";
import { showSeconds, useSample, voicesOf, type SampleShow } from "@/lib/sample";

// The sample show, played from files shipped with the website (public/sample/), so it works even
// while the API is asleep. Switch the host's language: the family's own recordings stay the same.
export default function Listen() {
  const sample = useSample();
  const [chosen, setChosen] = useState(0);
  const shows = sample.kind === "ready" ? sample.sample.shows : [];
  const show = shows[chosen] ?? null;

  return (
    <div className="min-h-dvh bg-white text-ink">
      <header className={`flex flex-col gap-16 bg-turmeric pb-14 pt-7 ${sitePad}`}>
        <SiteNav current="/listen" />
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
          <h1 className="max-w-[700px] text-[clamp(56px,9vw,120px)] font-semibold leading-[0.86] tracking-[-0.04em]">Hear one show.</h1>
          {shows.length > 1 && (
            <div className="flex flex-col items-start gap-[10px]">
              <p className="text-[17px] font-semibold">Host&apos;s language</p>
              <div className="flex bg-ink" role="group" aria-label="Host's language">
                {shows.map((s, i) => (
                  <button key={s.language} type="button" aria-pressed={i === chosen} onClick={() => setChosen(i)}
                    className={`min-h-[64px] px-7 text-[20px] font-semibold text-white ${i === chosen ? "bg-kumkum" : "bg-ink"}`}>
                    {languageName(s.language)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      {sample.kind === "loading" && <p className={`py-16 text-[19px] ${sitePad}`} aria-busy="true">Tuning in…</p>}
      {sample.kind === "missing" && (
        <section className={`flex flex-col gap-4 py-16 ${sitePad}`}>
          <h2 className="text-[clamp(32px,4vw,48px)] font-semibold tracking-[-0.03em]">The sample show isn&apos;t on air yet.</h2>
          <p className="max-w-[560px] text-[19px] leading-[1.4]">We&apos;re still recording it. Please come back soon, or start your own family and hear your own show.</p>
        </section>
      )}
      {/* key: a new language starts its own player from the beginning. */}
      {show && <Player key={show.language} show={show} />}

      <SiteFooter />
    </div>
  );
}

function Player({ show }: { show: SampleShow }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const current = show.parts.reduce((found, p, i) => (now >= p.start ? i : found), 0);
  const voices = voicesOf(show);

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => undefined);
    else el.pause();
  }

  function playFrom(seconds: number) {
    const el = audio.current;
    if (!el) return;
    el.currentTime = seconds;
    setNow(seconds);
    el.play().catch(() => undefined);
  }

  return (
    <>
      <ol>
        {show.parts.map((p, i) => {
          const on = i === current;
          return (
            <li key={i}>
              {/* On a phone: name and length on top, the words underneath. From 768 px: three columns. */}
              <button type="button" aria-current={on ? "true" : undefined} onClick={() => playFrom(p.start)}
                className={`grid w-full grid-cols-[1fr_auto] items-baseline gap-x-5 gap-y-2 py-5 text-left md:grid-cols-[minmax(76px,1fr)_minmax(0,4fr)_auto] md:gap-5 md:py-6 font-mixed ${sitePad} ${p.kind === "note" ? voiceColor(show, p.name) : "bg-ink text-white"}`}>
                <span className="col-start-1 row-start-1 text-[18px] font-semibold md:col-auto md:row-auto">{p.kind === "note" ? p.name : "Host"}</span>
                <span className={`col-span-2 row-start-2 font-semibold leading-[1.25] tracking-[-0.015em] md:col-span-1 md:row-auto ${on ? "text-[clamp(24px,3vw,34px)]" : "text-[22px]"}`}>{p.text}</span>
                <span className="col-start-2 row-start-1 text-[17px] font-semibold md:col-auto md:row-auto">{Math.round(p.end - p.start)}s</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className={`flex flex-wrap items-center justify-between gap-x-10 gap-y-6 pb-[72px] pt-10 ${sitePad}`}>
        <div className="flex items-center gap-6">
          <button type="button" onClick={toggle} aria-label={playing ? "Pause the sample show" : "Play the sample show"}
            className="flex size-[104px] shrink-0 items-center justify-center rounded-full bg-kumkum text-white">
            {playing ? <PauseIcon className="size-[38px]" /> : <PlayIcon className="size-[38px]" />}
          </button>
          <p className="text-[24px] font-semibold tracking-[-0.02em]">
            {playing ? "Playing" : "Play the show"}, {showSeconds(show)} seconds
          </p>
        </div>
        {voices.length > 0 && (
          <p className="max-w-[420px] text-[18px] leading-[1.4]">
            Sample family. Switch the host&apos;s language and notice that {voices.length === 1 ? `${voices[0]}'s voice stays` : `${joinNames(voices)} stay`} exactly as {voices.length === 1 ? "it is" : "they are"}.
          </p>
        )}
      </div>

      <audio ref={audio} src={show.audio} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
        onEnded={() => setPlaying(false)} />
    </>
  );
}

function joinNames(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Coil } from "@/components/Coil";
import { MeGate } from "@/components/MeGate";
import { StateScreen } from "@/components/StateScreen";
import { Button, ButtonLink, TextLink, Waking } from "@/components/ui";
import {
  ApiError, LANGUAGES, OfflineError, api, getLastShow, introLines, getListenIn, languageName, setLastShow,
  type Episode, type Me, type ShowLanguage,
} from "@/lib/api";

type View =
  | { kind: "starting" }
  | { kind: "making"; episode: Episode }
  | { kind: "ready"; episode: Episode }
  | { kind: "failed"; message: string }
  | { kind: "no-notes"; message: string }
  | { kind: "limit"; message: string }
  | { kind: "offline" }
  | { kind: "error"; message: string };

const POLL_MS = 3000;

const MAKING_WORDS: Record<string, string> = {
  queued: "Getting the studio ready…",
  writing: "Writing the host's lines…",
  recording: "Recording your host…",
};

function Show({ me }: { me: Me }) {
  const [language, setLanguage] = useState<ShowLanguage>(() => getListenIn(me.member.language));
  const [view, setView] = useState<View>({ kind: "starting" });
  const [slow, setSlow] = useState(false);
  const run = useRef(0); // ignore answers from an older request after the language changes

  const handleError = useCallback((e: unknown) => {
    if (e instanceof OfflineError) setView({ kind: "offline" });
    else if (e instanceof ApiError && e.status === 409) setView({ kind: "no-notes", message: e.message });
    else if (e instanceof ApiError && e.status === 429) setView({ kind: "limit", message: e.message });
    else setView({ kind: "error", message: e instanceof Error ? e.message : "Something went wrong." });
  }, []);

  const follow = useCallback(async (episode: Episode, myRun: number) => {
    // Ask for the status every few seconds until the show is ready or has failed.
    let current = episode;
    while (current.status !== "ready" && current.status !== "failed") {
      if (run.current !== myRun) return;
      setView({ kind: "making", episode: current });
      await new Promise((r) => setTimeout(r, POLL_MS));
      current = await api<Episode>(`/episodes/${current.id}`);
    }
    if (run.current !== myRun) return;
    if (current.status === "ready") {
      setLastShow(current.id);
      setView({ kind: "ready", episode: current });
    } else {
      setView({ kind: "failed", message: current.error || "The show didn't come together." });
    }
  }, []);

  const start = useCallback(async (lang: ShowLanguage) => {
    const myRun = ++run.current;
    setView({ kind: "starting" });
    try {
      // The API reuses today's show if the notes and language have not changed, so this costs nothing twice.
      const episode = await api<Episode>("/episodes", { method: "POST", json: { language: lang } }, setSlow);
      await follow(episode, myRun);
    } catch (e) {
      if (run.current === myRun) handleError(e);
    }
  }, [follow, handleError]);

  const replayLast = useCallback(async () => {
    const id = getLastShow();
    if (!id) return;
    const myRun = ++run.current;
    try {
      await follow(await api<Episode>(`/episodes/${id}`, {}, setSlow), myRun);
    } catch (e) {
      handleError(e);
    }
  }, [follow, handleError]);

  useEffect(() => {
    // Starting the show when the screen opens is the job of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    start(language);
  }, [language, start]);

  if (view.kind === "starting" || view.kind === "making") {
    const words = view.kind === "making" ? MAKING_WORDS[view.episode.status] : "Tuning in…";
    return (
      <main className="on-dark flex min-h-dvh flex-1 flex-col overflow-hidden bg-ink text-white" aria-busy="true">
        <div className="flex flex-1 items-center justify-center">
          <Coil color="#ffb81c" className="w-4/5 motion-safe:animate-[spin_6s_linear_infinite]" />
        </div>
        <div className="space-y-4 px-6 pb-10">
          <h1 className="text-5xl">Making your show.</h1>
          <p className="text-lg" role="status">{words}</p>
          <p className="text-base">This takes about half a minute. Everyone&apos;s real voices are going in.</p>
          <Waking show={slow} dark />
          <TextLink href="/today">Back to today</TextLink>
        </div>
      </main>
    );
  }
  if (view.kind === "failed") {
    return (
      <StateScreen look="peacock" title="The show didn't come together."
        actions={<><Button tone="white" onClick={() => start(language)}>Make it again</Button>
          <TextLink href="/today">Back to today</TextLink></>}>
        <p>Everyone&apos;s notes are safe. Making the show again usually fixes it.</p>
      </StateScreen>
    );
  }
  if (view.kind === "limit") {
    return (
      <StateScreen look="turmeric" title="That's all for today."
        actions={<>{getLastShow() && <Button tone="ink" onClick={replayLast}>Replay the last show</Button>}
          <TextLink href="/today">Back to today</TextLink></>}>
        <p>{view.message}</p>
      </StateScreen>
    );
  }
  if (view.kind === "no-notes") {
    return (
      <StateScreen look="turmeric" title="It's quiet in here."
        actions={<ButtonLink href="/today">Speak first</ButtonLink>}>
        <p>{view.message}</p>
      </StateScreen>
    );
  }
  if (view.kind === "offline") {
    return (
      <StateScreen look="ink" title="No signal right now."
        actions={<><Button tone="turmeric" onClick={() => start(language)}>Try again</Button>
          <TextLink href="/today">Back to today</TextLink></>}>
        <p>We couldn&apos;t reach the radio. Check your internet, then try again.</p>
      </StateScreen>
    );
  }
  if (view.kind === "error") {
    return (
      <StateScreen look="peacock" title="Something went wrong."
        actions={<><Button tone="white" onClick={() => start(language)}>Try again</Button>
          <TextLink href="/today">Back to today</TextLink></>}>
        <p>{view.message}</p>
      </StateScreen>
    );
  }

  return <Ready me={me} episode={view.episode} language={language} onLanguage={setLanguage} />;
}

function Ready({ me, episode, language, onLanguage }: {
  me: Me; episode: Episode; language: ShowLanguage; onLanguage: (l: ShowLanguage) => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [src, setSrc] = useState(episode.audio_url ?? "");
  const refreshed = useRef(false); // fetch a fresh link at most once, so a broken file can't loop
  const script = episode.script;
  const caller = episode.call_member;
  // One show is shared by everyone in this language. If the suggested person is you, we don't ask you to call yourself.
  const showCall = caller && caller.id !== me.member.id;

  async function refreshLink() {
    // Audio links expire within an hour. If the page was left open, get a fresh one.
    if (refreshed.current) return;
    refreshed.current = true;
    try {
      const fresh = await api<Episode>(`/episodes/${episode.id}`);
      if (fresh.audio_url) setSrc(fresh.audio_url);
    } catch {
      /* the player shows its own error */
    }
  }

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => refreshLink());
    else el.pause();
  }

  return (
    <main className="flex flex-1 flex-col">
      <section className="bg-turmeric px-6 pb-8 pt-5 text-ink">
        <nav className="flex justify-between">
          <TextLink href="/today">Today</TextLink>
          {showCall && <a href="#call" className="inline-block py-2 font-semibold underline underline-offset-4">Who to call</a>}
        </nav>
        <h1 className="mt-8 text-5xl">{script?.title ?? "Today's show"}</h1>
        <p className="mt-4 text-lg">Your host, in {languageName(episode.language)}.</p>
        <div className="mt-6 grid grid-cols-2 gap-2" role="group" aria-label="Show language">
          {LANGUAGES.map((l) => (
            <button key={l.code} type="button" onClick={() => onLanguage(l.code)} aria-pressed={language === l.code}
              className={`min-h-14 border-2 border-ink text-lg font-semibold ${language === l.code ? "bg-ink text-turmeric" : "bg-turmeric text-ink"}`}>
              {l.name}
            </button>
          ))}
        </div>
      </section>

      <section className="on-dark relative overflow-hidden bg-ink px-6 py-10 text-white">
        <Coil color="#d7301f" className="pointer-events-none absolute left-1/2 top-1/2 w-[85%] -translate-x-1/2 -translate-y-1/2" />
        <div className="relative flex flex-col items-center gap-6">
          <button type="button" onClick={toggle} aria-label={playing ? "Pause the show" : "Play the show"}
            className="flex size-28 items-center justify-center rounded-full bg-white text-ink">
            {playing ? (
              <span className="flex gap-2" aria-hidden="true"><span className="h-10 w-3 bg-ink" /><span className="h-10 w-3 bg-ink" /></span>
            ) : (
              <svg viewBox="0 0 24 24" className="ml-1 size-12" aria-hidden="true"><path d="M6 4l14 8-14 8z" fill="currentColor" /></svg>
            )}
          </button>
          <audio ref={audio} src={src} controls preload="metadata" className="w-full"
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
            onError={refreshLink} />
        </div>
      </section>

      {script && (
        <section className="space-y-4 px-6 py-8">
          <h2 className="text-3xl">What the host says</h2>
          <div className={`space-y-4 text-lg leading-relaxed ${episode.language === "en-IN" ? "" : "font-indic"}`}
            lang={episode.language.slice(0, 2)}>
            <p>{script.opening}</p>
            {introLines(script).map((line, i) => <p key={i}>{line}</p>)}
            <p>{script.closing}</p>
          </div>
          <p className="text-base">Between these lines, everyone&apos;s own recordings play in full.</p>
        </section>
      )}

      {showCall && caller && script && (
        <section id="call" className="on-dark bg-peacock px-6 pb-8 pt-10 text-white">
          <h2 className="text-6xl">Call {caller.name}.</h2>
          <blockquote className="mt-8 bg-white px-5 py-5 text-ink">
            <p className="text-2xl font-semibold">&ldquo;{script.call_reason}&rdquo;</p>
            <p className="mt-2 text-base">From {caller.name}&apos;s note today.</p>
          </blockquote>
          <div className="mt-5">
            {caller.phone ? (
              <a href={`tel:${caller.phone.replace(/[^\d+]/g, "")}`}
                className="flex min-h-16 w-full items-center justify-between bg-kumkum px-5 text-xl font-semibold text-white">
                <span>Call now</span>
                <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
                  <path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" fill="currentColor" />
                </svg>
              </a>
            ) : (
              <p className="text-lg">{caller.name} hasn&apos;t shared a phone number here. Give them a ring tonight.</p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

export default function ShowPage() {
  return <MeGate>{(me) => <Show me={me} />}</MeGate>;
}

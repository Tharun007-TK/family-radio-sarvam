"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Coil, CoilSlot } from "@/components/Coil";
import { Dial } from "@/components/Dial";
import { MeGate } from "@/components/MeGate";
import { Phone } from "@/components/Phone";
import { WideCoil, wideTitle } from "@/components/Wide";
import { PauseIcon, PlayIcon } from "@/components/Recorder";
import { StateScreen } from "@/components/StateScreen";
import { PhoneAsk, shouldAskPhone } from "@/components/PhoneAsk";
import { Arrow, Button, ButtonLink, PhoneIcon, TextLink, Waking } from "@/components/ui";
import { COLORS, dp, lp } from "@/lib/design";
import {
  ApiError, LANGUAGES, OfflineError, addNumberReminder, api, callHref, getLastShow, getListenIn, hasCountryCode,
  languageName, setLastShow, setListenIn, showDate, whatsappChat,
  type Episode, type Me, type Member, type PastShow, type ShowLanguage, type TimelinePart,
} from "@/lib/api";

type View =
  | { kind: "starting" }
  | { kind: "making"; episode: Episode }
  | { kind: "made"; episode: Episode } // just finished making: "Your show is ready."
  | { kind: "ready"; episode: Episode; autoPlay: boolean }
  | { kind: "call"; episode: Episode }
  | { kind: "failed"; message: string }
  | { kind: "no-notes"; message: string }
  | { kind: "limit"; message: string }
  | { kind: "offline" }
  | { kind: "gone" } // a past show that was deleted, or isn't finished
  | { kind: "error"; message: string };

const POLL_MS = 3000;

// The steps on the Making screen follow the show's real status.
const MAKING_STEPS = ["Listening to everyone.", "Writing your show.", "Warming up the host.", "Your show is ready."];
const STEP_OF: Record<string, number> = { queued: 0, writing: 1, recording: 2, ready: 3 };

function Show({ me }: { me: Me }) {
  // /show?id=... replays a past show: it is only fetched, never made, so it can't use credits.
  const [pastId] = useState(() => new URLSearchParams(window.location.search).get("id"));
  const [language, setLanguage] = useState<ShowLanguage>(() => getListenIn(me.member.language));
  // Changing the language loads another show, which replaces the dial for a moment. When the show
  // comes back, keyboard focus goes back to the dial instead of jumping to the top of the page.
  const [dialUsed, setDialUsed] = useState(false);
  const [view, setView] = useState<View>({ kind: "starting" });
  const [slow, setSlow] = useState(false);
  const run = useRef(0); // ignore answers from an older request after the language changes
  // After someone's first note, while the show is made: may the family call them? Asked once per phone.
  const [askPhone] = useState(() => !pastId && !me.member.phone && me.notes.some((n) => n.member_id === me.member.id)
    && shouldAskPhone(me.member.id));
  const typing = useRef(false); // the number box is open: don't start playing or move them away
  // The show starts by itself at most once per visit, and only if they are still here, the page is
  // visible and they aren't typing. Otherwise: "Your show is ready." with one large Play button.
  const autoPlayed = useRef(false);
  const mayAutoPlay = useCallback(() => !pastId && !autoPlayed.current && !typing.current
    && document.visibilityState === "visible", [pastId]);

  const handleError = useCallback((e: unknown) => {
    if (e instanceof OfflineError) setView({ kind: "offline" });
    else if (e instanceof ApiError && e.status === 409) setView({ kind: "no-notes", message: e.message });
    else if (e instanceof ApiError && e.status === 429) setView({ kind: "limit", message: e.message });
    else setView({ kind: "error", message: e instanceof Error ? e.message : "Something went wrong." });
  }, []);

  const follow = useCallback(async (episode: Episode, myRun: number) => {
    // Ask for the status every few seconds until the show is ready or has failed.
    let current = episode;
    const wasMadeNow = current.status !== "ready";
    while (current.status !== "ready" && current.status !== "failed") {
      if (run.current !== myRun) return;
      setView({ kind: "making", episode: current });
      await new Promise((r) => setTimeout(r, POLL_MS));
      current = await api<Episode>(`/episodes/${current.id}`);
    }
    if (run.current !== myRun) return;
    if (current.status === "ready") {
      setLastShow(current.id);
      if (mayAutoPlay()) {
        autoPlayed.current = true; // even if the browser then blocks it: never a second try
        setView({ kind: "ready", episode: current, autoPlay: true });
      } else {
        setView(wasMadeNow ? { kind: "made", episode: current } : { kind: "ready", episode: current, autoPlay: false });
      }
    } else {
      setView({ kind: "failed", message: current.error || "The show didn't come together." });
    }
  }, [mayAutoPlay]);

  // Leaving the screen stops the status checks, so nothing starts after they've gone.
  useEffect(() => () => { run.current++; }, []);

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

  const openPast = useCallback(async (id: string) => {
    const myRun = ++run.current;
    setView({ kind: "starting" });
    try {
      const episode = await api<Episode>(`/episodes/${id}`, {}, setSlow);
      if (run.current !== myRun) return;
      // Only finished shows are listed. Anything else (or a show deleted with its note) is simply gone.
      if (episode.status !== "ready") setView({ kind: "gone" });
      else setView({ kind: "ready", episode, autoPlay: false });
    } catch (e) {
      if (run.current !== myRun) return;
      if (e instanceof ApiError && e.status === 404) setView({ kind: "gone" });
      else handleError(e);
    }
  }, [handleError]);

  // Every "Try again" on this screen: a past show is fetched again, never made.
  const retry = () => (pastId ? openPast(pastId) : start(language));

  useEffect(() => {
    // Starting the show (or fetching the past one) when the screen opens is the job of this effect.
    // Only then: turning the dial afterwards never makes a show by itself (see turnTo).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (pastId) openPast(pastId);
    else start(language);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Turning the dial to another language ---
  // A turn lands on one language. If today's show in that language already exists, it opens (nothing is
  // made, so no credits). If not, nothing happens until they tap "Make the show in ...". The current
  // show keeps playing until the new one is ready.
  const [picked, setPicked] = useState<ShowLanguage | null>(null); // where the dial is, at once, while we look
  const [offer, setOffer] = useState<ShowLanguage | null>(null); // the language with no show yet
  const [making, setMaking] = useState<{ language: ShowLanguage; error?: string } | null>(null);
  const turnRun = useRef(0);

  const openReady = useCallback(async (id: string, lang: ShowLanguage, myTurn: number) => {
    const episode = await api<Episode>(`/episodes/${id}`);
    if (turnRun.current !== myTurn || episode.status !== "ready") return false;
    setLanguage(lang);
    setListenIn(lang);
    setLastShow(episode.id);
    setPicked(null);
    setOffer(null);
    setMaking(null);
    setView({ kind: "ready", episode, autoPlay: true });
    return true;
  }, []);

  const turnTo = useCallback(async (lang: ShowLanguage) => {
    const myTurn = ++turnRun.current;
    setDialUsed(true);
    setMaking(null);
    setOffer(null);
    // The dial stays on the chosen language straight away, so quick turns or key presses add up.
    setPicked(lang === language ? null : lang);
    if (lang === language) return;
    try {
      // Finished shows only (GET, never makes anything). It's today's if it is newer than today's last note.
      const { shows } = await api<{ shows: PastShow[] }>("/episodes");
      if (turnRun.current !== myTurn) return;
      const lastNote = me.notes.reduce((t, n) => (n.created_at > t ? n.created_at : t), "");
      const found = shows.find((sh) => sh.language === lang && sh.created_at >= lastNote);
      if (found && (await openReady(found.id, lang, myTurn))) return;
      if (turnRun.current === myTurn) setOffer(lang);
    } catch {
      if (turnRun.current === myTurn) setOffer(lang);
    }
  }, [language, me.notes, openReady]);

  const makeOffered = useCallback(async () => {
    if (!offer) return;
    const lang = offer;
    const myTurn = ++turnRun.current;
    setMaking({ language: lang });
    try {
      // Only now, after the tap, is a show made. The old show keeps playing meanwhile.
      let episode = await api<Episode>("/episodes", { method: "POST", json: { language: lang } }, setSlow);
      while (episode.status !== "ready" && episode.status !== "failed") {
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (turnRun.current !== myTurn) return;
        episode = await api<Episode>(`/episodes/${episode.id}`);
      }
      if (turnRun.current !== myTurn) return;
      if (episode.status === "failed") setMaking({ language: lang, error: episode.error || "The show didn't come together." });
      else await openReady(episode.id, lang, myTurn);
    } catch (e) {
      if (turnRun.current === myTurn) {
        setMaking({ language: lang, error: e instanceof ApiError || e instanceof Error ? e.message : "Something went wrong." });
      }
    }
  }, [offer, openReady]);

  if (view.kind === "starting" || view.kind === "making" || view.kind === "made") {
    const step = view.kind === "starting" ? 0 : STEP_OF[view.episode.status] ?? 0;
    return phone(
      <Making step={step} slow={slow} episode={view.kind === "made" ? view.episode : null} takeFocus={dialUsed}
        onPlay={() => view.kind === "made" && setView({ kind: "ready", episode: view.episode, autoPlay: true })}
        ask={askPhone ? <PhoneAsk memberId={me.member.id} onTyping={(t) => { typing.current = t; }} /> : null} />
    );
  }
  if (view.kind === "call") {
    return phone(<CallScreen me={me} episode={view.episode} />);
  }
  if (view.kind === "failed") {
    return phone(
      <StateScreen look="peacock" title="The show didn't come together."
        actions={<><Button tone="white" onClick={() => start(language)}>Make it again</Button>
          <TextLink href="/today">Back to today</TextLink></>}>
        <p>Everyone&apos;s notes are safe. Making the show again usually fixes it.</p>
      </StateScreen>
    );
  }
  if (view.kind === "limit") {
    return phone(
      <StateScreen look="turmeric" title="That's all for today."
        actions={<>{getLastShow() && <Button tone="ink" onClick={replayLast}>Replay the last show</Button>}
          <TextLink href="/today">Back to today</TextLink></>}>
        <p>{view.message}</p>
      </StateScreen>
    );
  }
  if (view.kind === "no-notes") {
    return phone(
      <StateScreen look="turmeric" title="It's quiet in here."
        actions={<ButtonLink href="/today">Speak first</ButtonLink>}>
        <p>{view.message}</p>
      </StateScreen>
    );
  }
  if (view.kind === "gone") {
    return phone(
      <StateScreen look="turmeric" title="That show isn't here any more."
        actions={<><ButtonLink tone="ink" href="/family#past-shows">See past shows</ButtonLink>
          <TextLink href="/today">Back to today</TextLink></>}>
        <p>It may have been deleted along with a note in it.</p>
      </StateScreen>
    );
  }
  if (view.kind === "offline") {
    return phone(
      <StateScreen look="ink" title="No signal right now."
        actions={<><Button tone="turmeric" onClick={retry}>Try again</Button>
          <TextLink href="/today">Back to today</TextLink></>}>
        <p>We couldn&apos;t reach the radio. Check your internet, then try again.</p>
      </StateScreen>
    );
  }
  if (view.kind === "error") {
    return phone(
      <StateScreen look="peacock" title="Something went wrong."
        actions={<><Button tone="white" onClick={retry}>Try again</Button>
          <TextLink href="/today">Back to today</TextLink></>}>
        <p>{view.message}</p>
      </StateScreen>
    );
  }

  return (
    <Ready key={view.episode.id} me={me} episode={view.episode} autoPlay={view.autoPlay} past={Boolean(pastId)}
      language={pastId ? (view.episode.language as ShowLanguage) : making?.language ?? picked ?? language} focusDial={dialUsed}
      onLanguage={(l) => { void turnTo(l); }}
      offer={making ? null : offer} onMake={makeOffered} making={making}
      onCall={() => setView({ kind: "call", episode: view.episode })}
      onBlocked={() => setView({ kind: "made", episode: view.episode })} />
  );
}

/** Every screen of the show except the playing one: a phone screen, with its own wide layout from 768 px. */
function phone(node: ReactNode) {
  return <Phone wide>{node}</Phone>;
}

/** "2 voices, 41 seconds, in Tamil." from the show's timeline. */
function showSummary(episode: Episode): string {
  const timeline = episode.script?.timeline;
  const inLanguage = `in ${languageName(episode.language)}`;
  if (!timeline?.length) return `Your host, ${inLanguage}.`;
  const voices = new Set(timeline.filter((p) => p.kind === "note").map((p) => p.name)).size;
  const seconds = Math.round(timeline[timeline.length - 1].end);
  return `${voices} ${voices === 1 ? "voice" : "voices"}, ${seconds} seconds, ${inLanguage}.`;
}

function Making({ step, slow, episode, takeFocus, onPlay, ask }: {
  step: number; slow: boolean; episode: Episode | null; takeFocus: boolean; onPlay: () => void;
  ask: ReactNode; // the phone number question, below the progress so it never covers it
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // After a language change on the dial, the dial disappears while the other show loads. Focus moves
    // here instead of falling to the top of the page, and screen readers read out the step.
    if (takeFocus) title.current?.focus();
    // Only when this screen first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const ready = episode !== null;
  const heading = wideTitle(52, 0.94);
  // Phone: everything at the bottom. From 768 px: the step bottom-left under the coil, the rest bottom-right.
  return (
    <main className="on-dark relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-ink text-white" aria-busy={!ready}>
      {/* Phone: in the room above the words; with the phone question below, it slides up and is cropped. */}
      <CoilSlot color={COLORS.turmeric} spin={!ready} size={480} left={-45} minHeight={120} className="md:hidden" />
      <WideCoil color={COLORS.turmeric} spin={!ready} />
      <div className="relative mt-auto flex flex-col gap-5 px-6 pb-7 md:grid md:grid-cols-2 md:items-end md:gap-x-[8%] md:px-[5%] md:pb-14 md:pt-[50dvh]">
        <h1 ref={title} tabIndex={-1} className={`${heading.className} min-h-[var(--mh)] outline-none md:min-h-0`}
          style={{ ...heading.style, "--mh": dp(98) } as CSSProperties}>
          {MAKING_STEPS[ready ? 3 : step]}
        </h1>
        <div className="flex flex-col gap-5 md:max-w-[480px]">
          <p className="text-[18px] leading-[1.4] md:text-[22px]" aria-live="polite">
            {ready ? showSummary(episode) : "You can leave this screen. We will keep working."}
          </p>
          {/* Three bars light up as the show is written, voiced and finished. */}
          <div className="grid grid-cols-3 gap-[6px]" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span key={n} className="h-[10px]" style={{ background: (ready ? 3 : step) >= n ? COLORS.turmeric : "#5a534b" }} />
            ))}
          </div>
          <Waking show={slow} dark />
          <div className="flex min-h-[64px] items-center">
            {ready ? (
              <Button tone="turmeric" onClick={onPlay} icon={<PlayIcon className="size-6" />}>Play the show</Button>
            ) : (
              <TextLink href="/today">Back to today</TextLink>
            )}
          </div>
          {ask}
        </div>
      </div>
    </main>
  );
}

/**
 * Headline size for the show screen. Titles come from the model and can be long, so a long one gets
 * smaller type instead of running into the dial: full size up to `fits` characters, then smaller in step
 * with the length, never below `min`.
 */
function headlineSize(text: string, full: number, fits: number, min: number): number {
  return Math.max(min, Math.min(full, Math.round((full * fits) / Math.max(text.length, 1))));
}

// Letters of Indian scripts (Devanagari to Malayalam). A show's title is in the show's own language.
const INDIC = /[\u0900-\u0D7F]/;

/**
 * Size and type for the show's headline. A title in an Indian script uses Noto Sans for those letters,
 * which are wider and taller than Latin ones: so it gets a smaller size per letter, normal spacing and
 * more line height, and a lower minimum so even a long title fits above the dial at 360 px.
 */
function headline(text: string, full: number, fits: number, min: number, lineHeight: number) {
  if (!INDIC.test(text)) {
    return { className: "tracking-[-0.04em]", size: headlineSize(text, full, fits, min), lineHeight };
  }
  const size = Math.max(Math.round(min * 0.72), Math.min(full * 0.8, Math.round((full * 0.8 * fits) / (text.length * 1.3))));
  return { className: "font-mixed tracking-normal", size, lineHeight: 1.25 };
}

/** Which part of the show is playing at this moment. Gaps between parts count as the part before. */
function partAt(timeline: TimelinePart[] | undefined, seconds: number): TimelinePart | null {
  if (!timeline) return null;
  let found: TimelinePart | null = null;
  for (const part of timeline) if (seconds >= part.start) found = part;
  return found;
}

function Ready({ me, episode, autoPlay, past, language, focusDial, onLanguage, onCall, onBlocked, offer = null, onMake, making = null }: {
  me: Me; episode: Episode; autoPlay: boolean; past: boolean; language: ShowLanguage;
  focusDial: boolean; onLanguage: (l: ShowLanguage) => void; onCall: () => void;
  offer?: ShowLanguage | null; onMake?: () => void; // the dial is on a language with no show yet
  making?: { language: ShowLanguage; error?: string } | null; // that show is being made: this one keeps playing
  onBlocked: () => void; // the browser wouldn't start the sound by itself
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const [src, setSrc] = useState(episode.audio_url ?? "");
  const refreshed = useRef(false); // fetch a fresh link at most once, so a broken file can't loop
  const script = episode.script;
  const caller = episode.call_member;
  // One show is shared by everyone in this language. If the suggested person is you, we don't ask you to call yourself.
  const showCall = Boolean(caller && caller.id !== me.member.id);

  // While someone's own recording plays, the screen says whose voice it is.
  const part = playing ? partAt(script?.timeline, now) : null;
  const voice = part?.kind === "note" ? part.name : null;
  const line = voice ? `Now, ${voice}'s own voice.` : script?.title ?? "Today's show";
  const phoneHead = headline(line, 52, 24, 34, 0.95);
  const laptopHead = headline(line, 100, 36, 60, 0.88);
  const host = `Your host, in ${languageName(episode.language)}.`;
  const who = voice ? "Always the real recording, never a copy." : past ? `From ${showDate(episode.created_at)}. ${host}` : host;

  async function refreshLink() {
    // Audio links expire within an hour. If the page was left open, get a fresh one.
    if (refreshed.current) return;
    refreshed.current = true;
    try {
      const fresh = await api<Episode>(`/episodes/${episode.id}`);
      if (fresh.audio_url) setSrc(fresh.audio_url);
    } catch {
      /* the play button simply stays paused */
    }
  }

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => refreshLink());
    else el.pause();
  }

  const tried = useRef(false);
  useEffect(() => {
    // Start playing as soon as this screen opens: after "Play the show", or by itself once the show is
    // ready. If the browser blocks sound that wasn't started by a tap, show the one large Play button.
    if (!autoPlay || tried.current) return;
    tried.current = true;
    audio.current?.play().catch((e: DOMException) => { if (e.name === "NotAllowedError") onBlocked(); });
    // Only when this screen first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Another language on the dial: one button to make that show, or how its making is going.
  const other = making ? (
    <p className="text-[18px] font-semibold leading-[1.35]" role="status">
      {making.error ? `${making.error} ` : `Making the show in ${languageName(making.language)}. This one keeps playing.`}
      {making.error && onMake && <button type="button" onClick={onMake} className="underline underline-offset-4">Try again</button>}
    </p>
  ) : offer && onMake ? (
    <div className="max-w-[460px]">
      <Button tone="ink" onClick={onMake}>Make the show in {languageName(offer)}</Button>
    </div>
  ) : null;

  const linkClass = "inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4";
  const nav = (
    <>
      {past ? <Link href="/family#past-shows" className={linkClass}>Past shows</Link>
        : <Link href="/today" className={linkClass}>Today</Link>}
      {/* Red means call. A clear button, not a link: it's the point of the show. */}
      {showCall && (
        <button type="button" onClick={onCall}
          className="inline-flex min-h-[48px] items-center gap-2 bg-kumkum px-4 text-[17px] font-semibold text-white">
          <PhoneIcon className="size-5" />
          Who to call
        </button>
      )}
    </>
  );
  const dial = (variant: "phone" | "laptop", at: CSSProperties) => (
    // A past show stays in its own language: turning the dial would make a new show and use credits.
    // So its dial has one station, which can't turn.
    <Dial stations={past ? LANGUAGES.filter((l) => l.code === episode.language) : LANGUAGES} value={language}
      onChange={(code) => { if (!past) onLanguage(code as ShowLanguage); }}
      label="Show language" variant={variant} at={at} autoFocus={focusDial}>
      <button type="button" onClick={toggle} aria-label={playing ? "Pause the show" : "Play the show"}
        className="flex size-full items-center justify-center rounded-full bg-white text-ink">
        {playing ? <PauseIcon className="size-[35%]" /> : <PlayIcon className="size-[35%]" />}
      </button>
    </Dial>
  );

  // Two drawings of the same screen, one shown at a time by screen width: the phone screen, and from
  // 768 px the laptop screen. They share one audio player.
  return (
    <>
      <Phone className="md:hidden">
        <main className="relative flex flex-1 flex-col overflow-clip bg-turmeric text-ink" style={{ minHeight: `max(100dvh, ${dp(700)})` }}>
          <div className="relative flex flex-col gap-[14px] px-6 pt-7">
            <nav className="flex min-h-[44px] items-center justify-between">{nav}</nav>
            <h1 className={`font-semibold [overflow-wrap:anywhere] ${phoneHead.className}`} style={{ fontSize: dp(phoneHead.size), lineHeight: phoneHead.lineHeight }}>
              {line}
            </h1>
            <p className="text-[18px] leading-[1.35]" aria-live="polite">{who}</p>
            {other}
          </div>
          {dial("phone", { left: "50%", bottom: dp(120) })}
        </main>
      </Phone>

      <main className="laptop-frame relative hidden h-dvh overflow-clip bg-turmeric text-ink md:block">
        <nav className="absolute flex" style={{ left: lp(40), top: lp(28), gap: lp(32) }}>{nav}</nav>
        <div className="absolute flex flex-col" style={{ left: lp(40), bottom: lp(44), width: lp(590), gap: lp(24) }}>
          <h1 className={`font-semibold [overflow-wrap:anywhere] ${laptopHead.className}`} style={{ fontSize: lp(laptopHead.size), lineHeight: laptopHead.lineHeight }}>
            {line}
          </h1>
          <p className="text-[22px] leading-[1.35]" aria-live="polite">{who}</p>
          {other}
        </div>
        {/* The dial's centre is 400 px down the 800 px drawing: the middle, so it stays centred on tall screens too. */}
        {dial("laptop", { right: lp(168), top: "50%" })}
      </main>

      <audio ref={audio} src={src} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
        onEnded={() => {
          setPlaying(false);
          // Each show ends with one person worth calling.
          if (showCall) onCall();
        }}
        onError={refreshLink} />
    </>
  );
}

function reasonType(reason: string): string {
  if (INDIC.test(reason)) return "font-mixed text-[21px] leading-[1.4] tracking-normal";
  return reason.length > 80 ? "text-[24px] leading-[1.15] tracking-[-0.02em]" : "text-[28px] leading-[1.1] tracking-[-0.025em]";
}

/** "this morning", "this afternoon" or "this evening", from when the note was recorded. */
function partOfDay(iso: string): string {
  const hour = new Date(iso).getHours();
  return hour < 12 ? "this morning" : hour < 17 ? "this afternoon" : "this evening";
}

/** From 768 px: the number in full with a Copy button. */
function CopyNumber({ phone }: { phone: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(phone);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="hidden items-center justify-between gap-4 md:flex">
      <span className="text-[22px] font-semibold tracking-[0.01em]">{phone}</span>
      <button type="button" onClick={copy}
        className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4">
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function CallScreen({ me, episode }: { me: Me; episode: Episode }) {
  const caller = episode.call_member as Member;
  const reason = episode.script?.call_reason;
  // The note the reason came from (not just the person's first note). Older shows don't say, so: "today".
  const noteId = episode.script?.call_note_id;
  const note = noteId ? me.notes.find((n) => n.id === noteId) : undefined;
  const from = note
    ? `Recorded ${partOfDay(note.created_at)}, in ${languageName(note.spoken_language)}.`
    : "Recorded today.";
  // Long names get a smaller headline so they still fit.
  const size = Math.max(52, Math.min(96, Math.round(96 * 7 / Math.max(7, caller.name.length + 1))));

  return (
    // Phone: the name on peacock, the reason and the call button on a white panel below.
    // From 768 px: the same two parts side by side, as on the website's Create screen.
    <main className="on-dark relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-peacock text-white md:flex-row">
      <Coil color={COLORS.turmeric} at={{ left: 60, top: 170, size: 520 }} className="md:hidden" />
      <WideCoil color={COLORS.turmeric} />
      <div className="relative md:flex md:flex-1 md:flex-col md:justify-end md:px-[5%] md:pb-14">
        <h1 className="px-6 pt-[var(--pt)] text-[length:var(--fs)] font-semibold leading-[0.84] tracking-[-0.05em] [overflow-wrap:anywhere] md:px-0 md:pt-0 md:text-[clamp(64px,8.4vw,128px)]"
          style={{ "--fs": dp(size), "--pt": dp(40) } as CSSProperties}>
          Call<br />{caller.name}.
        </h1>
      </div>
      <section className="on-light relative mt-auto flex flex-col gap-[18px] bg-white px-6 pb-5 pt-6 text-ink md:mt-0 md:flex-1 md:justify-center md:px-[5%] md:py-14 md:[&>*]:max-w-[480px]">
        {reason && (
          <div>
            {/* A short summary or translation of their note, not an exact quote: so no quotation marks. */}
            <p className="mb-[10px] text-[17px] font-semibold">From their note, in short</p>
            {/* The reason is in the show's language. Tamil words are long, so Tamil gets Noto Sans at a smaller size
                with more line height; a long English reason gets a little smaller. Call now must stay on screen at 360 px. */}
            <p className={`font-semibold ${reasonType(reason)}`}>
              {reason}
            </p>
            <p className="mt-[10px] text-[17px] leading-[1.35]">{from}</p>
          </div>
        )}
        {caller.phone ? (
          <>
            <a href={callHref(caller.phone)}
              className="flex min-h-[76px] items-center justify-between bg-kumkum px-[22px] text-2xl font-semibold text-white">
              <span>Call now</span>
              <PhoneIcon className="size-7" />
            </a>
            {/* WhatsApp needs the country code. An older number without one keeps Call now only. */}
            {hasCountryCode(caller.phone) && (
              <a href={whatsappChat(caller.phone)} target="_blank" rel="noopener noreferrer"
                className="flex min-h-[64px] items-center justify-between bg-ink px-[22px] text-[22px] font-semibold text-white">
                <span>WhatsApp</span>
                <Arrow />
              </a>
            )}
            {/* A laptop usually can't dial, so the number is there to read or copy. */}
            <CopyNumber phone={caller.phone} />
          </>
        ) : (
          <>
            <p className="text-[19px] leading-[1.4]">
              {caller.name} hasn&apos;t added a phone number yet. You could send them a little note asking for it.
            </p>
            <a href={addNumberReminder(caller, me.family.name)} target="_blank" rel="noopener noreferrer"
              className="flex min-h-[64px] items-center justify-between bg-ink px-[22px] text-[22px] font-semibold text-white">
              <span>Send {caller.name} a reminder</span>
              <Arrow />
            </a>
          </>
        )}
        <Link href="/today" className="inline-flex min-h-[44px] items-center self-center text-[17px] font-semibold underline underline-offset-4 md:self-start">
          Not now
        </Link>
      </section>
    </main>
  );
}

export default function ShowPage() {
  return <MeGate>{(me) => <Show me={me} />}</MeGate>;
}

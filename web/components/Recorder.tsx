"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, OfflineError, api, type Note } from "@/lib/api";
import { COLORS, dp } from "@/lib/design";
import { CoilSlot } from "./Coil";
import { StateScreen } from "./StateScreen";
import { WideCoil, wideTitle } from "./Wide";
import { Button, TextLink } from "./ui";

// Sarvam's instant speech to text takes up to 30 seconds, so we stop at 29.
const MAX_SECONDS = 29;

type Stage =
  | { kind: "ready" } // waiting for the first tap
  | { kind: "asking" } // the phone is asking for the microphone
  | { kind: "recording"; seconds: number }
  | { kind: "review" } // recorded, not sent yet
  | { kind: "sending" }
  | { kind: "offline" } // no signal: the recording is kept on this phone
  | { kind: "denied" } // microphone blocked
  | { kind: "no-mic"; message: string }
  | { kind: "send-failed"; message: string; canRetry: boolean };

/** The best format this phone can record: webm on Android and desktop Chrome, mp4 on iPhone. */
function pickFormat(): { mimeType: string; extension: string } {
  const options = [
    { mimeType: "audio/webm;codecs=opus", extension: "webm" },
    { mimeType: "audio/mp4", extension: "m4a" },
    { mimeType: "audio/webm", extension: "webm" },
    { mimeType: "audio/ogg;codecs=opus", extension: "ogg" },
  ];
  for (const option of options) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(option.mimeType)) return option;
  }
  return { mimeType: "", extension: "webm" }; // let the browser choose
}

/** Asked before an unsent note is thrown away: by Cancel, and by the phone's Back button (on Today). */
export const THROW_AWAY_QUESTION = "Throw away your note? It hasn't been added to the show yet.";

export function Recorder({ onClose, onSent, notice = null, onUnsent }: {
  onClose: () => void; onSent: (note: Note) => void;
  notice?: string | null; // a short welcome line above the question, straight after Create or Join
  onUnsent?: (unsent: boolean) => void; // true while there is a recording that hasn't been sent
}) {
  const [stage, setStage] = useState<Stage>({ kind: "ready" });
  const [slow, setSlow] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const recording = useRef<{ blob: Blob; extension: string } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const releaseMic = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  useEffect(() => releaseMic, [releaseMic]);
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  // Warn before leaving the page while a recording has not been sent yet.
  const unsent = ["recording", "review", "sending", "offline", "send-failed"].includes(stage.kind);
  useEffect(() => onUnsent?.(unsent), [unsent, onUnsent]);
  useEffect(() => {
    if (!unsent) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsent]);

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function start() {
    setStage({ kind: "asking" });
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStage({ kind: "no-mic", message: "This browser can't record. Please open the link in Chrome or Safari." });
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const name = (e as DOMException).name;
      if (name === "NotAllowedError" || name === "SecurityError") setStage({ kind: "denied" });
      else setStage({ kind: "no-mic", message: "We couldn't find a microphone on this phone." });
      return;
    }

    const format = pickFormat();
    const r = new MediaRecorder(stream.current, format.mimeType ? { mimeType: format.mimeType } : undefined);
    chunks.current = [];
    r.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.current.push(e.data);
    };
    r.onstop = () => {
      releaseMic();
      const blob = new Blob(chunks.current, { type: r.mimeType || format.mimeType || "audio/webm" });
      recording.current = { blob, extension: format.extension };
      setPreviewUrl(URL.createObjectURL(blob));
      setStage({ kind: "review" });
    };
    recorder.current = r;
    r.start(1000); // collect a piece every second, so nothing is lost if the phone stops early

    const startedAt = Date.now();
    setStage({ kind: "recording", seconds: 0 });
    timer.current = setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt) / 1000);
      if (seconds >= MAX_SECONDS) stop();
      else setStage({ kind: "recording", seconds });
    }, 250);
  }

  const send = useCallback(async () => {
    const rec = recording.current;
    if (!rec) return;
    setStage({ kind: "sending" });
    const form = new FormData();
    form.append("file", rec.blob, `note.${rec.extension}`);
    try {
      const note = await api<Note>("/notes", { method: "POST", body: form }, setSlow);
      recording.current = null;
      onSent(note);
    } catch (e) {
      if (e instanceof OfflineError) setStage({ kind: "offline" });
      else if (e instanceof ApiError) {
        // 429: daily limit, nothing to retry today. 422: we couldn't use this recording, record again.
        setStage({ kind: "send-failed", message: e.message, canRetry: e.status >= 500 });
      } else setStage({ kind: "send-failed", message: "Something went wrong. Please try again.", canRetry: true });
    }
  }, [onSent]);

  // When the signal comes back, send the kept recording by itself.
  useEffect(() => {
    if (stage.kind !== "offline") return;
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, [stage.kind, send]);

  function again() {
    recording.current = null;
    setPreviewUrl(null);
    start();
  }

  // Tapping Speak is the only tap needed: recording starts as soon as this screen opens.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start();
  });

  function cancel() {
    if (unsent && !window.confirm(THROW_AWAY_QUESTION)) return;
    recording.current = null;
    if (recorder.current) recorder.current.onstop = null; // a note stopped by Cancel isn't kept for review
    stop();
    releaseMic();
    onClose();
  }

  if (stage.kind === "denied") {
    return (
      <StateScreen look="kumkum" title="We can't hear you yet."
        actions={<><Button tone="white" onClick={start}>Try again</Button>
          <TextLink onClick={onClose}>Back to today</TextLink></>}>
        <p>Your phone is blocking the microphone. Open your browser settings, allow the microphone for Family Radio, then come back.</p>
      </StateScreen>
    );
  }
  if (stage.kind === "no-mic") {
    return (
      <StateScreen look="kumkum" title="We can't hear you yet."
        actions={<TextLink onClick={onClose}>Back to today</TextLink>}>
        <p>{stage.message}</p>
      </StateScreen>
    );
  }
  if (stage.kind === "offline") {
    return (
      <StateScreen look="ink" title="No signal. Your note is safe."
        actions={<><Button tone="turmeric" onClick={send}>Try sending now</Button>
          <TextLink onClick={cancel}>Throw it away</TextLink></>}>
        <p>It&apos;s saved on this phone. We&apos;ll send it when you&apos;re back online. Keep this page open.</p>
      </StateScreen>
    );
  }

  const recordingNow = stage.kind === "recording";
  const listening = stage.kind === "ready" || stage.kind === "asking" || recordingNow;
  const left = MAX_SECONDS - (recordingNow ? stage.seconds : 0);
  const heading = wideTitle(46, 0.98);

  return (
    // Phone: the question at the top, the countdown and stop button at the bottom.
    // From 768 px: Cancel top-left, the question bottom-left under the coil, the controls bottom-right.
    <main className="on-dark relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-kumkum text-white md:grid md:grid-cols-2 md:grid-rows-[auto_1fr] md:gap-x-[8%] md:px-[5%] md:pb-14">
      <WideCoil color={COLORS.ink} spin={recordingNow} />

      <div className="relative flex flex-col gap-[14px] px-6 pt-7 md:contents">
        <div className="relative min-h-[44px] md:col-span-2 md:pt-7">{stage.kind !== "sending" && <TextLink onClick={cancel}>Cancel</TextLink>}</div>
        <div className="flex flex-col gap-[10px] md:relative md:self-end md:gap-5">
          {notice && <p role="status" className="text-[19px] font-semibold md:text-[22px]">{notice}</p>}
          <h1 className={heading.className} style={heading.style}>
            What made you smile today?
          </h1>
        </div>
      </div>

      {/* Phone: the coil turns while the phone is listening, and stops when the note is done. It fills
          the room between the question and the controls, and never reaches either. */}
      <CoilSlot color={COLORS.ink} spin={recordingNow} fit className="my-4 md:hidden"
        size={listening ? 480 : 400} left={listening ? -45 : -20} />

      {listening ? (
        <div className="relative mt-auto flex items-end justify-between px-6 pb-8 md:mt-0 md:self-end md:px-0 md:pb-0">
          <div>
            <p className="font-semibold tabular-nums tracking-[-0.06em]" style={{ fontSize: dp(104), lineHeight: 0.82 }}
              aria-hidden="true">
              {left}
            </p>
            <p className="mt-[14px] text-[17px] font-semibold" role="status">
              {stage.kind === "asking" ? "Allow the microphone" : stage.kind === "ready" ? "Getting ready" : "seconds left"}
            </p>
          </div>
          <button
            type="button"
            onClick={stop}
            disabled={!recordingNow}
            aria-label="Finish recording"
            className="flex size-[112px] shrink-0 items-center justify-center rounded-full bg-white disabled:opacity-70"
          >
            <span className="block size-9 bg-kumkum" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="relative mt-auto flex flex-col gap-4 px-6 pb-8 md:mt-0 md:max-w-[480px] md:self-end md:px-0 md:pb-0">
          <div className="flex items-center justify-between gap-4">
            <p className="text-[28px] font-semibold leading-[1.1] tracking-[-0.03em]">Got it. Sounds good?</p>
            {previewUrl && <Preview url={previewUrl} />}
          </div>
          {stage.kind === "send-failed" && (
            <p role="alert" className="bg-white px-4 py-3 text-ink">{stage.message}</p>
          )}
          {stage.kind === "sending" && slow && (
            // Sending includes turning the note into text, so a few seconds is normal, not a sleeping server.
            <p role="status" className="text-[17px] text-white">
              Listening to your note. If the radio was asleep, this can take up to a minute.
            </p>
          )}
          {stage.kind === "send-failed" && !stage.canRetry ? (
            <Button tone="white" onClick={again}>Record again</Button>
          ) : (
            <Button tone="white" onClick={send} disabled={stage.kind === "sending"}>
              {stage.kind === "sending" ? "Adding to the show…" : stage.kind === "send-failed" ? "Try sending again" : "Add to the show"}
            </Button>
          )}
          <div className="min-h-[44px]">{stage.kind !== "sending" && <TextLink onClick={again}>Record again</TextLink>}</div>
        </div>
      )}
    </main>
  );
}

/** A round button to hear your own note before it goes to the family. */
function Preview({ url }: { url: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => setPlaying(false));
    else el.pause();
  }
  return (
    <>
      <audio ref={audio} src={url} preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)} />
      <button type="button" onClick={toggle} aria-label={playing ? "Pause your note" : "Hear your note"}
        className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-white text-ink">
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
    </>
  );
}

export function PlayIcon({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={`ml-1 ${className}`} aria-hidden="true">
      <path d="M9 3 L37 20 L9 37 Z" fill="currentColor" />
    </svg>
  );
}

export function PauseIcon({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M8 4h9v32H8zM23 4h9v32h-9z" fill="currentColor" />
    </svg>
  );
}

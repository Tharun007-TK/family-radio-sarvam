"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, OfflineError, api, type Note } from "@/lib/api";
import { Coil } from "./Coil";
import { StateScreen } from "./StateScreen";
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

export function Recorder({ onClose, onSent }: { onClose: () => void; onSent: (note: Note) => void }) {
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
  const unsent = ["review", "sending", "offline", "send-failed"].includes(stage.kind);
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
    setStage({ kind: "ready" });
  }

  function cancel() {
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
  const seconds = recordingNow ? stage.seconds : 0;

  return (
    <main className="on-dark relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-kumkum text-white">
      <div className="relative px-6 pt-5">
        {stage.kind !== "sending" && <TextLink onClick={cancel}>Cancel</TextLink>}
        <h1 className="mt-6 text-5xl">What made you smile today?</h1>
        <p className="mt-3 text-lg">Say it in any language. Up to {MAX_SECONDS} seconds.</p>
      </div>

      <div className="relative flex flex-1 items-center justify-center py-6">
        <Coil color="#16120e" className="pointer-events-none absolute w-[90%] opacity-90" />
        {(stage.kind === "ready" || stage.kind === "asking" || recordingNow) && (
          <button
            type="button"
            onClick={recordingNow ? stop : start}
            disabled={stage.kind === "asking"}
            aria-label={recordingNow ? "Stop recording" : "Start recording"}
            className="relative flex size-36 items-center justify-center rounded-full bg-white text-kumkum disabled:opacity-70"
          >
            {recordingNow ? (
              <span className="block size-12 bg-kumkum" aria-hidden="true" />
            ) : (
              <svg viewBox="0 0 24 24" className="size-16" aria-hidden="true">
                <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            )}
          </button>
        )}
      </div>

      <div className="relative space-y-4 px-6 pb-8">
        {recordingNow && (
          <p aria-live="polite">
            <span className="block text-7xl font-semibold tabular-nums">{seconds}</span>
            <span className="text-lg">
              {MAX_SECONDS - seconds <= 5 ? `${MAX_SECONDS - seconds} seconds left` : "Listening. Tap the square when you're done."}
            </span>
          </p>
        )}
        {stage.kind === "ready" && <p className="text-lg">Tap the button and start talking.</p>}
        {stage.kind === "asking" && <p className="text-lg">Your phone may ask to use the microphone. Please allow it.</p>}

        {(stage.kind === "review" || stage.kind === "sending" || stage.kind === "send-failed") && (
          <>
            <p className="text-2xl font-semibold">Got it. Sounds good?</p>
            {previewUrl && (
              // The person can hear their own note before it goes to the family.
              <audio src={previewUrl} controls className="w-full" aria-label="Your note" />
            )}
            {stage.kind === "send-failed" && (
              <p role="alert" className="bg-white px-4 py-3 text-ink">{stage.message}</p>
            )}
            {stage.kind === "sending" && slow && (
              // Sending includes turning the note into text, so a few seconds is normal, not a sleeping server.
              <p role="status" className="text-base text-white">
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
            {stage.kind !== "sending" && <TextLink onClick={again}>Record again</TextLink>}
          </>
        )}
      </div>
    </main>
  );
}

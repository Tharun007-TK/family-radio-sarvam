"use client";

import { useEffect, useState } from "react";
import type { ShowLanguage } from "./api";

// The sample show on the website is a static file in public/sample/, so it plays even while the API
// is asleep. Nothing about it is written in the code: names, words and timings all come from
// public/sample/sample.json, made from a sample family who agreed to be heard.

export type SamplePart = { kind: "host" | "note"; name?: string; text: string; start: number; end: number };
export type SampleShow = { language: ShowLanguage; audio: string; parts: SamplePart[] };
export type Sample = { shows: SampleShow[] };

export type SampleState = { kind: "loading" } | { kind: "missing" } | { kind: "ready"; sample: Sample };

export function useSample(): SampleState {
  const [state, setState] = useState<SampleState>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    fetch("/sample/sample.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((sample: Sample | null) => {
        if (live) setState(sample?.shows?.length ? { kind: "ready", sample } : { kind: "missing" });
      })
      .catch(() => live && setState({ kind: "missing" }));
    return () => {
      live = false;
    };
  }, []);
  return state;
}

/** Length of a show in whole seconds. */
export function showSeconds(show: SampleShow): number {
  return Math.round(show.parts[show.parts.length - 1]?.end ?? 0);
}

/** Seconds of the family's own voices in a show. */
export function familySeconds(show: SampleShow): number {
  return Math.round(show.parts.filter((p) => p.kind === "note").reduce((t, p) => t + p.end - p.start, 0));
}

/** The people heard in a show, in order. */
export function voicesOf(show: SampleShow): string[] {
  return [...new Set(show.parts.filter((p) => p.kind === "note").map((p) => p.name ?? ""))].filter(Boolean);
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ACCOUNTS_ON, hasFamilyHere } from "@/lib/api";
import { useSignedIn } from "./SaveFamily";
import { COLORS, sitePad } from "@/lib/design";
import { familySeconds, showSeconds, useSample, voicesOf, type SampleShow } from "@/lib/sample";
import { Coil, type CoilTurns } from "./Coil";
import { Arrow } from "./ui";

// Shared parts of the website pages in design/ (Home, How it works, Listen, Privacy).
// The website is fluid: it uses 5% side padding and type that grows with the window.

/** True once we know this browser already belongs to a family. */
export function useMember(): boolean {
  const [member, setMember] = useState(false);
  useEffect(() => {
    // Reading the saved token is only possible after the page loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMember(hasFamilyHere());
  }, []);
  return member;
}

/**
 * A big coil placed in real pixels as drawn on a 1280 px window, cropped by its section.
 * `right` is its distance from the right edge. On narrower windows it slides further right,
 * so it stays beside the words instead of behind them. Below 768 px the words use the whole width,
 * so there is no room beside them: the coil is not drawn (at 360 px it was off-screen anyway).
 */
export function SiteCoil({ color, turns = 4, right, top, size }: {
  color: string; turns?: CoilTurns; right: number; top: number; size: number;
}) {
  return (
    <Coil color={color} turns={turns} className="hidden md:block" style={{
      position: "absolute", top, width: size, height: size,
      right: `min(${right}px, calc(${right}px - (1280px - 100vw) * 0.6))`,
    }} />
  );
}

const LINKS = [
  { href: "/how", label: "How it works" },
  { href: "/listen", label: "Listen", sample: true }, // only once the sample show is there to hear
  { href: "/privacy", label: "Privacy" },
];

/** Logo, page links and "Start your family". `dark` is for white text on a dark colour. */
// `button={false}`: the page has its own main button (the landing page), so the nav doesn't repeat it.
export function SiteNav({ dark = false, current, button = true }: { dark?: boolean; current?: string; button?: boolean }) {
  const member = useMember();
  const signedIn = useSignedIn();
  const sampleReady = useSample().kind === "ready";
  const text = dark ? "text-white" : "text-ink";
  return (
    <nav className={`relative flex flex-wrap items-center justify-between gap-x-8 gap-y-2 ${text}`}>
      {/* For members, / opens Today, so the logo goes to the landing page itself. */}
      <Link href={member ? "/welcome" : "/"} className="inline-flex min-h-[44px] items-center text-2xl font-bold tracking-[-0.03em]">
        Family Radio
      </Link>
      <div className="flex flex-wrap items-center gap-x-7 gap-y-1">
        {LINKS.filter((l) => !l.sample || sampleReady || current === l.href).map((l) => (
          <Link key={l.href} href={l.href} aria-current={current === l.href ? "page" : undefined}
            className={`inline-flex min-h-[44px] items-center text-[17px] font-semibold underline-offset-[6px] ${current === l.href ? "underline" : "hover:underline"}`}>
            {l.label}
          </Link>
        ))}
        {ACCOUNTS_ON && signedIn !== null && (
          <Link href="/account" className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline-offset-[6px] hover:underline">
            {signedIn ? "My families" : "Sign in"}
          </Link>
        )}
        {button && (
          <Link href={member ? "/today" : "/create"}
            className={`flex min-h-[52px] items-center px-[22px] text-[17px] font-semibold ${dark ? "bg-white text-ink" : "bg-ink text-white"}`}>
            {member ? "Go to today" : "Start your family"}
          </Link>
        )}
      </div>
    </nav>
  );
}

/** The ink footer on every website page. */
// `pad`: the side padding, so the footer lines up with the page above it.
export function SiteFooter({ pad = sitePad }: { pad?: string }) {
  const member = useMember();
  return (
    <footer className={`on-dark relative flex flex-col gap-[72px] overflow-hidden bg-ink pb-9 pt-16 text-white ${pad}`}>
      <SiteCoil color={COLORS.kumkum} right={-120} top={-150} size={520} />
      <div className="relative flex flex-col items-start gap-7">
        <h2 className="text-[clamp(48px,7vw,96px)] font-semibold leading-[0.9] tracking-[-0.04em]">
          Who will you<br />call today?
        </h2>
        <Link href={member ? "/today" : "/create"}
          className="flex min-h-[64px] items-center justify-between gap-[18px] bg-turmeric px-[22px] text-[19px] font-semibold text-ink">
          <span>{member ? "Go to today" : "Start your family"}</span>
          <Arrow />
        </Link>
      </div>
      <div className="relative flex flex-wrap justify-between gap-x-8 gap-y-3 text-[17px]">
        <p>Family recordings are private to your family.</p>
        <p>Built with Sarvam for the Year-End Hackathon.</p>
      </div>
    </footer>
  );
}

// Each person in the sample gets a colour; the host is always ink.
export const VOICE_COLORS = [
  "bg-turmeric text-ink",
  "bg-peacock text-white",
  "bg-lotus text-ink",
  "bg-kumkum text-white",
];

export function voiceColor(show: SampleShow, name: string | undefined): string {
  const i = voicesOf(show).indexOf(name ?? "");
  return i < 0 ? "bg-ink text-white" : VOICE_COLORS[i % VOICE_COLORS.length];
}

/** The show as a bar: each part as wide as it is long. The host is black; the family is in colour. */
export function ShowBar({ show, height }: { show: SampleShow; height: number }) {
  const label = `A ${showSeconds(show)} second show: the host speaks for ${showSeconds(show) - familySeconds(show)} seconds in short links between ${show.parts
    .filter((p) => p.kind === "note")
    .map((p) => `${p.name}, ${Math.round(p.end - p.start)} seconds`)
    .join(", ")}.`;
  return (
    <div role="img" aria-label={label} className="flex" style={{ height }}>
      {show.parts.map((p, i) => {
        // A part lasts until the next one starts, so the short pauses belong to the part before.
        const end = show.parts[i + 1]?.start ?? p.end;
        const note = p.kind === "note";
        return (
          <div key={i} className={`flex min-w-0 flex-col justify-between overflow-hidden py-4 text-[20px] font-semibold tracking-[-0.02em] ${note ? `px-3 ${voiceColor(show, p.name)}` : "bg-ink"}`}
            style={{ flex: `${end - p.start} 1 0px` }}>
            {note && <><span className="truncate">{p.name}</span><span>{Math.round(p.end - p.start)}s</span></>}
          </div>
        );
      })}
    </div>
  );
}

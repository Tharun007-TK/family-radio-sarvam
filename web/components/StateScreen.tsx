import type { ReactNode } from "react";
import { dp } from "@/lib/design";
import { Coil, type CoilTurns } from "./Coil";

// One full-colour screen for the moments when something needs attention:
// microphone off (kumkum), no signal (ink), show failed (peacock), daily limit (turmeric).
// The coil sits cropped at the top; the words and buttons sit at the bottom, near the thumb.
const looks = {
  kumkum: { bg: "bg-kumkum text-white on-dark", coil: "#16120e", turns: 2 },
  ink: { bg: "bg-ink text-white on-dark", coil: "#f3a6b8", turns: 3 },
  peacock: { bg: "bg-peacock text-white on-dark", coil: "#ffb81c", turns: 2 },
  turmeric: { bg: "bg-turmeric text-ink on-light", coil: "#d7301f", turns: 4 },
} as const;

export function StateScreen({
  look, title, children, actions,
}: { look: keyof typeof looks; title: string; children?: ReactNode; actions?: ReactNode }) {
  const { bg, coil, turns } = looks[look];
  return (
    <main className={`relative flex min-h-dvh flex-1 flex-col overflow-hidden ${bg}`}>
      <Coil color={coil} turns={turns as CoilTurns} at={{ left: -30, top: -70, size: 520 }} />
      <div className="relative mt-auto flex flex-col gap-5 px-6 pb-7" style={{ paddingTop: dp(400) }}>
        <h1 style={{ fontSize: dp(52), lineHeight: 0.94, letterSpacing: "-0.04em" }}>{title}</h1>
        {children && <div className="text-[19px] font-medium leading-[1.4]">{children}</div>}
        {actions && <div className="flex flex-col gap-5">{actions}</div>}
      </div>
    </main>
  );
}

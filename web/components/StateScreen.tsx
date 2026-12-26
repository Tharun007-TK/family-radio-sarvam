import type { CSSProperties, ReactNode } from "react";
import { dp } from "@/lib/design";
import { Coil, type CoilTurns } from "./Coil";
import { WideCoil, wideTitle } from "./Wide";

// One full-colour screen for the moments when something needs attention:
// microphone off (kumkum), no signal (ink), show failed (peacock), daily limit (turmeric).
// Phone: the coil sits cropped at the top; the words and buttons sit at the bottom, near the thumb.
// From 768 px: the headline sits bottom-left under the coil, the words and buttons bottom-right.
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
  const heading = wideTitle(52, 0.94);
  return (
    <main className={`relative flex min-h-dvh flex-1 flex-col overflow-hidden ${bg}`}>
      <Coil color={coil} turns={turns as CoilTurns} at={{ left: -30, top: -70, size: 520 }} className="md:hidden" />
      <WideCoil color={coil} turns={turns as CoilTurns} />
      <div className="relative mt-auto flex flex-col gap-5 px-6 pb-7 pt-[var(--pt)] md:grid md:grid-cols-2 md:items-end md:gap-x-[8%] md:px-[5%] md:pb-14 md:pt-[50dvh]"
        style={{ "--pt": dp(400) } as CSSProperties}>
        <h1 className={heading.className} style={heading.style}>{title}</h1>
        <div className="flex flex-col gap-5 md:max-w-[480px]">
          {children && <div className="text-[19px] font-medium leading-[1.4] md:text-[22px]">{children}</div>}
          {actions && <div className="flex flex-col gap-5">{actions}</div>}
        </div>
      </div>
    </main>
  );
}

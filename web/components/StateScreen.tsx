import type { ReactNode } from "react";
import { Coil } from "./Coil";

// One full-colour screen for the moments when something needs attention:
// microphone off, no signal, show failed, daily limit, and plain loading.
const looks = {
  kumkum: { bg: "bg-kumkum text-white on-dark", coil: "#16120e" },
  ink: { bg: "bg-ink text-white on-dark", coil: "#f3a6b8" },
  peacock: { bg: "bg-peacock text-white on-dark", coil: "#ffb81c" },
  turmeric: { bg: "bg-turmeric text-ink", coil: "#d7301f" },
} as const;

export function StateScreen({
  look, title, children, actions,
}: { look: keyof typeof looks; title: string; children?: ReactNode; actions?: ReactNode }) {
  const { bg, coil } = looks[look];
  return (
    <main className={`flex min-h-dvh flex-1 flex-col overflow-hidden ${bg}`}>
      <div className="flex flex-1 items-center justify-center pt-10">
        <Coil color={coil} className="w-3/5" />
      </div>
      <div className="space-y-5 px-6 pb-8">
        <h1 className="text-5xl">{title}</h1>
        {children && <div className="text-lg">{children}</div>}
        {actions && <div className="space-y-3 pt-2">{actions}</div>}
      </div>
    </main>
  );
}

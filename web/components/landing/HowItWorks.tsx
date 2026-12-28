import type { ReactNode } from "react";
import { PhoneIcon } from "@/components/ui";

// How it works: Speak, Tune and Call, each with the real piece of the app that does it, drawn small.
// The pieces are pictures (aria-hidden), not controls: the words beside them say what they do.

function Step({ title, text, bg, children }: { title: string; text: string; bg: string; children: ReactNode }) {
  return (
    <li className={`on-dark grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-4 px-6 py-7 text-white md:grid-cols-1 md:content-between md:gap-8 md:px-[5vw] md:py-10 ${bg}`}>
      <div className="flex flex-col gap-3 md:order-2">
        <h3 className="text-[clamp(40px,13vw,52px)] font-semibold leading-[0.88] tracking-[-0.04em] md:text-[64px]">{title}</h3>
        <p className="text-[18px] leading-[1.4] md:text-[20px]">{text}</p>
      </div>
      <div aria-hidden="true" className="flex w-[124px] justify-center md:order-1 md:h-[150px] md:w-auto md:items-center md:justify-start">
        {children}
      </div>
    </li>
  );
}

/** The recorder: the countdown and the round stop button. */
function RecorderPiece() {
  return (
    <div className="flex flex-col items-center gap-3 md:flex-row md:gap-6">
      <div className="flex size-[76px] items-center justify-center rounded-full bg-white md:size-[96px]">
        <div className="size-[26px] bg-kumkum md:size-[32px]" />
      </div>
      <p className="text-center text-[17px] font-semibold leading-tight md:text-left">
        <span className="block text-[44px] tabular-nums leading-[0.9] tracking-[-0.05em] md:text-[56px]">29</span>
        seconds left
      </p>
    </div>
  );
}

/** The language dial: the red pointer and the stations, the chosen one in turmeric. */
function DialPiece() {
  return (
    <div className="relative h-[112px] w-[124px] md:h-[140px] md:w-[220px]">
      <svg viewBox="0 0 28 30" className="absolute left-1/2 top-0 h-[22px] w-[20px] -translate-x-1/2"><path d="M0 0 H28 L14 30 Z" fill="#d7301f" /></svg>
      <span lang="ta" className="font-mixed absolute left-1/2 top-[30px] -translate-x-1/2 whitespace-nowrap text-[24px] font-semibold leading-[1.45] text-turmeric">தமிழ்</span>
      <span className="absolute right-0 top-[72px] rotate-[24deg] text-[17px] font-semibold md:right-[24px]">English</span>
      <span lang="hi" className="font-mixed absolute left-0 top-[72px] -rotate-[24deg] text-[17px] font-semibold leading-[1.45] md:left-[24px]">हिन्दी</span>
    </div>
  );
}

/** The Show screen's call button. */
function CallPiece() {
  return (
    <span className="inline-flex min-h-[48px] items-center gap-2 bg-kumkum px-4 text-[17px] font-semibold text-white">
      <PhoneIcon className="size-5" />
      <span className="whitespace-nowrap">Who to call</span>
    </span>
  );
}

export function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="bg-white text-ink">
      <h2 id="how-title" className="px-6 pb-6 pt-14 text-[40px] font-semibold leading-[0.95] tracking-[-0.035em] md:px-[5%] md:pt-20 md:text-[clamp(40px,5vw,68px)]">
        How it works
      </h2>
      <ol className="grid md:grid-cols-3">
        <Step title="Speak" bg="bg-kumkum" text="Tap once and tell your family about your day. No typing.">
          <RecorderPiece />
        </Step>
        <Step title="Tune" bg="bg-ink" text="Turn the dial to your language. The host changes. Your family's voices stay real.">
          <DialPiece />
        </Step>
        <Step title="Call" bg="bg-peacock" text="Each show ends with one person worth calling tonight, and the reason why.">
          <CallPiece />
        </Step>
      </ol>
    </section>
  );
}

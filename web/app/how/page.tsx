"use client";

import { ShowBar, SiteCoil, SiteFooter, SiteNav } from "@/components/Site";
import { COLORS, sitePad } from "@/lib/design";
import { showSeconds, useSample } from "@/lib/sample";

const STEPS = [
  { title: "It listens", text: "Each voice note becomes text, even when Tamil and English share a sentence.", tool: "Saaras v4, speech to text", look: "bg-white text-ink" },
  { title: "It writes", text: "A short script links the notes together, using only what your family said.", tool: "Sarvam-105B, language model", look: "bg-turmeric text-ink" },
  { title: "It speaks", text: "A warm host introduces each person in the language you choose.", tool: "Bulbul, text to speech", look: "bg-kumkum text-white" },
  { title: "It plays them", text: "Your family's own recordings go in between. They are never re-voiced.", tool: "Real voices, always", look: "bg-lotus text-ink" },
];

export default function HowItWorks() {
  const sample = useSample();
  const show = sample.kind === "ready" ? sample.sample.shows[0] : null;
  return (
    <div className="min-h-dvh bg-white text-ink">
      <header className={`on-dark relative flex min-h-[600px] flex-col justify-between gap-[72px] overflow-hidden bg-peacock pb-14 pt-7 text-white ${sitePad}`}>
        <SiteCoil color={COLORS.turmeric} right={-260} top={60} size={860} />
        <SiteNav dark current="/how" />
        <div className="relative flex max-w-[720px] flex-col gap-7">
          <h1 className="text-[clamp(52px,8vw,104px)] font-semibold leading-[0.88] tracking-[-0.04em]">From voice notes to a family show.</h1>
          <p className="max-w-[440px] text-[22px] leading-[1.4]">Nobody reads. Nobody types. Everyone hears each other.</p>
        </div>
      </header>

      {STEPS.map((s) => (
        <section key={s.title} className={`grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] items-end gap-x-12 gap-y-7 py-14 ${sitePad} ${s.look}`}>
          <h2 className="text-[clamp(48px,7vw,92px)] font-semibold leading-[0.88] tracking-[-0.04em]">{s.title}</h2>
          <div className="flex flex-col gap-[14px]">
            <p className="text-[21px] leading-[1.4]">{s.text}</p>
            <p className="text-[17px] font-semibold">{s.tool}</p>
          </div>
        </section>
      ))}

      {show && (
        <section className={`flex flex-col gap-8 py-20 ${sitePad}`}>
          <h2 className="text-[clamp(36px,5vw,60px)] font-semibold leading-[0.95] tracking-[-0.04em]">
            What {showSeconds(show)} seconds sounds like
          </h2>
          <ShowBar show={show} height={180} />
          <p className="text-[19px] leading-[1.4]">The host is in black. The last few seconds suggest who to call.</p>
        </section>
      )}

      <SiteFooter />
    </div>
  );
}

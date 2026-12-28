"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Coil } from "@/components/Coil";
import { Phone } from "@/components/Phone";
import { SampleDial } from "@/components/SampleDial";
import { useSignedIn } from "@/components/SaveFamily";
import { ShowBar, SiteCoil, SiteFooter, SiteNav, useMember } from "@/components/Site";
import { ButtonLink, TextLink } from "@/components/ui";
import { ACCOUNTS_ON, LANGUAGES, wakeApi } from "@/lib/api";
import { COLORS, dp, sitePad } from "@/lib/design";
import { SHORT_PROMISES } from "@/lib/promises";
import { familySeconds, showSeconds, useSample, type SampleShow } from "@/lib/sample";

// The landing page, at / for new visitors and at /welcome for everyone.
// Two drawings: the phone screen, and from 768 px the website.
export function Landing() {
  // The free server may be asleep. Start waking it now, so it is ready by the time someone signs up.
  useEffect(() => wakeApi(), []);
  return (
    <>
      <Phone className="md:hidden">
        <PhoneHome />
        <PhoneMore />
      </Phone>
      <div className="hidden md:block">
        <WebsiteHome />
      </div>
    </>
  );
}

// The opening is the same on phones and laptops: the headline, one line, and two buttons.
// The headline breaks after the comma at every width; each half never breaks.
const HEADLINE = (
  <>
    <span className="whitespace-nowrap">Your family,</span> <span className="whitespace-nowrap">on air.</span>
  </>
);
const LINE = "Everyone's voice notes, made into one small radio show in your language.";

function OpeningButtons({ wide = false }: { wide?: boolean }) {
  const member = useMember();
  const signedIn = useSignedIn();
  const sample = useSample();
  const link = "inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4";
  return (
    <div className={`flex w-full flex-col gap-[10px] ${wide ? "max-w-[460px]" : ""}`}>
      {member ? (
        <ButtonLink tone="ink" href="/today">Go to today</ButtonLink>
      ) : (
        <>
          <ButtonLink tone="ink" href="/create">Start your family</ButtonLink>
          <ButtonLink tone="white" href="/join" icon={null}>I have an invite</ButtonLink>
        </>
      )}
      <div className="flex flex-wrap gap-x-7">
        {/* Optional Google sign-in: My families on any device. Hidden while checking, and when it's off.
            On a laptop the nav already has it. */}
        {!wide && signedIn !== null && ACCOUNTS_ON && (
          <Link href="/account" className={link}>{signedIn ? "My families" : "Sign in"}</Link>
        )}
        {/* Only offered once the sample show is there to hear, so it is never a dead link. */}
        {sample.kind === "ready" && <Link href="/listen" className={link}>Hear a sample show</Link>}
      </div>
    </div>
  );
}

function PhoneHome() {
  return (
    <main className="on-dark relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-kumkum text-white">
      <Coil color={COLORS.turmeric} at={{ left: -62, top: -150, size: 640 }} />
      <div className="relative mt-auto flex flex-col gap-6 px-6 pb-8" style={{ paddingTop: dp(440) }}>
        <h1 className="font-semibold tracking-[-0.035em]" style={{ fontSize: dp(60), lineHeight: 0.94 }}>
          {HEADLINE}
        </h1>
        <p className="text-[18px] leading-[1.4]">{LINE}</p>
        <OpeningButtons />
      </div>
    </main>
  );
}

/** The rest of the phone landing page: the sample show (once it exists), how it works, the languages,
 * privacy, and the ending. */
function PhoneMore() {
  const sample = useSample();
  const show = sample.kind === "ready" ? sample.sample.shows[0] : null;
  return (
    <>
      {sample.kind === "ready" && <SampleDial sample={sample.sample} variant="phone" />}
      {show && <MostlyFamily show={show} phone />}

      <section aria-labelledby="how-title" className="flex flex-col">
        <h2 id="how-title" className="px-6 pb-6 pt-14 text-[40px] font-semibold leading-[0.95] tracking-[-0.035em]">How it works</h2>
        {STEPS.map((s) => (
          <div key={s.title} className={`on-dark flex min-h-[240px] flex-col justify-between gap-8 px-6 py-7 text-white ${s.bg}`}>
            <h3 className="text-[64px] font-semibold leading-[0.88] tracking-[-0.04em]">{s.title}</h3>
            <p className="text-[18px] leading-[1.4]">{s.text}</p>
          </div>
        ))}
        <div className="px-6 pt-4">
          <TextLink href="/how">More about how it works</TextLink>
        </div>
      </section>

      <section aria-labelledby="lang-title" className="flex flex-col gap-6 px-6 pb-14 pt-12">
        <h2 id="lang-title" className="text-[40px] font-semibold leading-[0.95] tracking-[-0.035em]">Tune in to your language</h2>
        <p className="text-[18px] leading-[1.4]">The host speaks your language. Everyone&apos;s own voice stays as it is.</p>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6">
          {LANGUAGES.map((l) => (
            <li key={l.code} lang={l.code} className="flex flex-col border-t-[3px] border-ink pt-3">
              <span className="font-mixed text-[28px] font-semibold leading-[1.45]">{l.native}</span>
              {l.native !== l.name && <span className="text-[17px]" lang="en">{l.name}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="privacy-title" className="flex flex-col gap-8 bg-lotus px-6 pb-12 pt-12 text-ink">
        <h2 id="privacy-title" className="text-[44px] font-semibold leading-[0.92] tracking-[-0.04em]">
          What&apos;s said at home stays at home.
        </h2>
        <ul className="flex flex-col gap-6">
          {SHORT_PROMISES.map((p) => (
            <li key={p.title} className="flex flex-col gap-2 border-t-[3px] border-ink pt-3">
              <h3 className="text-[24px] font-semibold leading-[1.1] tracking-[-0.02em]">{p.title}</h3>
              <p className="text-[18px] leading-[1.4]">{p.text}</p>
            </li>
          ))}
        </ul>
        <div>
          <TextLink href="/privacy">Read all of our privacy promises</TextLink>
        </div>
      </section>

      <SiteFooter pad="px-6" />
    </>
  );
}

/** Who speaks when: the show as a bar, each part as wide as it is long. */
function MostlyFamily({ show, phone = false }: { show: SampleShow; phone?: boolean }) {
  // Only claim "mostly family" when the numbers say so: a sample with one short note is mostly host.
  const mostly = familySeconds(show) * 2 >= showSeconds(show);
  return (
    <section className={`flex flex-col ${phone ? "gap-6 px-6 py-12" : `gap-9 py-20 ${sitePad}`}`}>
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
        <h2 className={`max-w-[640px] font-semibold leading-[0.95] tracking-[-0.04em] ${phone ? "text-[40px]" : "text-[clamp(40px,5.4vw,68px)]"}`}>
          {mostly ? <>Mostly family.<br />A little host.</> : <>Your real voice,<br />in the middle.</>}
        </h2>
        <p className={`max-w-[380px] leading-[1.4] ${phone ? "text-[18px]" : "text-[19px]"}`}>
          One {showSeconds(show)}-second show. Your family speaks for {familySeconds(show)} seconds.
          {mostly ? " The host, in black, only links them together." : " The host, in black, opens, introduces and closes it."}
        </p>
      </div>
      <ShowBar show={show} height={phone ? 120 : 220} />
    </section>
  );
}

const STEPS = [
  { title: "Speak", text: "Tap once and tell your family about your day. No typing.", bg: "bg-kumkum" },
  { title: "Tune", text: "Turn the dial to your language. The host changes. Your family's voices stay real.", bg: "bg-ink" },
  { title: "Call", text: "Each show ends with one person worth calling tonight, and the reason why.", bg: "bg-peacock" },
];

function WebsiteHome() {
  const sample = useSample();
  const show = sample.kind === "ready" ? sample.sample.shows[0] : null;
  return (
    <div className="bg-white text-ink">
      <header className={`relative flex min-h-[760px] flex-col justify-between gap-16 overflow-hidden bg-turmeric pb-12 pt-7 ${sitePad}`}>
        <SiteCoil color={COLORS.kumkum} right={-345} top={-110} size={1000} />
        <SiteNav button={false} />
        {/* As wide as the room left of the coil: it slides with the window (see SiteCoil). */}
        <div className="relative flex max-w-[min(760px,calc(35vw+164px))] flex-col items-start gap-8">
          <h1 className="text-[clamp(60px,11vw,148px)] font-semibold leading-[0.86] tracking-[-0.055em]">{HEADLINE}</h1>
          <p className="max-w-[460px] text-[22px] leading-[1.4]">{LINE}</p>
          <OpeningButtons wide />
        </div>
      </header>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))]">
        {STEPS.map((s) => (
          <div key={s.title} className={`flex min-h-[380px] flex-col justify-between p-8 text-white ${s.bg}`}>
            <h2 className="text-[72px] font-semibold leading-[0.88] tracking-[-0.04em]">{s.title}</h2>
            <p className="text-[20px] leading-[1.4]">{s.text}</p>
          </div>
        ))}
      </section>

      {sample.kind === "ready" && <SampleDial sample={sample.sample} variant="laptop" />}
      {show && <MostlyFamily show={show} />}

      <section className={`flex flex-col gap-7 pb-[88px] ${show ? "" : "pt-20"} ${sitePad}`}>
        <h2 className="text-2xl font-semibold tracking-[-0.02em]">Tune in to your language</h2>
        <p className="text-[clamp(34px,5.4vw,68px)] font-semibold leading-[1.02] tracking-[-0.04em]">Tamil, English, Hindi, Telugu, Kannada and Malayalam.</p>
      </section>

      <SiteFooter />
    </div>
  );
}

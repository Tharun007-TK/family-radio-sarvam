"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Coil } from "@/components/Coil";
import { Phone } from "@/components/Phone";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { PlayerBar, PlayerDial, SamplePlayer, useNowSpeaking, useSamplePlayer } from "@/components/SampleDial";
import { PauseIcon, PlayIcon } from "@/components/Recorder";
import { useSignedIn } from "@/components/SaveFamily";
import { SiteCoil, SiteFooter, SiteNav, useMember } from "@/components/Site";
import { ButtonLink, TextLink } from "@/components/ui";
import { ACCOUNTS_ON, LANGUAGES, wakeApi } from "@/lib/api";
import { COLORS, dp, sitePad } from "@/lib/design";
import { SHORT_PROMISES } from "@/lib/promises";
import { familySeconds, showSeconds, useSample } from "@/lib/sample";

// The landing page, at / for new visitors and at /welcome for everyone.
// The opening is one section for phones and laptops. Until the rest is redesigned, the sections after it
// still have a phone and a laptop drawing.
export function Landing() {
  // The free server may be asleep. Start waking it now, so it is ready by the time someone signs up.
  useEffect(() => wakeApi(), []);
  const sample = useSample();
  const page = (
    <>
      <Opening />
      <OneShow />
      <HowItWorks />
      <Phone className="md:hidden">
        <PhoneMore />
      </Phone>
      <div className="hidden md:block">
        <WebsiteHome />
      </div>
    </>
  );
  // One player for the whole page, only once the sample show exists.
  return sample.kind === "ready" ? <SamplePlayer sample={sample.sample}>{page}</SamplePlayer> : page;
}

// "Your family, / on air.": it breaks after the comma at every width, and "air." is never alone.
const HEADLINE = (
  <>
    <span className="whitespace-nowrap">Your family,</span> <span className="whitespace-nowrap">on air.</span>
  </>
);

const smallLink = "inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4";

function Opening() {
  const member = useMember();
  const signedIn = useSignedIn();
  const player = useSamplePlayer();
  const who = useNowSpeaking();
  const phonePicture = useRef<HTMLDivElement>(null);

  function hearSample() {
    player?.play();
    // On a phone the dial is below the buttons: bring it into view, at once if motion is reduced.
    const el = phonePicture.current;
    if (el && getComputedStyle(el).display !== "none") {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "end" });
    }
  }

  return (
    <header className="laptop-frame bg-turmeric text-ink">
      {/* Laptop: the nav has its own strip, so the dial never sits behind its links. */}
      <div className="relative hidden px-[5%] pt-7 md:block">
        <SiteNav button={false} />
      </div>
      <div className="relative overflow-clip md:min-h-[max(560px,calc(100dvh-80px))]">

      <div className="relative flex flex-col items-start gap-5 px-6 pt-12 md:max-w-[calc(600*var(--lp)+5%)] md:gap-4 md:px-[5%] md:pb-12 md:pt-[calc(40*var(--lp))]">
        <h1 className="text-[clamp(48px,15vw,64px)] font-semibold leading-[0.92] tracking-[-0.045em] md:text-[clamp(56px,calc(124*var(--lp)),140px)] md:leading-[0.88]">
          {HEADLINE}
        </h1>
        <p lang="ta" className="font-mixed text-[22px] font-semibold leading-[1.45] md:text-[clamp(24px,calc(34*var(--lp)),36px)]">
          நம்ம வீட்டு ரேடியோ
        </p>
        <p className="max-w-[460px] text-[18px] leading-[1.4] md:text-[21px]">
          Everyone leaves a voice note. You hear one small radio show, in your language.
        </p>
        <div className="flex w-full max-w-[460px] flex-col gap-[10px] pt-1">
          {member
            ? <ButtonLink tone="ink" href="/today">Go to today</ButtonLink>
            : <ButtonLink tone="ink" href="/create">Start your family</ButtonLink>}
          {player && (
            <button type="button" onClick={player.playing ? player.toggle : hearSample}
              className="flex min-h-[64px] w-full items-center justify-between gap-4 bg-white px-[22px] text-left text-[19px] font-semibold text-ink">
              <span>{player.playing ? "Pause the sample" : "Hear a sample"}</span>
              {player.playing ? <PauseIcon className="size-6" /> : <PlayIcon className="size-6" />}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-x-7">
          <Link href="/join" className={smallLink}>I have an invite</Link>
          {/* Optional Google sign-in, so a family saved to an account opens on a new phone. On a laptop the nav has it. */}
          {signedIn !== null && ACCOUNTS_ON && (
            <Link href="/account" className={`${smallLink} md:hidden`}>{signedIn ? "My families" : "Sign in"}</Link>
          )}
        </div>
        {player && <p className="hidden text-[19px] font-semibold md:block" aria-live="polite">{who}</p>}
      </div>

      {/* Laptop: the dial (or, with no sample yet, the coil) on the right, cropped by the edges. After the words in the
          page, so the keyboard reaches Start your family first. */}
      <div className="pointer-events-none absolute inset-0 hidden md:block [&>*]:pointer-events-auto" aria-hidden={player ? undefined : true}>
        {player ? <PlayerDial variant="laptop" /> : <SiteCoil color={COLORS.kumkum} right={-345} top={-190} size={1000} />}
      </div>
      {/* Phone: the dial under the buttons, its lower half cropped by the section's edge. */}
      <div className="screen-column md:hidden">
        <div ref={phonePicture} className="relative" style={{ height: player ? dp(600) : dp(380) }}>
          {player ? (
            <>
              <p className="relative px-6 pt-8 text-[19px] font-semibold" aria-live="polite">{who}</p>
              <PlayerDial variant="phone" />
            </>
          ) : (
            <Coil color={COLORS.kumkum} at={{ left: 40, top: 40, size: 520 }} />
          )}
        </div>
      </div>
      </div>
    </header>
  );
}

/** The rest of the phone landing page: the sample show (once it exists), how it works, the languages,
 * privacy, and the ending. */
function PhoneMore() {
  return (
    <>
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

/** One show: who speaks and for how long, from the real sample. Only once the sample exists. */
function OneShow() {
  const player = useSamplePlayer();
  if (!player) return null;
  const show = player.show;
  // Only claim "mostly family" when the numbers say so: a sample with one short note is mostly host.
  const mostly = familySeconds(show) * 2 >= showSeconds(show);
  return (
    <section aria-labelledby="one-show" className="flex flex-col gap-6 bg-white px-6 pb-4 pt-14 text-ink md:gap-9 md:px-[5%] md:pt-20">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <h2 id="one-show" className="max-w-[640px] text-[40px] font-semibold leading-[0.95] tracking-[-0.04em] md:text-[clamp(40px,5vw,68px)]">
          {mostly ? <>Mostly family.<br />A little host.</> : <>Your real voice,<br />in the middle.</>}
        </h2>
        <p className="max-w-[400px] text-[18px] leading-[1.4] md:text-[19px]">
          One {showSeconds(show)}-second show. Your family speaks for {familySeconds(show)} seconds, in colour.
          The host, in black, {mostly ? "only links them together" : "opens, introduces and closes it"}. Tap a part to hear it.
        </p>
      </div>
      <PlayerBar />
    </section>
  );
}


function WebsiteHome() {
  return (
    <div className="bg-white text-ink">




      <section aria-labelledby="lang-title-wide" className={`flex flex-col gap-8 pb-[96px] pt-[96px] ${sitePad}`}>
        <div className="flex flex-col gap-4">
          <h2 id="lang-title-wide" className="text-[clamp(40px,4.4vw,60px)] font-semibold leading-[0.95] tracking-[-0.035em]">Tune in to your language</h2>
          <p className="text-[20px] leading-[1.4]">The host speaks your language. Everyone&apos;s own voice stays as it is.</p>
        </div>
        <ul className="grid grid-cols-3 gap-x-8 gap-y-10">
          {LANGUAGES.map((l) => (
            <li key={l.code} lang={l.code} className="flex flex-col border-t-[3px] border-ink pt-4">
              <span className="font-mixed text-[40px] font-semibold leading-[1.4]">{l.native}</span>
              {l.native !== l.name && <span className="text-[18px]" lang="en">{l.name}</span>}
            </li>
          ))}
        </ul>
      </section>

      {/* The same three promises as on the phone and the Privacy page, side by side. */}
      <section aria-labelledby="privacy-title-wide" className={`flex flex-col gap-10 bg-lotus pb-[96px] pt-[96px] text-ink ${sitePad}`}>
        <h2 id="privacy-title-wide" className="text-[clamp(44px,5vw,72px)] font-semibold leading-[0.95] tracking-[-0.04em]">
          <span className="whitespace-nowrap">What&apos;s said at home</span>{" "}
          <span className="whitespace-nowrap">stays at home.</span>
        </h2>
        <ul className="grid grid-cols-3 gap-x-8">
          {SHORT_PROMISES.map((p) => (
            <li key={p.title} className="flex flex-col gap-3 border-t-[3px] border-ink pt-4">
              <h3 className="text-[26px] font-semibold leading-[1.1] tracking-[-0.02em]">{p.title}</h3>
              <p className="text-[19px] leading-[1.45]">{p.text}</p>
            </li>
          ))}
        </ul>
        <div>
          <TextLink href="/privacy">Read all of our privacy promises</TextLink>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}

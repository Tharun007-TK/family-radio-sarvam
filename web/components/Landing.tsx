"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Coil } from "@/components/Coil";
import { Phone } from "@/components/Phone";
import { useSignedIn } from "@/components/SaveFamily";
import { ShowBar, SiteCoil, SiteFooter, SiteNav, useMember } from "@/components/Site";
import { Arrow, ButtonLink } from "@/components/ui";
import { ACCOUNTS_ON, wakeApi } from "@/lib/api";
import { COLORS, dp, sitePad } from "@/lib/design";
import { familySeconds, showSeconds, useSample } from "@/lib/sample";

// The landing page, at / for new visitors and at /welcome for everyone.
// Two drawings: the phone screen, and from 768 px the website.
export function Landing() {
  // The free server may be asleep. Start waking it now, so it is ready by the time someone signs up.
  useEffect(() => wakeApi(), []);
  return (
    <>
      <Phone className="md:hidden">
        <PhoneHome />
      </Phone>
      <div className="hidden md:block">
        <WebsiteHome />
      </div>
    </>
  );
}

function PhoneHome() {
  const member = useMember();
  const signedIn = useSignedIn();
  const sample = useSample();
  return (
    <main className="on-dark relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-kumkum text-white">
      <Coil color={COLORS.turmeric} at={{ left: -62, top: -150, size: 640 }} />
      <div className="relative mt-auto flex flex-col gap-6 px-6 pb-8" style={{ paddingTop: dp(440) }}>
        <h1 className="font-semibold tracking-[-0.035em]" style={{ fontSize: dp(60), lineHeight: 0.94 }}>
          Your family, on air.
        </h1>
        <p className="text-[18px] leading-[1.4]">
          Everyone leaves a voice note. Tap Listen to hear them all in one show, in your language.
        </p>
        <div className="flex flex-col gap-[10px]">
          {member ? (
            <ButtonLink tone="ink" href="/today">Go to today</ButtonLink>
          ) : (
            <>
              <ButtonLink tone="ink" href="/create">Start your family</ButtonLink>
              <ButtonLink tone="white" href="/join" icon={null}>I have an invite</ButtonLink>
            </>
          )}
          {/* Optional Google sign-in: My families on any phone. Hidden while checking, and when it's off. */}
          {signedIn !== null && ACCOUNTS_ON && (
            <Link href="/account" className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4">
              {signedIn ? "My families" : "Sign in"}
            </Link>
          )}
          {/* Only offered once the sample show is there to hear. */}
          {sample.kind === "ready" && (
            <Link href="/listen" className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4">
              Hear a sample show
            </Link>
          )}
        </div>
      </div>
    </main>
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
        <SiteNav />
        {/* As wide as the room left of the coil: it slides with the window (see SiteCoil). */}
        <div className="relative flex max-w-[min(760px,calc(35vw+164px))] flex-col items-start gap-8">
          <h1 className="text-[clamp(60px,11vw,148px)] font-semibold leading-[0.86] tracking-[-0.055em]">Your family, on air.</h1>
          {/* Shows are made when someone taps Listen, not on a timetable. */}
          <p className="max-w-[460px] text-[22px] leading-[1.4]">
            Everyone leaves a voice note. Tap Listen and they become one small radio show, in the language you love.
          </p>
          {show && (
            <Link href="/listen" className="flex min-h-[76px] items-center justify-between gap-[18px] bg-white px-[22px] text-[21px] font-semibold">
              <span>Hear a sample show</span>
              <Arrow />
            </Link>
          )}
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

      {show && (
        <section className={`flex flex-col gap-9 py-20 ${sitePad}`}>
          <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
            <h2 className="max-w-[640px] text-[clamp(40px,5.4vw,68px)] font-semibold leading-[0.95] tracking-[-0.04em]">
              Mostly family.<br />A little host.
            </h2>
            <p className="max-w-[380px] text-[19px] leading-[1.4]">
              One {showSeconds(show)}-second show. Your family speaks for {familySeconds(show)} seconds.
              The host, in black, only links them together.
            </p>
          </div>
          <ShowBar show={show} height={220} />
        </section>
      )}

      <section className={`flex flex-col gap-7 pb-[88px] ${show ? "" : "pt-20"} ${sitePad}`}>
        <h2 className="text-2xl font-semibold tracking-[-0.02em]">Tune in to your language</h2>
        <p className="text-[clamp(34px,5.4vw,68px)] font-semibold leading-[1.02] tracking-[-0.04em]">Tamil, English, Hindi, Telugu, Kannada and Malayalam.</p>
      </section>

      <SiteFooter />
    </div>
  );
}
